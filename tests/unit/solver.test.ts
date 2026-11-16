import { describe, expect, it } from 'vitest';
import { GUEST_IDS, type GuestId } from '../../src/shared/cast';
import { buildBoard, LAYOUT_PRESETS, seatCount, type PoolSpec } from '../../src/shared/layout';
import { createRng } from '../../src/shared/rng';
import {
  analyze,
  canonicalKey,
  compile,
  countSolutions,
  isValidFull,
  rate,
  seatsToPlacement,
  variantsOf,
  type Puzzle,
} from '../../src/shared/solver';
import { TUTORIAL_PUZZLE } from '../../src/shared/tutorial';
import { trueWishes } from '../../src/shared/generator';
import { wishStatus, type Wish } from '../../src/shared/wishes';

function* permutations(n: number, k: number, prefix: number[] = []): Generator<number[]> {
  if (prefix.length === k) {
    yield prefix;
    return;
  }
  for (let s = 0; s < n; s++) {
    if (prefix.includes(s)) continue;
    yield* permutations(n, k, [...prefix, s]);
  }
}

/** Reference implementation: try every seating. */
function bruteForceClasses(puzzle: Puzzle): number {
  const c = compile(puzzle);
  const keys = new Set<string>();
  for (const seats of permutations(c.board.n, c.k)) {
    if (isValidFull(c, seats)) keys.add(canonicalKey(c, seats));
  }
  return keys.size;
}

function randomPuzzle(seed: number): Puzzle {
  const rng = createRng(seed);
  const small = LAYOUT_PRESETS.filter((l) => seatCount(l) <= 7);
  const layout = rng.pick(small);
  const n = seatCount(layout);
  const k = Math.min(n, 3 + rng.int(3));
  const guests = rng.shuffle(GUEST_IDS).slice(0, k);
  const seats = rng.shuffle(Array.from({ length: n }, (_, i) => i)).slice(0, k);
  const placement = seatsToPlacement({ layout, guests, wishes: [] }, seats);
  const pool = trueWishes(layout, guests, placement, rng);
  const wishes: Wish[] = rng.shuffle(pool).slice(0, 1 + rng.int(4));
  // Sprinkle in a wish that may be false so "no solution" cases are covered too.
  if (rng.next() < 0.3) {
    const other = guests[0];
    const second = guests[1];
    if (other && second) wishes.push({ t: 'across', a: other, b: second });
  }
  return { layout, guests, wishes };
}

describe('board geometry', () => {
  it('describes rows of two, rows of three and two-by-two pools', () => {
    const layout: PoolSpec[] = [
      { id: 'hot', size: 2 },
      { id: 'warm', size: 3 },
      { id: 'yuzu', size: 4 },
    ];
    const b = buildBoard(layout);
    expect(b.n).toBe(9);
    expect(b.seats.map((s) => s.kind).join(',')).toBe(
      'corner,corner,corner,middle,corner,corner,corner,corner,corner'
    );
    // Row of three: the middle seat has two neighbors.
    expect(b.nextMask[3]).toBe((1 << 2) | (1 << 4));
    // Two-by-two: seat 5 sits next to 6 and across from 7.
    expect(b.nextMask[5]).toBe(1 << 6);
    expect(b.acrossMask[5]).toBe(1 << 7);
    expect(b.acrossMask[2]).toBe(0);
  });
});

describe('counting solutions up to mirror images', () => {
  const two: GuestId[] = ['momo', 'kiwi'];

  it('treats the two seats of a little pool as mirror images', () => {
    const puzzle: Puzzle = { layout: [{ id: 'little', size: 2 }], guests: two, wishes: [] };
    expect(countSolutions(compile(puzzle), 10).classes).toBe(1);
  });

  it('finds three different arrangements of two guests in a row of three', () => {
    const puzzle: Puzzle = { layout: [{ id: 'hot', size: 3 }], guests: two, wishes: [] };
    expect(countSolutions(compile(puzzle), 10).classes).toBe(3);
    expect(bruteForceClasses(puzzle)).toBe(3);
  });

  it('finds next-to, across and diagonal in a two-by-two pool', () => {
    const puzzle: Puzzle = { layout: [{ id: 'warm', size: 4 }], guests: two, wishes: [] };
    expect(countSolutions(compile(puzzle), 10).classes).toBe(3);
    const across: Puzzle = { ...puzzle, wishes: [{ t: 'across', a: 'momo', b: 'kiwi' }] };
    expect(countSolutions(compile(across), 10).classes).toBe(1);
  });

  it('matches a brute-force search on 120 random small springs', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const puzzle = randomPuzzle(seed);
      const expected = bruteForceClasses(puzzle);
      const got = countSolutions(compile(puzzle), 1000, 1_000_000);
      expect(got.aborted).toBe(false);
      expect(got.classes, `seed ${seed}`).toBe(expected);
    }
  });

  it('lists every mirror image of a seating', () => {
    const puzzle: Puzzle = {
      layout: [
        { id: 'hot', size: 4 },
        { id: 'little', size: 2 },
      ],
      guests: ['momo', 'kiwi', 'pip'],
      wishes: [],
    };
    const c = compile(puzzle);
    const variants = variantsOf(c, [0, 1, 4]);
    expect(variants).toHaveLength(8);
    const keys = new Set(variants.map((v) => canonicalKey(c, v)));
    expect(keys.size).toBe(1);
  });
});

describe('direct checks agree with live wish status', () => {
  it('isValidFull is true exactly when every wish shows ok', () => {
    for (let seed = 200; seed < 320; seed++) {
      const puzzle = randomPuzzle(seed);
      const c = compile(puzzle);
      const rng = createRng(seed * 7);
      for (let trial = 0; trial < 10; trial++) {
        const seats = rng
          .shuffle(Array.from({ length: c.board.n }, (_, i) => i))
          .slice(0, c.k);
        const placement = seatsToPlacement(puzzle, seats);
        const ctx = { board: c.board, guests: puzzle.guests, placement };
        const allOk = puzzle.wishes.every((w) => wishStatus(w, ctx) === 'ok');
        expect(isValidFull(c, seats), `seed ${seed}`).toBe(allOk);
      }
    }
  });
});

describe('difficulty rating', () => {
  it('solves the tutorial by plain deduction', () => {
    const c = compile(TUTORIAL_PUZZLE);
    expect(countSolutions(c, 3).classes).toBe(1);
    const r = rate(c);
    expect(r.deducible).toBe(true);
    expect(r.maxLevel).toBeLessThanOrEqual(2);
  });

  it('reports none, several or unique', () => {
    const base: Puzzle = {
      layout: [
        { id: 'hot', size: 2 },
        { id: 'little', size: 2 },
      ],
      guests: ['momo', 'kiwi', 'pip'],
      wishes: [{ t: 'inPool', a: 'pip', pool: 'hot' }],
    };
    expect(analyze(base).verdict).toBe('several');
    expect(analyze(TUTORIAL_PUZZLE).verdict).toBe('unique');
    const impossible: Puzzle = {
      ...base,
      wishes: [
        { t: 'inPool', a: 'pip', pool: 'hot' },
        { t: 'notInPool', a: 'pip', pool: 'hot' },
      ],
    };
    expect(analyze(impossible).verdict).toBe('none');
  });

  it('only calls a spring deducible when it has exactly one solution', () => {
    for (let seed = 400; seed < 440; seed++) {
      const puzzle = randomPuzzle(seed);
      const c = compile(puzzle);
      const res = countSolutions(c, 2);
      const r = rate(c);
      if (r.deducible) expect(res.classes).toBe(1);
    }
  });
});
