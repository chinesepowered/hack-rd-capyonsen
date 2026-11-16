// Constraint solver for onsen springs.
//
// Seats inside a pool can be mirrored without changing any wish (a row of
// three reads the same left to right as right to left), so a spring is
// "unique" when it has exactly one solution up to those mirror symmetries.
//
// The solver has two jobs:
//  1. count solution classes (uniqueness check), and
//  2. rate difficulty by solving the way a person would: apply the simplest
//     deduction that makes progress, and record which techniques were needed.

import type { GuestId } from './cast';
import { bit, buildBoard, GEOMETRY, popcount, type Board, type PoolSpec } from './layout';
import { groupMembers, type PairWishType, type Placement, type Wish } from './wishes';

export type Puzzle = {
  layout: PoolSpec[];
  guests: GuestId[];
  wishes: Wish[];
};

type PairC = { a: number; b: number; rel: PairWishType };
type GroupC = { members: number[] };
type CountC = { members: number[]; pool: number; n: number };

export type Compiled = {
  puzzle: Puzzle;
  board: Board;
  k: number;
  empties: number;
  unary: number[];
  unaryWishCount: number;
  pairs: PairC[];
  alones: GroupC[];
  neighbors: number[];
  shares: GroupC[];
  counts: CountC[];
  relMask: Record<PairWishType, number[]>;
  poolSizes: number[];
};

const CONTRA = -1;
const NONE = 0;
const CHANGED = 1;
type Step = -1 | 0 | 1;

function at(arr: readonly number[], i: number): number {
  return arr[i] ?? 0;
}

export function compile(puzzle: Puzzle): Compiled {
  const board = buildBoard(puzzle.layout);
  const k = puzzle.guests.length;
  if (k > board.n) throw new Error('More guests than seats');
  const indexOf = new Map<GuestId, number>(puzzle.guests.map((g, i) => [g, i]));
  const gi = (id: GuestId): number => {
    const i = indexOf.get(id);
    if (i === undefined) throw new Error(`Wish mentions ${id}, who is not a guest`);
    return i;
  };
  const pi = (id: string): number => {
    const i = puzzle.layout.findIndex((p) => p.id === id);
    if (i < 0) throw new Error(`Wish mentions the ${id} pool, which is not open`);
    return i;
  };

  const unary: number[] = new Array<number>(k).fill(board.allMask);
  let unaryWishCount = 0;
  const pairs: PairC[] = [];
  const pairSeen = new Set<string>();
  const addPair = (a: number, b: number, rel: PairWishType): void => {
    const key = `${rel}:${Math.min(a, b)}:${Math.max(a, b)}`;
    if (pairSeen.has(key)) return;
    pairSeen.add(key);
    pairs.push({ a, b, rel });
  };
  const alones: GroupC[] = [];
  const neighbors: number[] = [];
  const shares: GroupC[] = [];
  const counts: CountC[] = [];

  for (const w of puzzle.wishes) {
    switch (w.t) {
      case 'next':
      case 'notNext':
      case 'across':
      case 'samePool':
      case 'diffPool':
        addPair(gi(w.a), gi(w.b), w.t);
        break;
      case 'inPool': {
        const a = gi(w.a);
        unary[a] = at(unary, a) & at(board.poolMask, pi(w.pool));
        unaryWishCount++;
        break;
      }
      case 'notInPool': {
        const a = gi(w.a);
        unary[a] = at(unary, a) & ~at(board.poolMask, pi(w.pool));
        unaryWishCount++;
        break;
      }
      case 'seat': {
        const a = gi(w.a);
        unary[a] = at(unary, a) & board.kindMask[w.kind];
        unaryWishCount++;
        break;
      }
      case 'groupNotInPool': {
        const pm = at(board.poolMask, pi(w.pool));
        for (const id of groupMembers(w.g, puzzle.guests)) {
          const a = gi(id);
          unary[a] = at(unary, a) & ~pm;
        }
        unaryWishCount++;
        break;
      }
      case 'alone':
        alones.push({ members: [gi(w.a)] });
        break;
      case 'groupAlone':
        alones.push({ members: groupMembers(w.g, puzzle.guests).map(gi) });
        break;
      case 'neighbor':
        neighbors.push(gi(w.a));
        break;
      case 'groupShare':
        shares.push({ members: groupMembers(w.g, puzzle.guests).map(gi) });
        break;
      case 'groupNotNext': {
        const gm = groupMembers(w.g, puzzle.guests).map(gi);
        const hm = groupMembers(w.h, puzzle.guests).map(gi);
        for (const x of gm) for (const y of hm) if (x !== y) addPair(x, y, 'notNext');
        break;
      }
      case 'count':
        counts.push({
          members: groupMembers(w.g, puzzle.guests).map(gi),
          pool: pi(w.pool),
          n: w.n,
        });
        break;
    }
  }

  const all = board.allMask;
  const relMask: Record<PairWishType, number[]> = {
    next: board.nextMask.slice(),
    notNext: board.seats.map((s) => all & ~at(board.nextMask, s.index) & ~bit(s.index)),
    across: board.acrossMask.slice(),
    samePool: board.samePoolMask.slice(),
    diffPool: board.seats.map((s) => all & ~at(board.poolMask, s.poolIdx)),
  };

  return {
    puzzle,
    board,
    k,
    empties: board.n - k,
    unary,
    unaryWishCount,
    pairs,
    alones,
    neighbors,
    shares,
    counts,
    relMask,
    poolSizes: puzzle.layout.map((p) => p.size),
  };
}

