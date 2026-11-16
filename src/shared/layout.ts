// Pools, seats and their geometry.
//
// Every pool is a small tub with seats along its rim:
//   2 seats: one row of two        (both corner seats, next to each other)
//   3 seats: one row of three      (corner, middle, corner)
//   4 seats: two facing rows of two (all corners; rows face each other "across")

export type PoolId = 'hot' | 'warm' | 'yuzu' | 'little';
export type PoolSize = 2 | 3 | 4;
export type PoolSpec = { id: PoolId; size: PoolSize };
export type SeatKind = 'corner' | 'middle';

export const POOL_IDS: readonly PoolId[] = ['hot', 'warm', 'yuzu', 'little'];

const POOL_ID_SET: ReadonlySet<string> = new Set(POOL_IDS);

export function isPoolId(value: unknown): value is PoolId {
  return typeof value === 'string' && POOL_ID_SET.has(value);
}

export function isPoolSize(value: unknown): value is PoolSize {
  return value === 2 || value === 3 || value === 4;
}

export const POOL_NAME: Record<PoolId, string> = {
  hot: 'hot pool',
  warm: 'warm pool',
  yuzu: 'yuzu pool',
  little: 'little pool',
};

export type SeatInfo = {
  index: number;
  pool: PoolId;
  poolIdx: number;
  local: number;
  row: number;
  col: number;
  kind: SeatKind;
};

type Geometry = {
  rc: [number, number][];
  kinds: SeatKind[];
  next: [number, number][];
  across: [number, number][];
  /** Symmetries of the pool: perm[i] is where local seat i goes. */
  perms: number[][];
};

export const GEOMETRY: Record<PoolSize, Geometry> = {
  2: {
    rc: [
      [0, 0],
      [0, 1],
    ],
    kinds: ['corner', 'corner'],
    next: [[0, 1]],
    across: [],
    perms: [
      [0, 1],
      [1, 0],
    ],
  },
  3: {
    rc: [
      [0, 0],
      [0, 1],
      [0, 2],
    ],
    kinds: ['corner', 'middle', 'corner'],
    next: [
      [0, 1],
      [1, 2],
    ],
    across: [],
    perms: [
      [0, 1, 2],
      [2, 1, 0],
    ],
  },
  4: {
    rc: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
    kinds: ['corner', 'corner', 'corner', 'corner'],
    next: [
      [0, 1],
      [2, 3],
    ],
    across: [
      [0, 2],
      [1, 3],
    ],
    perms: [
      [0, 1, 2, 3],
      [1, 0, 3, 2],
      [2, 3, 0, 1],
      [3, 2, 1, 0],
    ],
  },
};

export type Board = {
  layout: readonly PoolSpec[];
  seats: SeatInfo[];
  n: number;
  allMask: number;
  /** Seat mask per pool (by pool position in the layout). */
  poolMask: number[];
  poolStart: number[];
  poolOfSeat: number[];
  nextMask: number[];
  acrossMask: number[];
  /** Other seats in the same pool. */
  samePoolMask: number[];
  kindMask: Record<SeatKind, number>;
};

export function bit(i: number): number {
  return 1 << i;
}

export function popcount(mask: number): number {
  let m = mask;
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}

/** Index of the lowest set bit, or -1. */
export function lowBit(mask: number): number {
  if (!mask) return -1;
  return 31 - Math.clz32(mask & -mask);
}

export function bitsOf(mask: number): number[] {
  const out: number[] = [];
  let m = mask;
  while (m) {
    const low = m & -m;
    out.push(31 - Math.clz32(low));
    m ^= low;
  }
  return out;
}

const boardCache = new Map<string, Board>();

export function layoutKey(layout: readonly PoolSpec[]): string {
  return layout.map((p) => `${p.id}${p.size}`).join('-');
}

export function buildBoard(layout: readonly PoolSpec[]): Board {
  const key = layoutKey(layout);
  const cached = boardCache.get(key);
  if (cached) return cached;

  const seats: SeatInfo[] = [];
  const poolMask: number[] = [];
  const poolStart: number[] = [];
  layout.forEach((pool, poolIdx) => {
    const geo = GEOMETRY[pool.size];
    poolStart.push(seats.length);
    let mask = 0;
    geo.rc.forEach(([row, col], local) => {
      const index = seats.length;
      mask |= bit(index);
      seats.push({
        index,
        pool: pool.id,
        poolIdx,
        local,
        row,
        col,
        kind: geo.kinds[local] ?? 'corner',
      });
    });
    poolMask.push(mask);
  });

  const n = seats.length;
  const nextMask: number[] = new Array<number>(n).fill(0);
  const acrossMask: number[] = new Array<number>(n).fill(0);
  layout.forEach((pool, poolIdx) => {
    const geo = GEOMETRY[pool.size];
    const start = poolStart[poolIdx] ?? 0;
    for (const [a, b] of geo.next) {
      nextMask[start + a] = (nextMask[start + a] ?? 0) | bit(start + b);
      nextMask[start + b] = (nextMask[start + b] ?? 0) | bit(start + a);
    }
    for (const [a, b] of geo.across) {
      acrossMask[start + a] = (acrossMask[start + a] ?? 0) | bit(start + b);
      acrossMask[start + b] = (acrossMask[start + b] ?? 0) | bit(start + a);
    }
  });

  const poolOfSeat = seats.map((s) => s.poolIdx);
  const samePoolMask = seats.map(
    (s) => (poolMask[s.poolIdx] ?? 0) & ~bit(s.index)
  );
  const kindMask: Record<SeatKind, number> = { corner: 0, middle: 0 };
  for (const s of seats) {
    kindMask[s.kind] |= bit(s.index);
  }

  const board: Board = {
    layout,
    seats,
    n,
    allMask: n >= 31 ? -1 : bit(n) - 1,
    poolMask,
    poolStart,
    poolOfSeat,
    nextMask,
    acrossMask,
    samePoolMask,
    kindMask,
  };
  boardCache.set(key, board);
  return board;
}

export function poolIndexOf(layout: readonly PoolSpec[], id: PoolId): number {
  return layout.findIndex((p) => p.id === id);
}

/** Pool layouts used by the generator and offered in the spring builder. */
export const LAYOUT_PRESETS: readonly PoolSpec[][] = [
  [
    { id: 'hot', size: 3 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'warm', size: 3 },
    { id: 'yuzu', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'warm', size: 3 },
  ],
  [
    { id: 'hot', size: 2 },
    { id: 'warm', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 3 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'warm', size: 4 },
    { id: 'yuzu', size: 3 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 4 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'warm', size: 3 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 2 },
    { id: 'warm', size: 2 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 3 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'warm', size: 2 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'warm', size: 3 },
    { id: 'yuzu', size: 3 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 4 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 2 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 3 },
    { id: 'warm', size: 3 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
  [
    { id: 'hot', size: 4 },
    { id: 'warm', size: 3 },
    { id: 'yuzu', size: 2 },
    { id: 'little', size: 2 },
  ],
];

export function seatCount(layout: readonly PoolSpec[]): number {
  return layout.reduce((sum, p) => sum + p.size, 0);
}

export function isPresetLayout(layout: readonly PoolSpec[]): boolean {
  const key = layoutKey(layout);
  return LAYOUT_PRESETS.some((preset) => layoutKey(preset) === key);
}
