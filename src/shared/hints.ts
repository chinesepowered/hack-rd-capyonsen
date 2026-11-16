// The three hints. Each one is computed from the stored solution and the
// player's current board, so it always helps from where they are.

import { isGuestId, type GuestId } from './cast';
import { bit, type PoolId } from './layout';
import { compile, countSolutions, variantsOf, type Puzzle } from './solver';
import { wishStatus, type Placement } from './wishes';

export type HintKind = 'wish' | 'pool' | 'seat';

export const HINT_KINDS: readonly HintKind[] = ['wish', 'pool', 'seat'];

export function isHintKind(value: unknown): value is HintKind {
  return value === 'wish' || value === 'pool' || value === 'seat';
}

export type HintResult =
  /** A wish that is broken now, or can no longer come true. */
  | { kind: 'wish'; wish: number; reason: 'broken' | 'doomed' }
  /** Nothing is broken yet, but this guest cannot stay where they are. */
  | { kind: 'misplaced'; guest: GuestId }
  | { kind: 'pool'; guest: GuestId; pool: PoolId }
  | { kind: 'seat'; guest: GuestId; seat: number }
  | { kind: 'allGood' };

/** The mirror image of the solution that best matches the player's board. */
export function closestVariant(
  puzzle: Puzzle,
  solution: readonly number[],
  placement: Placement
): number[] {
  const c = compile(puzzle);
  let best: number[] = solution.slice();
  let bestScore = -1;
  for (const v of variantsOf(c, solution)) {
    let score = 0;
    puzzle.guests.forEach((id, g) => {
      if (placement[id] !== undefined && placement[id] === v[g]) score++;
    });
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function poolOfSeat(puzzle: Puzzle, seat: number): PoolId | undefined {
  let start = 0;
  for (const pool of puzzle.layout) {
    if (seat >= start && seat < start + pool.size) return pool.id;
    start += pool.size;
  }
  return undefined;
}

function wishCanStillComeTrue(puzzle: Puzzle, wishIndex: number, placement: Placement): boolean {
  const wish = puzzle.wishes[wishIndex];
  if (!wish) return true;
  const c = compile({ ...puzzle, wishes: [wish] });
  const fixed = puzzle.guests.map((id) => {
    const s = placement[id];
    return s === undefined ? c.board.allMask : bit(s);
  });
  return countSolutions(c, 1, 20000, fixed).classes > 0;
}

export function computeHint(
  puzzle: Puzzle,
  solution: readonly number[],
  placement: Placement,
  kind: HintKind
): HintResult {
  const c = compile(puzzle);
  const ctx = { board: c.board, guests: puzzle.guests, placement };
  const variant = closestVariant(puzzle, solution, placement);
  const solvedSeat = (id: GuestId): number => variant[puzzle.guests.indexOf(id)] ?? -1;

  if (kind === 'wish') {
    const broken = puzzle.wishes.findIndex((w) => wishStatus(w, ctx) === 'broken');
    if (broken >= 0) return { kind: 'wish', wish: broken, reason: 'broken' };
    for (let i = 0; i < puzzle.wishes.length; i++) {
      if (!wishCanStillComeTrue(puzzle, i, placement)) {
        return { kind: 'wish', wish: i, reason: 'doomed' };
      }
    }
    const wrong = puzzle.guests.find(
      (id) => placement[id] !== undefined && placement[id] !== solvedSeat(id)
    );
    if (wrong) return { kind: 'misplaced', guest: wrong };
    return { kind: 'allGood' };
  }

  if (kind === 'pool') {
    const wrongPool = puzzle.guests.find((id) => {
      const s = placement[id];
      return s !== undefined && poolOfSeat(puzzle, s) !== poolOfSeat(puzzle, solvedSeat(id));
    });
    const waiting = puzzle.guests.find((id) => placement[id] === undefined);
    const guest = wrongPool ?? waiting;
    if (!guest) return { kind: 'allGood' };
    const pool = poolOfSeat(puzzle, solvedSeat(guest));
    if (!pool) return { kind: 'allGood' };
    return { kind: 'pool', guest, pool };
  }

  const waiting = puzzle.guests.find((id) => placement[id] === undefined);
  const wrong = puzzle.guests.find(
    (id) => placement[id] !== undefined && placement[id] !== solvedSeat(id)
  );
  const guest = waiting ?? wrong;
  if (!guest) return { kind: 'allGood' };
  return { kind: 'seat', guest, seat: solvedSeat(guest) };
}

/** Apply a seat hint to a board: the guest moves in, anyone in the way waits on the deck. */
export function applySeatHint(placement: Placement, guest: GuestId, seat: number): Placement {
  const next: Placement = {};
  for (const [id, s] of Object.entries(placement)) {
    if (!isGuestId(id) || s === undefined || s === seat || id === guest) continue;
    next[id] = s;
  }
  next[guest] = seat;
  return next;
}