function isSingle(mask: number): boolean {
  return mask !== 0 && (mask & (mask - 1)) === 0;
}

function lowIndex(mask: number): number {
  return 31 - Math.clz32(mask & -mask);
}

/** Pool index if the mask lies inside a single pool, else -1. */
function poolOfMask(c: Compiled, mask: number): number {
  if (!mask) return -1;
  const pm = c.board.poolMask;
  for (let p = 0; p < pm.length; p++) {
    if ((mask & ~at(pm, p)) === 0) return p;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Deduction rules. Each mutates `dom` and returns CONTRA, NONE or CHANGED.

/** L1: a seated guest's seat is taken for everyone else. */
function ruleSingles(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  for (let g = 0; g < c.k; g++) {
    const d = at(dom, g);
    if (d === 0) return CONTRA;
    if (!isSingle(d)) continue;
    for (let h = 0; h < c.k; h++) {
      if (h === g) continue;
      const dh = at(dom, h);
      if (dh & d) {
        const nd = dh & ~d;
        if (nd === 0) return CONTRA;
        dom[h] = nd;
        changed = CHANGED;
      }
    }
  }
  return changed;
}

/** L2: two-guest wishes (next to, across, same pool...). */
function rulePairs(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  for (const p of c.pairs) {
    const masks = c.relMask[p.rel];
    const da = at(dom, p.a);
    const db = at(dom, p.b);
    let na = 0;
    let m = da;
    while (m) {
      const low = m & -m;
      const s = 31 - Math.clz32(low);
      m ^= low;
      if (at(masks, s) & db) na |= low;
    }
    let nb = 0;
    m = db;
    while (m) {
      const low = m & -m;
      const s = 31 - Math.clz32(low);
      m ^= low;
      if (at(masks, s) & na) nb |= low;
    }
    if (na === 0 || nb === 0) return CONTRA;
    if (na !== da) {
      dom[p.a] = na;
      changed = CHANGED;
    }
    if (nb !== db) {
      dom[p.b] = nb;
      changed = CHANGED;
    }
  }
  return changed;
}

/** L2: "someone sits right next to X". */
function ruleNeighbors(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  const nextMask = c.board.nextMask;
  for (const a of c.neighbors) {
    let union = 0;
    for (let g = 0; g < c.k; g++) if (g !== a) union |= at(dom, g);
    const da = at(dom, a);
    let na = 0;
    let m = da;
    while (m) {
      const low = m & -m;
      const s = 31 - Math.clz32(low);
      m ^= low;
      if (at(nextMask, s) & union) na |= low;
    }
    if (na === 0) return CONTRA;
    if (na !== da) {
      dom[a] = na;
      changed = CHANGED;
    }
    if (isSingle(na)) {
      const around = at(nextMask, lowIndex(na));
      let who = -1;
      let count = 0;
      for (let g = 0; g < c.k; g++) {
        if (g === a) continue;
        if (at(dom, g) & around) {
          who = g;
          count++;
        }
      }
      if (count === 0) return CONTRA;
      if (count === 1) {
        const dw = at(dom, who);
        const nd = dw & around;
        if (nd !== dw) {
          dom[who] = nd;
          changed = CHANGED;
        }
      }
    }
  }
  return changed;
}

/** L2: when every seat is filled, a seat only one guest can reach is theirs. */
function ruleHiddenSingles(c: Compiled, dom: number[]): Step {
  if (c.empties !== 0) return NONE;
  let changed: Step = NONE;
  for (let s = 0; s < c.board.n; s++) {
    const b = bit(s);
    let who = -1;
    let count = 0;
    for (let g = 0; g < c.k; g++) {
      if (at(dom, g) & b) {
        who = g;
        count++;
      }
    }
    if (count === 0) return CONTRA;
    if (count === 1 && at(dom, who) !== b) {
      dom[who] = b;
      changed = CHANGED;
    }
  }
  return changed;
}

/** L3: guests who must sit alone in their pool. */
function ruleAlone(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  const pm = c.board.poolMask;
  for (const grp of c.alones) {
    for (const x of grp.members) {
      const px = poolOfMask(c, at(dom, x));
      if (px >= 0) {
        const mask = at(pm, px);
        for (let g = 0; g < c.k; g++) {
          if (g === x) continue;
          const dg = at(dom, g);
          if (dg & mask) {
            const nd = dg & ~mask;
            if (nd === 0) return CONTRA;
            dom[g] = nd;
            changed = CHANGED;
          }
        }
      }
      for (let g = 0; g < c.k; g++) {
        if (g === x) continue;
        const pg = poolOfMask(c, at(dom, g));
        if (pg < 0) continue;
        const dx = at(dom, x);
        const mask = at(pm, pg);
        if (dx & mask) {
          const nd = dx & ~mask;
          if (nd === 0) return CONTRA;
          dom[x] = nd;
          changed = CHANGED;
        }
      }
    }
  }
  return changed;
}

/** L3: a group that shares one pool. */
function ruleShare(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  const pm = c.board.poolMask;
  for (const grp of c.shares) {
    let allowed = 0;
    for (let p = 0; p < pm.length; p++) {
      if (at(c.poolSizes, p) < grp.members.length) continue;
      const mask = at(pm, p);
      if (grp.members.every((x) => at(dom, x) & mask)) allowed |= mask;
    }
    for (const x of grp.members) {
      const dx = at(dom, x);
      const nd = dx & allowed;
      if (nd === 0) return CONTRA;
      if (nd !== dx) {
        dom[x] = nd;
        changed = CHANGED;
      }
    }
  }
  return changed;
}

/** L3: "the warm pool has exactly two ...". */
function ruleCount(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  for (const cc of c.counts) {
    const mask = at(c.board.poolMask, cc.pool);
    let must = 0;
    let may = 0;
    for (const x of cc.members) {
      const d = at(dom, x);
      if ((d & ~mask) === 0) must++;
      if (d & mask) may++;
    }
    if (must > cc.n || may < cc.n) return CONTRA;
    if (must === cc.n || may === cc.n) {
      const keepInside = must !== cc.n;
      for (const x of cc.members) {
        const d = at(dom, x);
        if (d & mask && d & ~mask) {
          dom[x] = keepInside ? d & mask : d & ~mask;
          changed = CHANGED;
        }
      }
    }
  }
  return changed;
}

/** L3: pools only hold so many guests (and with no spare seats, must be filled). */
function ruleCapacity(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  const pm = c.board.poolMask;
  for (let p = 0; p < pm.length; p++) {
    const mask = at(pm, p);
    const size = at(c.poolSizes, p);
    let forced = 0;
    let reach = 0;
    for (let g = 0; g < c.k; g++) {
      const d = at(dom, g);
      if ((d & ~mask) === 0) forced++;
      if (d & mask) reach++;
    }
    if (forced > size) return CONTRA;
    if (forced === size) {
      for (let g = 0; g < c.k; g++) {
        const d = at(dom, g);
        if (d & mask && d & ~mask) {
          dom[g] = d & ~mask;
          changed = CHANGED;
        }
      }
    }
    const minOccupied = Math.max(0, size - c.empties);
    if (reach < minOccupied) return CONTRA;
    if (minOccupied > 0 && reach === minOccupied) {
      for (let g = 0; g < c.k; g++) {
        const d = at(dom, g);
        if (d & mask && d & ~mask) {
          dom[g] = d & mask;
          changed = CHANGED;
        }
      }
    }
  }
  return changed;
}

/** L4: two or three guests who can only use the same two or three seats. */
function ruleSubsets(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  const open: number[] = [];
  for (let g = 0; g < c.k; g++) if (!isSingle(at(dom, g))) open.push(g);
  const claim = (group: number[], union: number): Step => {
    let out: Step = NONE;
    for (let g = 0; g < c.k; g++) {
      if (group.includes(g)) continue;
      const d = at(dom, g);
      if (d & union) {
        const nd = d & ~union;
        if (nd === 0) return CONTRA;
        dom[g] = nd;
        out = CHANGED;
      }
    }
    return out;
  };
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      const a = open[i] ?? 0;
      const b = open[j] ?? 0;
      const u2 = at(dom, a) | at(dom, b);
      const p2 = popcount(u2);
      if (p2 < 2) return CONTRA;
      if (p2 === 2) {
        const r = claim([a, b], u2);
        if (r === CONTRA) return CONTRA;
        if (r === CHANGED) changed = CHANGED;
      }
      for (let l = j + 1; l < open.length; l++) {
        const d = open[l] ?? 0;
        const u3 = u2 | at(dom, d);
        const p3 = popcount(u3);
        if (p3 < 3) return CONTRA;
        if (p3 === 3) {
          const r = claim([a, b, d], u3);
          if (r === CONTRA) return CONTRA;
          if (r === CHANGED) changed = CHANGED;
        }
      }
    }
  }
  return changed;
}

