// Builds the daily spring from a seed.
//
// 1. Pick a pool layout, a group of guests and a secret seating.
// 2. List every wish that is true for that seating.
// 3. Ask the solver for some other seating that also satisfies the wishes
//    chosen so far, and add a true wish that rules it out. Repeat until the
//    secret seating is the only one left (up to mirror images).
// 4. Drop any wish that is no longer needed.
// 5. Rate the spring by the deductions it takes and keep it only if it
//    matches the difficulty planned for that weekday.

import { GUEST_IDS, type GuestId } from './cast';
import { dateKeyFromMs, weekdayFromKey } from './dates';
import { buildBoard, LAYOUT_PRESETS, seatCount, type Board, type PoolSpec } from './layout';
import { createRng, type Rng } from './rng';
import {
  canonicalKey,
  compile,
  countSolutions,
  rate,
  seatsToPlacement,
  type Puzzle,
  type Rating,
} from './solver';
import {
  allGroups,
  groupMembers,
  isPairType,
  PAIR_TYPES,
  sameGroup,
  wishKey,
  wishStatus,
  type Placement,
  type Wish,
  type WishType,
} from './wishes';

export type DayPlan = {
  id: string;
  label: string;
  guests: number[];
  empties: number[];
  minWishes: number;
  maxWishes: number;
  minScore: number;
  maxScore: number;
  minLevel: number;
  maxLevel: number;
  weights: Partial<Record<WishType, number>>;
};

const GENTLE_WEIGHTS: Partial<Record<WishType, number>> = {
  next: 6,
  samePool: 5,
  inPool: 6,
  seat: 3,
  across: 3,
  notInPool: 1,
  diffPool: 1,
  notNext: 1,
  alone: 1,
  neighbor: 1,
  groupNotInPool: 1,
  groupShare: 1,
  count: 0.5,
  groupAlone: 0.5,
  groupNotNext: 0.3,
};

const MIDDLE_WEIGHTS: Partial<Record<WishType, number>> = {
  next: 4,
  samePool: 3,
  inPool: 3,
  seat: 2,
  across: 3,
  notInPool: 2,
  diffPool: 2,
  notNext: 2,
  alone: 1.5,
  neighbor: 1.5,
  groupNotInPool: 2.5,
  groupShare: 2.5,
  count: 2,
  groupAlone: 1.5,
  groupNotNext: 1.5,
};

const TOUGH_WEIGHTS: Partial<Record<WishType, number>> = {
  next: 3,
  samePool: 2,
  inPool: 1.2,
  seat: 1.5,
  across: 3,
  notInPool: 2.5,
  diffPool: 3,
  notNext: 3,
  alone: 2,
  neighbor: 2,
  groupNotInPool: 3,
  groupShare: 3,
  count: 3.5,
  groupAlone: 2.5,
  groupNotNext: 3,
};

/** Monday is gentle; the week climbs to Saturday. Sunday's fallback sits mid-week. */
export const DAY_PLANS: readonly DayPlan[] = [
  {
    id: 'sunday',
    label: 'Sunday spring',
    guests: [7],
    empties: [0, 1],
    minWishes: 5,
    maxWishes: 8,
    minScore: 24,
    maxScore: 46,
    minLevel: 3,
    maxLevel: 4,
    weights: MIDDLE_WEIGHTS,
  },
  {
    id: 'monday',
    label: 'Gentle',
    guests: [5],
    empties: [0, 1],
    minWishes: 3,
    maxWishes: 6,
    minScore: 5,
    maxScore: 14,
    minLevel: 1,
    maxLevel: 2,
    weights: GENTLE_WEIGHTS,
  },
  {
    id: 'tuesday',
    label: 'Easy',
    guests: [6],
    empties: [0, 1],
    minWishes: 4,
    maxWishes: 7,
    minScore: 12,
    maxScore: 26,
    minLevel: 2,
    maxLevel: 3,
    weights: MIDDLE_WEIGHTS,
  },
  {
    id: 'wednesday',
    label: 'Medium',
    guests: [6, 7],
    empties: [0, 1],
    minWishes: 5,
    maxWishes: 7,
    minScore: 18,
    maxScore: 34,
    minLevel: 3,
    maxLevel: 3,
    weights: MIDDLE_WEIGHTS,
  },
  {
    id: 'thursday',
    label: 'Tricky',
    guests: [7],
    empties: [0, 1, 2],
    minWishes: 5,
    maxWishes: 8,
    minScore: 24,
    maxScore: 48,
    minLevel: 3,
    maxLevel: 4,
    weights: TOUGH_WEIGHTS,
  },
  {
    id: 'friday',
    label: 'Hard',
    guests: [8],
    empties: [0, 1],
    minWishes: 6,
    maxWishes: 8,
    minScore: 38,
    maxScore: 72,
    minLevel: 3,
    maxLevel: 5,
    weights: TOUGH_WEIGHTS,
  },
  {
    id: 'saturday',
    label: 'Fiendish',
    guests: [8, 9],
    empties: [0, 1, 2],
    minWishes: 6,
    maxWishes: 9,
    minScore: 50,
    maxScore: 120,
    minLevel: 4,
    maxLevel: 5,
    weights: TOUGH_WEIGHTS,
  },
];

