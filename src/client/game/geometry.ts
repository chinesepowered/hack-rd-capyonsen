// Board sizing: pick the biggest seat size that fits pools and the deck in
// the space available, without going under 44 px tap targets.

import { GEOMETRY, type PoolSpec } from '../../shared/layout';

export type SeatBox = { index: number; left: number; top: number };

export type PoolBox = {
  poolIdx: number;
  spec: PoolSpec;
  width: number;
  height: number;
  rim: number;
  seats: SeatBox[];
  floatSpots: [number, number][];
};

export type BoardGeometry = {
  seat: number;
  /** Guests waiting on the deck can be a little smaller than seats. */
  deckSeat: number;
  rows: PoolBox[][];
  poolsHeight: number;
  deckHeight: number;
  deckPerRow: number;
  total: number;
};

export const LABEL_H = 20;
export const ROW_GAP = 10;
export const POOL_GAP = 10;
const NAME_H = 15;

export function poolBox(spec: PoolSpec, poolIdx: number, seatStart: number, s: number): PoolBox {
  const geo = GEOMETRY[spec.size];
  const cols = spec.size === 4 ? 2 : spec.size;
  const rows = spec.size === 4 ? 2 : 1;
  const gap = Math.round(s * 0.14);
  const rim = Math.round(s * 0.3);
  const width = cols * s + (cols - 1) * gap + rim * 2;
  const height = rows * s + (rows - 1) * gap + rim * 2;
  const seats = geo.rc.map(([r, c], local) => ({
    index: seatStart + local,
    left: rim + c * (s + gap),
    top: rim + r * (s + gap),
  }));
  const floatSpots: [number, number][] =
    rows === 2
      ? [[width / 2, height / 2]]
      : [
          [rim + s + gap / 2, rim * 0.95],
          [width - rim * 1.4, height - rim * 0.95],
        ];
  return { poolIdx, spec, width, height, rim, seats, floatSpots };
}

/** Every way to split the pools, in order, into rows. */
function arrangements<T>(items: readonly T[]): T[][][] {
  if (items.length <= 1) return [[items.slice()]];
  const out: T[][][] = [];
  for (let mask = 0; mask < 1 << (items.length - 1); mask++) {
    const rows: T[][] = [];
    let row: T[] = [];
    items.forEach((item, i) => {
      if (i > 0 && mask & (1 << (i - 1))) {
        rows.push(row);
        row = [];
      }
      row.push(item);
    });
    rows.push(row);
    out.push(rows);
  }
  return out;
}

function rowWidth(row: readonly PoolBox[]): number {
  return row.reduce((sum, p) => sum + p.width, 0) + (row.length - 1) * POOL_GAP;
}

function rowsHeight(rows: readonly PoolBox[][]): number {
  return rows.reduce((sum, row) => sum + LABEL_H + Math.max(...row.map((p) => p.height)), 0) + (rows.length - 1) * ROW_GAP;
}

function deckFor(
  guests: number,
  width: number,
  s: number,
  minSeat: number,
  labels: boolean
): { size: number; perRow: number; height: number } {
  // Deck padding (8px) and border (2px) on both sides, 6px gaps between guests.
  const inner = width - 20;
  const fitOneRow = Math.floor((inner + 6) / Math.max(1, guests)) - 6;
  const size = Math.max(Math.min(minSeat, s), Math.min(s, fitOneRow));
  const perRow = Math.max(1, Math.floor((inner + 6) / (size + 6)));
  const rows = Math.ceil(guests / perRow);
  return { size, perRow, height: rows * (size + (labels ? NAME_H + 4 : 4)) + (labels ? 26 : 10) };
}

export function measure(
  layout: readonly PoolSpec[],
  guests: number,
  width: number,
  height: number,
  options: { minSeat?: number; maxSeat?: number; deck?: boolean; labels?: boolean } = {}
): BoardGeometry {
  const minSeat = options.minSeat ?? 44;
  const maxSeat = options.maxSeat ?? 110;
  const withDeck = options.deck ?? true;
  const labels = options.labels ?? true;
  let fallback: BoardGeometry | undefined;
  for (let s = maxSeat; s >= minSeat; s -= 2) {
    let start = 0;
    const pools = layout.map((spec, i) => {
      const box = poolBox(spec, i, start, s);
      start += spec.size;
      return box;
    });
    const deck = deckFor(guests, width, s, minSeat, labels);
    const deckHeight = withDeck ? deck.height : 0;
    let best: { rows: PoolBox[][]; poolsHeight: number } | undefined;
    for (const rows of arrangements(pools)) {
      if (rows.some((row) => rowWidth(row) > width)) continue;
      const poolsHeight = rowsHeight(rows);
      if (!best || poolsHeight < best.poolsHeight) best = { rows, poolsHeight };
    }
    if (!best) continue;
    const total = best.poolsHeight + (withDeck ? ROW_GAP + deckHeight : 0);
    const geometry: BoardGeometry = {
      seat: s,
      deckSeat: deck.size,
      rows: best.rows,
      poolsHeight: best.poolsHeight,
      deckHeight,
      deckPerRow: deck.perRow,
      total,
    };
    if (total <= height) return geometry;
    fallback = geometry;
  }
  if (fallback) return fallback;
  // Narrower than one pool at the minimum size: stack everything.
  let start = 0;
  const pools = layout.map((spec, i) => {
    const box = poolBox(spec, i, start, minSeat);
    start += spec.size;
    return box;
  });
  const rows = pools.map((p) => [p]);
  const poolsHeight = rowsHeight(rows);
  const deck = deckFor(guests, width, minSeat, minSeat, labels);
  const deckHeight = withDeck ? deck.height : 0;
  return {
    seat: minSeat,
    deckSeat: deck.size,
    rows,
    poolsHeight,
    deckHeight,
    deckPerRow: deck.perRow,
    total: poolsHeight + ROW_GAP + deckHeight,
  };
}