type Rule = (c: Compiled, dom: number[]) => Step;

const LEVEL_RULES: Rule[][] = [
  [],
  [ruleSingles],
  [rulePairs, ruleNeighbors, ruleHiddenSingles],
  [ruleAlone, ruleShare, ruleCount, ruleCapacity],
  [ruleSubsets],
];

function applyRules(c: Compiled, dom: number[], rules: Rule[]): Step {
  let changed: Step = NONE;
  for (const rule of rules) {
    const r = rule(c, dom);
    if (r === CONTRA) return CONTRA;
    if (r === CHANGED) changed = CHANGED;
  }
  return changed;
}

/** Run every rule up to `maxLevel` until nothing changes. False on contradiction. */
export function propagate(c: Compiled, dom: number[], maxLevel = 4): boolean {
  for (let iter = 0; iter < 500; iter++) {
    let any = false;
    for (let level = 1; level <= Math.min(maxLevel, 4); level++) {
      const r = applyRules(c, dom, LEVEL_RULES[level] ?? []);
      if (r === CONTRA) return false;
      if (r === CHANGED) any = true;
    }
    if (!any) return true;
  }
  return true;
}

export function initialDomains(c: Compiled): number[] {
  return c.unary.slice();
}

// ---------------------------------------------------------------------------
// Symmetry

