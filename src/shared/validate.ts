// Validation for anything that crosses a trust boundary: request bodies,
// stored JSON and community springs.

import { isGuestId, type GuestId } from './cast';
import { isPoolId, isPoolSize, isPresetLayout, seatCount, type PoolSpec } from './layout';
import type { Puzzle } from './solver';
import { parseWish, wishFitsPuzzle, wishKey, type Placement, type Wish } from './wishes';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseJson(text: string | undefined | null): unknown {
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return undefined;
  }
}

export function parseLayout(value: unknown): PoolSpec[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) return undefined;
  const out: PoolSpec[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    const id = item['id'];
    const size = item['size'];
    if (!isPoolId(id) || !isPoolSize(size) || seen.has(id)) return undefined;
    seen.add(id);
    out.push({ id, size });
  }
  return out;
}

export function parseGuests(value: unknown): GuestId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: GuestId[] = [];
  for (const item of value) {
    if (!isGuestId(item) || out.includes(item)) return undefined;
    out.push(item);
  }
  return out;
}

export type PuzzleRules = {
  minGuests: number;
  maxGuests: number;
  maxWishes: number;
  requirePreset: boolean;
};

export const STORED_RULES: PuzzleRules = {
  minGuests: 3,
  maxGuests: 9,
  maxWishes: 12,
  requirePreset: false,
};

export const COMMUNITY_RULES: PuzzleRules = {
  minGuests: 5,
  maxGuests: 9,
  maxWishes: 9,
  requirePreset: true,
};

export function parsePuzzle(value: unknown, rules: PuzzleRules = STORED_RULES): Puzzle | undefined {
  if (!isRecord(value)) return undefined;
  const layout = parseLayout(value['layout']);
  const guests = parseGuests(value['guests']);
  const rawWishes = value['wishes'];
  if (!layout || !guests || !Array.isArray(rawWishes)) return undefined;
  if (rules.requirePreset && !isPresetLayout(layout)) return undefined;
  if (guests.length < rules.minGuests || guests.length > rules.maxGuests) return undefined;
  if (guests.length > seatCount(layout)) return undefined;
  if (rawWishes.length < 1 || rawWishes.length > rules.maxWishes) return undefined;
  const pools = layout.map((p) => p.id);
  const wishes: Wish[] = [];
  const keys = new Set<string>();
  for (const raw of rawWishes) {
    const w = parseWish(raw);
    if (!w || !wishFitsPuzzle(w, guests, pools)) return undefined;
    const key = wishKey(w);
    if (keys.has(key)) return undefined;
    keys.add(key);
    wishes.push(w);
  }
  return { layout, guests, wishes };
}

/** A seat per guest, all different, all on the board. */
export function parseSolution(value: unknown, guests: number, seats: number): number[] | undefined {
  if (!Array.isArray(value) || value.length !== guests) return undefined;
  const out: number[] = [];
  for (const s of value) {
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s >= seats || out.includes(s)) {
      return undefined;
    }
    out.push(s);
  }
  return out;
}

/** A partial board from the client. Unknown guests or clashing seats are rejected. */
export function parsePlacement(value: unknown, puzzle: Puzzle): Placement | undefined {
  if (!isRecord(value)) return undefined;
  const seats = seatCount(puzzle.layout);
  const out: Placement = {};
  const used = new Set<number>();
  for (const [key, s] of Object.entries(value)) {
    if (!isGuestId(key) || !puzzle.guests.includes(key)) return undefined;
    if (s === null || s === undefined) continue;
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s >= seats || used.has(s)) {
      return undefined;
    }
    used.add(s);
    out[key] = s;
  }
  return out;
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