export function planForDateKey(dateKey: string): DayPlan {
  return DAY_PLANS[weekdayFromKey(dateKey)] ?? DAY_PLANS[3] ?? fallbackPlan();
}

function fallbackPlan(): DayPlan {
  return {
    id: 'any',
    label: 'Medium',
    guests: [6],
    empties: [0],
    minWishes: 3,
    maxWishes: 9,
    minScore: 0,
    maxScore: 999,
    minLevel: 1,
    maxLevel: 5,
    weights: MIDDLE_WEIGHTS,
  };
}

// ---------------------------------------------------------------------------

/** Every wish that holds for the given seating. */
export function trueWishes(
  layout: readonly PoolSpec[],
  guests: readonly GuestId[],
  placement: Placement,
  rng?: Rng
): Wish[] {
  const board = buildBoard(layout);
  const ctx = { board, guests, placement };
  const out: Wish[] = [];
  const push = (w: Wish): void => {
    if (wishStatus(w, ctx) === 'ok') out.push(w);
  };
  const flip = (): boolean => (rng ? rng.next() < 0.5 : false);

  for (let i = 0; i < guests.length; i++) {
    for (let j = i + 1; j < guests.length; j++) {
      const gi = guests[i];
      const gj = guests[j];
      if (!gi || !gj) continue;
      const [a, b] = flip() ? [gj, gi] : [gi, gj];
      for (const t of PAIR_TYPES) push({ t, a, b });
    }
  }
  const hasMiddle = board.kindMask.middle !== 0;
  for (const a of guests) {
    for (const pool of layout) {
      push({ t: 'inPool', a, pool: pool.id });
      push({ t: 'notInPool', a, pool: pool.id });
    }
    if (hasMiddle) {
      push({ t: 'seat', a, kind: 'corner' });
      push({ t: 'seat', a, kind: 'middle' });
    }
    push({ t: 'alone', a });
    push({ t: 'neighbor', a });
  }
  const groups = allGroups().filter((g) => groupMembers(g, guests).length > 0);
  for (const g of groups) {
    const members = groupMembers(g, guests);
    for (const pool of layout) {
      push({ t: 'groupNotInPool', g, pool: pool.id });
      const inside = members.filter((id) => {
        const s = placement[id];
        return s !== undefined && board.seats[s]?.pool === pool.id;
      }).length;
      if (inside >= 1) push({ t: 'count', g, pool: pool.id, n: inside });
    }
    if (members.length >= 2) {
      push({ t: 'groupShare', g });
      push({ t: 'groupAlone', g });
    } else {
      push({ t: 'groupAlone', g });
    }
  }
  // Keep "won't sit next to" for moods: they never overlap and read naturally.
  const moods = groups.filter((g) => g.kind === 'mood');
  for (let i = 0; i < moods.length; i++) {
    for (let j = i; j < moods.length; j++) {
      const g = moods[i];
      const h = moods[j];
      if (!g || !h) continue;
      if (sameGroup(g, h) && groupMembers(g, guests).length < 2) continue;
      push({ t: 'groupNotNext', g, h });
    }
  }
  return out;
}

function isUnique(base: Puzzle, wishes: Wish[]): boolean {
  const res = countSolutions(compile({ ...base, wishes }), 2);
  return !res.aborted && res.classes === 1;
}

export type Generated = {
  puzzle: Puzzle;
  solution: number[];
  rating: Rating;
  plan: string;
  attempts: number;
};

type Attempt = Generated & { distance: number };