function permuteInPool(c: Compiled, mask: number, poolIdx: number, perm: readonly number[]): number {
  const start = at(c.board.poolStart, poolIdx);
  const size = at(c.poolSizes, poolIdx);
  let out = 0;
  for (let i = 0; i < size; i++) {
    if (mask & bit(start + i)) out |= bit(start + at(perm, i));
  }
  return out;
}

function poolPerms(c: Compiled, poolIdx: number): number[][] {
  const size = c.puzzle.layout[poolIdx]?.size ?? 2;
  return GEOMETRY[size].perms;
}

/** Per pool, the symmetries that leave every guest's options unchanged. */
function stabilizer(c: Compiled, dom: readonly number[]): number[][][] {
  const out: number[][][] = [];
  for (let p = 0; p < c.poolSizes.length; p++) {
    const mask = at(c.board.poolMask, p);
    out.push(
      poolPerms(c, p).filter((perm) => {
        for (let g = 0; g < c.k; g++) {
          const part = at(dom, g) & mask;
          if (permuteInPool(c, part, p, perm) !== part) return false;
        }
        return true;
      })
    );
  }
  return out;
}

/** One representative seat per symmetry orbit of the guest's options. */
function orbitReps(c: Compiled, dom: readonly number[], g: number, stab: number[][][]): number[] {
  const reps: number[] = [];
  let seen = 0;
  let m = at(dom, g);
  while (m) {
    const low = m & -m;
    const s = 31 - Math.clz32(low);
    m ^= low;
    if (seen & low) continue;
    reps.push(s);
    const poolIdx = at(c.board.poolOfSeat, s);
    for (const perm of stab[poolIdx] ?? []) seen |= permuteInPool(c, low, poolIdx, perm);
    seen |= low;
  }
  return reps;
}

export function canonicalKey(c: Compiled, seatOf: readonly number[]): string {
  const occ: number[] = new Array<number>(c.board.n).fill(-1);
  seatOf.forEach((s, g) => {
    occ[s] = g;
  });
  const parts: string[] = [];
  for (let p = 0; p < c.poolSizes.length; p++) {
    const start = at(c.board.poolStart, p);
    const size = at(c.poolSizes, p);
    const tuple = occ.slice(start, start + size);
    let best: number[] | undefined;
    for (const perm of poolPerms(c, p)) {
      const t2: number[] = new Array<number>(size).fill(-1);
      for (let i = 0; i < size; i++) t2[at(perm, i)] = at(tuple, i);
      if (!best || lexLess(t2, best)) best = t2;
    }
    parts.push((best ?? tuple).join(','));
  }
  return parts.join('|');
}

function lexLess(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const x = at(a, i);
    const y = at(b, i);
    if (x !== y) return x < y;
  }
  return false;
}

/** All mirror images of a full seating (one per symmetry of the board). */
export function variantsOf(c: Compiled, seatOf: readonly number[]): number[][] {
  let globalPerms: number[][] = [Array.from({ length: c.board.n }, (_, i) => i)];
  for (let p = 0; p < c.poolSizes.length; p++) {
    const start = at(c.board.poolStart, p);
    const next: number[][] = [];
    for (const base of globalPerms) {
      for (const perm of poolPerms(c, p)) {
        const g = base.slice();
        for (let i = 0; i < perm.length; i++) g[start + i] = start + at(perm, i);
        next.push(g);
      }
    }
    globalPerms = next;
  }
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const perm of globalPerms) {
    const v = seatOf.map((s) => at(perm, s));
    const key = v.join(',');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Direct checks (independent of propagation)

export function isValidFull(c: Compiled, seatOf: readonly number[]): boolean {
  if (seatOf.length !== c.k) return false;
  let occupied = 0;
  for (const s of seatOf) {
    if (s < 0 || s >= c.board.n) return false;
    if (occupied & bit(s)) return false;
    occupied |= bit(s);
  }
  const b = c.board;
  for (let g = 0; g < c.k; g++) {
    if (!(at(c.unary, g) & bit(at(seatOf, g)))) return false;
  }
  for (const p of c.pairs) {
    if (!(at(c.relMask[p.rel], at(seatOf, p.a)) & bit(at(seatOf, p.b)))) return false;
  }
  for (const grp of c.alones) {
    for (const x of grp.members) {
      if (at(b.samePoolMask, at(seatOf, x)) & occupied) return false;
    }
  }
  for (const a of c.neighbors) {
    if (!(at(b.nextMask, at(seatOf, a)) & occupied)) return false;
  }
  for (const grp of c.shares) {
    const pools = new Set(grp.members.map((x) => at(b.poolOfSeat, at(seatOf, x))));
    if (pools.size > 1) return false;
  }
  for (const cc of c.counts) {
    let n = 0;
    for (const x of cc.members) if (at(b.poolOfSeat, at(seatOf, x)) === cc.pool) n++;
    if (n !== cc.n) return false;
  }
  return true;
}

export function placementToSeats(puzzle: Puzzle, placement: Placement): number[] | undefined {
  const out: number[] = [];
  for (const id of puzzle.guests) {
    const s = placement[id];
    if (s === undefined) return undefined;
    out.push(s);
  }
  return out;
}

export function seatsToPlacement(puzzle: Puzzle, seatOf: readonly number[]): Placement {
  const out: Placement = {};
  puzzle.guests.forEach((id, g) => {
    const s = seatOf[g];
    if (s !== undefined) out[id] = s;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Counting solutions

export type CountResult = {
  /** Number of distinct solution classes found (stops at the limit). */
  classes: number;
  /** One seating per class found. */
  solutions: number[][];
  nodes: number;
  /** True when the node budget ran out before the search finished. */
  aborted: boolean;
};

export function countSolutions(
  c: Compiled,
  limit = 2,
  nodeBudget = 60000,
  startDomains?: readonly number[]
): CountResult {
  const keys = new Set<string>();
  const solutions: number[][] = [];
  let nodes = 0;
  let stop = false;
  let aborted = false;

  const visit = (dom: number[]): void => {
    if (stop) return;
    nodes++;
    if (nodes > nodeBudget) {
      aborted = true;
      stop = true;
      return;
    }
    if (!propagate(c, dom, 4)) return;
    let pick = -1;
    let best = 99;
    for (let g = 0; g < c.k; g++) {
      const pc = popcount(at(dom, g));
      if (pc > 1 && pc < best) {
        best = pc;
        pick = g;
      }
    }
    if (pick < 0) {
      const seatOf = dom.map(lowIndex);
      if (!isValidFull(c, seatOf)) return;
      const key = canonicalKey(c, seatOf);
      if (!keys.has(key)) {
        keys.add(key);
        solutions.push(seatOf);
        if (keys.size >= limit) stop = true;
      }
      return;
    }
    const stab = stabilizer(c, dom);
    for (const s of orbitReps(c, dom, pick, stab)) {
      const child = dom.slice();
      child[pick] = bit(s);
      visit(child);
      if (stop) return;
    }
  };

  const start = initialDomains(c);
  if (startDomains) {
    for (let g = 0; g < c.k; g++) start[g] = at(start, g) & at(startDomains, g);
  }
  if (start.every((d) => d !== 0)) visit(start);
  return { classes: keys.size, solutions, nodes, aborted };
}

// ---------------------------------------------------------------------------
// Difficulty rating

export const LEVEL_NAMES = ['free', 'direct', 'pairs', 'groups', 'subsets', 'what-if'];
const LEVEL_WEIGHT = [0, 1, 2, 4, 7, 12];

export type Rating = {
  /** Solvable by deduction alone (no guessing). */
  deducible: boolean;
  score: number;
  /** Hardest technique needed (1..5). */
  maxLevel: number;
  /** How many passes each technique level needed. */
  passes: number[];
  /** Free "pick either mirror" placements. */
  mirrors: number;
};

function wlogStep(c: Compiled, dom: number[]): boolean {
  const stab = stabilizer(c, dom);
  for (let g = 0; g < c.k; g++) {
    const d = at(dom, g);
    if (isSingle(d)) continue;
    const reps = orbitReps(c, dom, g, stab);
    if (reps.length === 1) {
      dom[g] = bit(reps[0] ?? 0);
      return true;
    }
  }
  return false;
}

function lookahead(c: Compiled, dom: number[]): Step {
  let changed: Step = NONE;
  for (let g = 0; g < c.k; g++) {
    const d = at(dom, g);
    if (isSingle(d)) continue;
    let m = d;
    while (m) {
      const low = m & -m;
      m ^= low;
      const trial = dom.slice();
      trial[g] = low;
      if (!propagate(c, trial, 4)) {
        const nd = at(dom, g) & ~low;
        if (nd === 0) return CONTRA;
        dom[g] = nd;
        changed = CHANGED;
      }
    }
    if (changed === CHANGED) return CHANGED;
  }
  return changed;
}

export function rate(c: Compiled): Rating {
  const dom = initialDomains(c);
  const passes = [0, 0, 0, 0, 0, 0];
  let score = c.unaryWishCount * (LEVEL_WEIGHT[1] ?? 1);
  let maxLevel = c.unaryWishCount > 0 ? 1 : 0;
  let mirrors = 0;
  const fail = (): Rating => ({ deducible: false, score, maxLevel, passes, mirrors });
  if (dom.some((d) => d === 0)) return fail();

  for (let iter = 0; iter < 400; iter++) {
    if (dom.every(isSingle)) {
      return isValidFull(c, dom.map(lowIndex))
        ? { deducible: true, score, maxLevel, passes, mirrors }
        : fail();
    }
    const l1 = applyRules(c, dom, LEVEL_RULES[1] ?? []);
    if (l1 === CONTRA) return fail();
    if (l1 === CHANGED) {
      passes[1] = (passes[1] ?? 0) + 1;
      score += LEVEL_WEIGHT[1] ?? 0;
      maxLevel = Math.max(maxLevel, 1);
      continue;
    }
    if (wlogStep(c, dom)) {
      mirrors++;
      continue;
    }
    let progressed = false;
    for (let level = 2; level <= 5; level++) {
      const r = level === 5 ? lookahead(c, dom) : applyRules(c, dom, LEVEL_RULES[level] ?? []);
      if (r === CONTRA) return fail();
      if (r === CHANGED) {
        passes[level] = (passes[level] ?? 0) + 1;
        score += LEVEL_WEIGHT[level] ?? 0;
        maxLevel = Math.max(maxLevel, level);
        progressed = true;
        break;
      }
    }
    if (!progressed) return fail();
  }
  return fail();
}

// ---------------------------------------------------------------------------
// One-stop analysis used by the builder and the server

export type Verdict = 'none' | 'unique' | 'several';

export type Analysis = {
  verdict: Verdict;
  /** A seating that satisfies every wish (when one exists). */
  example?: number[];
  /** A second, genuinely different seating (when several exist). */
  other?: number[];
  rating?: Rating;
  aborted: boolean;
};

export function analyze(puzzle: Puzzle): Analysis {
  const c = compile(puzzle);
  const res = countSolutions(c, 2);
  const [first, second] = res.solutions;
  if (res.classes === 0) {
    return { verdict: res.aborted ? 'several' : 'none', aborted: res.aborted };
  }
  if (res.classes >= 2 || res.aborted) {
    return {
      verdict: 'several',
      aborted: res.aborted,
      ...(first ? { example: first } : {}),
      ...(second ? { other: second } : {}),
    };
  }
  return {
    verdict: 'unique',
    aborted: false,
    ...(first ? { example: first } : {}),
    rating: rate(c),
  };
}