function categoryOrder(w: Wish): number {
  if (isPairType(w.t)) return 0;
  if (w.t === 'inPool' || w.t === 'notInPool' || w.t === 'seat') return 1;
  if (w.t === 'alone' || w.t === 'neighbor') return 2;
  return 3;
}

function tryOnce(rng: Rng, plan: DayPlan): Attempt | undefined {
  const k = rng.pick(plan.guests);
  const empties = rng.pick(plan.empties);
  const layouts = LAYOUT_PRESETS.filter((l) => seatCount(l) === k + empties);
  if (layouts.length === 0) return undefined;
  const layout = rng.pick(layouts);
  const guests = rng.shuffle(GUEST_IDS).slice(0, k);
  const board: Board = buildBoard(layout);
  const seatOrder = rng.shuffle(Array.from({ length: board.n }, (_, i) => i));
  const solution = guests.map((_, g) => seatOrder[g] ?? 0);
  const placement = seatsToPlacement({ layout, guests, wishes: [] }, solution);
  const base: Puzzle = { layout, guests, wishes: [] };
  const compiledBase = compile(base);
  const targetKey = canonicalKey(compiledBase, solution);

  const candidates = trueWishes(layout, guests, placement, rng);
  const weight = (w: Wish): number => plan.weights[w.t] ?? 0;
  let chosen: Wish[] = [];
  const used = new Set<string>();

  for (let iter = 0; iter < 30; iter++) {
    const res = countSolutions(compile({ ...base, wishes: chosen }), 2);
    if (res.aborted) return undefined;
    const alt = res.solutions.find((s) => canonicalKey(compiledBase, s) !== targetKey);
    if (!alt) break;
    const altPlacement = seatsToPlacement(base, alt);
    const altCtx = { board, guests, placement: altPlacement };
    const killers = candidates.filter(
      (w) => !used.has(wishKey(w)) && wishStatus(w, altCtx) !== 'ok'
    );
    const pick = rng.weighted(killers, weight) ?? (killers.length ? rng.pick(killers) : undefined);
    if (!pick) return undefined;
    chosen.push(pick);
    used.add(wishKey(pick));
    if (iter === 29) return undefined;
  }
  if (!isUnique(base, chosen)) return undefined;

  for (const w of rng.shuffle(chosen)) {
    const trial = chosen.filter((x) => x !== w);
    if (isUnique(base, trial)) chosen = trial;
  }

  const ordered = rng
    .shuffle(chosen)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b));
  const puzzle: Puzzle = { layout, guests, wishes: ordered };
  const rating = rate(compile(puzzle));
  if (!rating.deducible) return undefined;

  let distance = 0;
  if (ordered.length < plan.minWishes) distance += (plan.minWishes - ordered.length) * 10;
  if (ordered.length > plan.maxWishes) distance += (ordered.length - plan.maxWishes) * 25;
  if (rating.score < plan.minScore) distance += plan.minScore - rating.score;
  if (rating.score > plan.maxScore) distance += rating.score - plan.maxScore;
  if (rating.maxLevel < plan.minLevel) distance += (plan.minLevel - rating.maxLevel) * 6;
  if (rating.maxLevel > plan.maxLevel) distance += (rating.maxLevel - plan.maxLevel) * 12;

  return { puzzle, solution, rating, plan: plan.id, attempts: 0, distance };
}

export function generateWithPlan(seed: string, plan: DayPlan, maxAttempts = 80): Generated {
  const rng = createRng(seed);
  let best: Attempt | undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = tryOnce(rng, plan);
    if (!result) continue;
    if (!best || result.distance < best.distance) best = { ...result, attempts: attempt };
    if (result.distance === 0) break;
  }
  if (best) {
    return {
      puzzle: best.puzzle,
      solution: best.solution,
      rating: best.rating,
      plan: best.plan,
      attempts: best.attempts,
    };
  }
  // Extremely unlikely; fall back to an easier plan so the day always has a spring.
  return generateWithPlan(`${seed}:fallback`, fallbackPlan(), maxAttempts);
}

export function dailySeed(dateKey: string): string {
  return `capybara-onsen:${dateKey}`;
}

export function generateDaily(dateKey: string): Generated {
  return generateWithPlan(dailySeed(dateKey), planForDateKey(dateKey));
}

export function generateToday(nowMs: number): Generated {
  return generateDaily(dateKeyFromMs(nowMs));
}
