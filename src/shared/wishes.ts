// Wishes are the constraints of a spring. Each one renders as a short plain
// sentence and reports a live status while the player seats guests.

import {
  guestById,
  isGuestId,
  MOODS,
  TOWELS,
  TOWEL_LABEL,
  type GuestId,
  type Mood,
  type Towel,
} from './cast';
import {
  bit,
  isPoolId,
  POOL_NAME,
  type Board,
  type PoolId,
  type SeatKind,
} from './layout';

export type WornAccessory = 'yuzu' | 'duck' | 'shades' | 'flower';
export const WORN_ACCESSORIES: readonly WornAccessory[] = [
  'yuzu',
  'duck',
  'shades',
  'flower',
];

export type GroupRef =
  | { kind: 'towel'; value: Towel }
  | { kind: 'acc'; value: WornAccessory }
  | { kind: 'mood'; value: Mood };

export type PairWishType = 'next' | 'notNext' | 'across' | 'samePool' | 'diffPool';

export type Wish =
  | { t: PairWishType; a: GuestId; b: GuestId }
  | { t: 'inPool'; a: GuestId; pool: PoolId }
  | { t: 'notInPool'; a: GuestId; pool: PoolId }
  | { t: 'seat'; a: GuestId; kind: SeatKind }
  | { t: 'alone'; a: GuestId }
  | { t: 'neighbor'; a: GuestId }
  | { t: 'groupNotInPool'; g: GroupRef; pool: PoolId }
  | { t: 'groupAlone'; g: GroupRef }
  | { t: 'groupShare'; g: GroupRef }
  | { t: 'groupNotNext'; g: GroupRef; h: GroupRef }
  | { t: 'count'; g: GroupRef; pool: PoolId; n: number };

export type WishType = Wish['t'];

export const WISH_TYPES: readonly WishType[] = [
  'next',
  'notNext',
  'across',
  'samePool',
  'diffPool',
  'inPool',
  'notInPool',
  'seat',
  'alone',
  'neighbor',
  'groupNotInPool',
  'groupAlone',
  'groupShare',
  'groupNotNext',
  'count',
];

export const PAIR_TYPES: readonly PairWishType[] = [
  'next',
  'notNext',
  'across',
  'samePool',
  'diffPool',
];

export function isPairType(t: WishType): t is PairWishType {
  return (
    t === 'next' ||
    t === 'notNext' ||
    t === 'across' ||
    t === 'samePool' ||
    t === 'diffPool'
  );
}

/** Seat assignment: guest id to seat index. Missing means waiting on the deck. */
export type Placement = Partial<Record<GuestId, number>>;

// ---------------------------------------------------------------------------
// Groups

export function inGroup(id: GuestId, g: GroupRef): boolean {
  const guest = guestById(id);
  if (g.kind === 'towel') return guest.towel === g.value;
  if (g.kind === 'acc') return guest.accessory === g.value;
  return guest.mood === g.value;
}

export function groupMembers(g: GroupRef, guests: readonly GuestId[]): GuestId[] {
  return guests.filter((id) => inGroup(id, g));
}

export function sameGroup(a: GroupRef, b: GroupRef): boolean {
  return a.kind === b.kind && a.value === b.value;
}

export function groupKey(g: GroupRef): string {
  return `${g.kind}:${g.value}`;
}

export function allGroups(): GroupRef[] {
  const out: GroupRef[] = [];
  for (const value of MOODS) out.push({ kind: 'mood', value });
  for (const value of WORN_ACCESSORIES) out.push({ kind: 'acc', value });
  for (const value of TOWELS) out.push({ kind: 'towel', value });
  return out;
}

const MOOD_PEOPLE: Record<Mood, string> = {
  sleepy: 'sleepy guests',
  splashy: 'splashers',
  chatty: 'chatty guests',
};
const MOOD_ONE: Record<Mood, string> = {
  sleepy: 'sleepy guest',
  splashy: 'splasher',
  chatty: 'chatty guest',
};
const ACC_PEOPLE: Record<WornAccessory, string> = {
  yuzu: 'guests with a yuzu',
  duck: 'guests with a rubber duck',
  shades: 'guests in sunglasses',
  flower: 'guests with a flower',
};
const ACC_EVERYONE: Record<WornAccessory, string> = {
  yuzu: 'Everyone with a yuzu',
  duck: 'Everyone with a rubber duck',
  shades: 'Everyone in sunglasses',
  flower: 'Everyone with a flower',
};
// "Guest with a yuzu", not "yuzu": the yuzu pool has floating yuzu fruit too.
const ACC_THING: Record<WornAccessory, [string, string]> = {
  yuzu: ['guest with a yuzu', 'guests with a yuzu'],
  duck: ['rubber duck', 'rubber ducks'],
  shades: ['pair of sunglasses', 'pairs of sunglasses'],
  flower: ['flower', 'flowers'],
};

/** "sleepy guests", "guests in sunglasses", "guests in striped blue towels" */
export function groupPeople(g: GroupRef): string {
  if (g.kind === 'mood') return MOOD_PEOPLE[g.value];
  if (g.kind === 'acc') return ACC_PEOPLE[g.value];
  return `guests in ${TOWEL_LABEL[g.value].phrase}s`;
}

/** Thing noun used for counting: "rubber ducks", "striped blue towels", "splashers". */
export function groupThing(g: GroupRef, n: number): string {
  const one = n === 1;
  if (g.kind === 'mood') return one ? MOOD_ONE[g.value] : MOOD_PEOPLE[g.value];
  if (g.kind === 'acc') return ACC_THING[g.value][one ? 0 : 1];
  const phrase = TOWEL_LABEL[g.value].phrase;
  return one ? phrase : `${phrase}s`;
}

/** Noun for "No ___ in the hot pool." */
export function groupNoun(g: GroupRef): string {
  if (g.kind === 'mood') return MOOD_PEOPLE[g.value];
  if (g.kind === 'acc') return g.value === 'shades' ? 'sunglasses' : ACC_THING[g.value][1];
  return `${TOWEL_LABEL[g.value].phrase}s`;
}

/** Short label used by chips in the builder. */
export function groupLabel(g: GroupRef): string {
  return groupNoun(g);
}

function capitalize(s: string): string {
  return s.length ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

const NUMBER_WORD = ['no', 'one', 'two', 'three', 'four', 'five'];

// ---------------------------------------------------------------------------
// Text

export type WishToken =
  | { k: 'text'; text: string }
  | { k: 'guest'; id: GuestId }
  | { k: 'pool'; id: PoolId }
  | { k: 'group'; g: GroupRef; text: string };

const T = (text: string): WishToken => ({ k: 'text', text });
const G = (id: GuestId): WishToken => ({ k: 'guest', id });
const P = (id: PoolId): WishToken => ({ k: 'pool', id });
const GR = (g: GroupRef, text: string): WishToken => ({ k: 'group', g, text });

export function wishTokens(w: Wish): WishToken[] {
  switch (w.t) {
    case 'next':
      return [G(w.a), T(' sits next to '), G(w.b), T('.')];
    case 'notNext':
      return [G(w.a), T(" won't sit next to "), G(w.b), T('.')];
    case 'across':
      return [G(w.a), T(' sits across from '), G(w.b), T('.')];
    case 'samePool':
      return [G(w.a), T(' shares a pool with '), G(w.b), T('.')];
    case 'diffPool':
      return [G(w.a), T(' and '), G(w.b), T(' want different pools.')];
    case 'inPool':
      return [G(w.a), T(' soaks in the '), P(w.pool), T('.')];
    case 'notInPool':
      return [G(w.a), T(' stays out of the '), P(w.pool), T('.')];
    case 'seat':
      return [G(w.a), T(w.kind === 'corner' ? ' takes a corner seat.' : ' takes a middle seat.')];
    case 'alone':
      return [T('No one shares a pool with '), G(w.a), T('.')];
    case 'neighbor':
      return [T('Someone sits right next to '), G(w.a), T('.')];
    case 'groupNotInPool':
      return [T('No '), GR(w.g, groupNoun(w.g)), T(' in the '), P(w.pool), T('.')];
    case 'groupAlone':
      return [GR(w.g, capitalize(groupPeople(w.g))), T(' sit alone in their pool.')];
    case 'groupShare':
      if (w.g.kind === 'mood') {
        return [T('All '), GR(w.g, groupPeople(w.g)), T(' share a pool.')];
      }
      if (w.g.kind === 'acc') {
        return [GR(w.g, ACC_EVERYONE[w.g.value]), T(' shares a pool.')];
      }
      return [
        GR(w.g, `Everyone in a ${TOWEL_LABEL[w.g.value].phrase}`),
        T(' shares a pool.'),
      ];
    case 'groupNotNext':
      if (sameGroup(w.g, w.h)) {
        return [GR(w.g, capitalize(groupPeople(w.g))), T(" won't sit next to each other.")];
      }
      return [
        GR(w.g, capitalize(groupPeople(w.g))),
        T(" won't sit next to "),
        GR(w.h, groupPeople(w.h)),
        T('.'),
      ];
    case 'count':
      return [
        T('The '),
        P(w.pool),
        T(` has exactly ${NUMBER_WORD[w.n] ?? String(w.n)} `),
        GR(w.g, groupThing(w.g, w.n)),
        T('.'),
      ];
  }
}

export function tokenText(token: WishToken): string {
  if (token.k === 'text') return token.text;
  if (token.k === 'guest') return guestById(token.id).name;
  if (token.k === 'pool') return POOL_NAME[token.id];
  return token.text;
}

export function wishText(w: Wish): string {
  return wishTokens(w).map(tokenText).join('');
}

// ---------------------------------------------------------------------------
// Involvement

/** Guests a wish talks about (used to highlight them). */
export function wishGuests(w: Wish, guests: readonly GuestId[]): GuestId[] {
  switch (w.t) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool':
      return [w.a, w.b];
    case 'inPool':
    case 'notInPool':
    case 'seat':
    case 'alone':
    case 'neighbor':
      return [w.a];
    case 'groupNotInPool':
    case 'groupAlone':
    case 'groupShare':
    case 'count':
      return groupMembers(w.g, guests);
    case 'groupNotNext': {
      const set = new Set([...groupMembers(w.g, guests), ...groupMembers(w.h, guests)]);
      return guests.filter((id) => set.has(id));
    }
  }
}

/** Pools a wish names (used to highlight them). */
export function wishPools(w: Wish): PoolId[] {
  if (w.t === 'inPool' || w.t === 'notInPool' || w.t === 'groupNotInPool' || w.t === 'count') {
    return [w.pool];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Live status

export type WishStatus = 'neutral' | 'ok' | 'broken';

export type StatusContext = {
  board: Board;
  guests: readonly GuestId[];
  placement: Placement;
};

function poolIdxOfSeat(board: Board, seat: number): number {
  return board.poolOfSeat[seat] ?? -1;
}

function poolIdxById(board: Board, id: PoolId): number {
  return board.layout.findIndex((p) => p.id === id);
}

function pairHolds(board: Board, t: PairWishType, sa: number, sb: number): boolean {
  switch (t) {
    case 'next':
      return ((board.nextMask[sa] ?? 0) & bit(sb)) !== 0;
    case 'notNext':
      return ((board.nextMask[sa] ?? 0) & bit(sb)) === 0;
    case 'across':
      return ((board.acrossMask[sa] ?? 0) & bit(sb)) !== 0;
    case 'samePool':
      return poolIdxOfSeat(board, sa) === poolIdxOfSeat(board, sb);
    case 'diffPool':
      return poolIdxOfSeat(board, sa) !== poolIdxOfSeat(board, sb);
  }
}

export function wishStatus(w: Wish, ctx: StatusContext): WishStatus {
  const { board, guests, placement } = ctx;
  const seatOf = (id: GuestId): number | undefined => placement[id];
  const placedGuests = guests.filter((id) => seatOf(id) !== undefined);
  const allPlaced = placedGuests.length === guests.length;
  let occupied = 0;
  for (const id of placedGuests) {
    const s = seatOf(id);
    if (s !== undefined) occupied |= bit(s);
  }

  switch (w.t) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool': {
      const sa = seatOf(w.a);
      const sb = seatOf(w.b);
      if (sa === undefined || sb === undefined) return 'neutral';
      return pairHolds(board, w.t, sa, sb) ? 'ok' : 'broken';
    }
    case 'inPool':
    case 'notInPool': {
      const sa = seatOf(w.a);
      if (sa === undefined) return 'neutral';
      const inside = poolIdxOfSeat(board, sa) === poolIdxById(board, w.pool);
      return inside === (w.t === 'inPool') ? 'ok' : 'broken';
    }
    case 'seat': {
      const sa = seatOf(w.a);
      if (sa === undefined) return 'neutral';
      return board.seats[sa]?.kind === w.kind ? 'ok' : 'broken';
    }
    case 'alone': {
      const sa = seatOf(w.a);
      if (sa === undefined) return 'neutral';
      const others = (board.samePoolMask[sa] ?? 0) & occupied;
      return others ? 'broken' : 'ok';
    }
    case 'neighbor': {
      const sa = seatOf(w.a);
      if (sa === undefined) return 'neutral';
      if ((board.nextMask[sa] ?? 0) & occupied) return 'ok';
      return allPlaced ? 'broken' : 'neutral';
    }
    case 'groupNotInPool': {
      const members = groupMembers(w.g, guests);
      const target = poolIdxById(board, w.pool);
      let all = true;
      for (const id of members) {
        const s = seatOf(id);
        if (s === undefined) {
          all = false;
          continue;
        }
        if (poolIdxOfSeat(board, s) === target) return 'broken';
      }
      return all ? 'ok' : 'neutral';
    }
    case 'groupAlone': {
      const members = groupMembers(w.g, guests);
      let all = true;
      for (const id of members) {
        const s = seatOf(id);
        if (s === undefined) {
          all = false;
          continue;
        }
        if ((board.samePoolMask[s] ?? 0) & occupied) return 'broken';
      }
      return all ? 'ok' : 'neutral';
    }
    case 'groupShare': {
      const members = groupMembers(w.g, guests);
      let pool = -1;
      let all = true;
      for (const id of members) {
        const s = seatOf(id);
        if (s === undefined) {
          all = false;
          continue;
        }
        const p = poolIdxOfSeat(board, s);
        if (pool === -1) pool = p;
        else if (pool !== p) return 'broken';
      }
      return all ? 'ok' : 'neutral';
    }
    case 'groupNotNext': {
      const gm = groupMembers(w.g, guests);
      const hm = groupMembers(w.h, guests);
      let all = true;
      for (const x of gm) {
        const sx = seatOf(x);
        if (sx === undefined) {
          all = false;
          continue;
        }
        for (const y of hm) {
          if (y === x) continue;
          const sy = seatOf(y);
          if (sy === undefined) continue;
          if ((board.nextMask[sx] ?? 0) & bit(sy)) return 'broken';
        }
      }
      for (const y of hm) if (seatOf(y) === undefined) all = false;
      return all ? 'ok' : 'neutral';
    }
    case 'count': {
      const members = groupMembers(w.g, guests);
      const target = poolIdxById(board, w.pool);
      let c = 0;
      let all = true;
      for (const id of members) {
        const s = seatOf(id);
        if (s === undefined) {
          all = false;
          continue;
        }
        if (poolIdxOfSeat(board, s) === target) c++;
      }
      if (c > w.n) return 'broken';
      if (!all) return 'neutral';
      return c === w.n ? 'ok' : 'broken';
    }
  }
}

// ---------------------------------------------------------------------------
// Validation of untrusted wish data (community springs, stored JSON)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseGroup(value: unknown): GroupRef | undefined {
  if (!isRecord(value)) return undefined;
  const kind = value['kind'];
  const v = value['value'];
  if (kind === 'mood') {
    if (v === 'sleepy' || v === 'splashy' || v === 'chatty') return { kind, value: v };
    return undefined;
  }
  if (kind === 'acc') {
    if (v === 'yuzu' || v === 'duck' || v === 'shades' || v === 'flower') return { kind, value: v };
    return undefined;
  }
  if (kind === 'towel') {
    if (v === 'blue' || v === 'coral' || v === 'yellow' || v === 'green') return { kind, value: v };
    return undefined;
  }
  return undefined;
}

export function parseWish(value: unknown): Wish | undefined {
  if (!isRecord(value)) return undefined;
  const t = value['t'];
  const a = value['a'];
  const b = value['b'];
  const pool = value['pool'];
  switch (t) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool':
      if (isGuestId(a) && isGuestId(b) && a !== b) return { t, a, b };
      return undefined;
    case 'inPool':
    case 'notInPool':
      if (isGuestId(a) && isPoolId(pool)) return { t, a, pool };
      return undefined;
    case 'seat': {
      const kind = value['kind'];
      if (isGuestId(a) && (kind === 'corner' || kind === 'middle')) return { t, a, kind };
      return undefined;
    }
    case 'alone':
    case 'neighbor':
      if (isGuestId(a)) return { t, a };
      return undefined;
    case 'groupNotInPool': {
      const g = parseGroup(value['g']);
      if (g && isPoolId(pool)) return { t, g, pool };
      return undefined;
    }
    case 'groupAlone':
    case 'groupShare': {
      const g = parseGroup(value['g']);
      if (g) return { t, g };
      return undefined;
    }
    case 'groupNotNext': {
      const g = parseGroup(value['g']);
      const h = parseGroup(value['h']);
      if (g && h) return { t, g, h };
      return undefined;
    }
    case 'count': {
      const g = parseGroup(value['g']);
      const n = value['n'];
      if (g && isPoolId(pool) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 4) {
        return { t, g, pool, n };
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

export function wishKey(w: Wish): string {
  switch (w.t) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool': {
      const [x, y] = w.a < w.b ? [w.a, w.b] : [w.b, w.a];
      return `${w.t}:${x}:${y}`;
    }
    case 'inPool':
    case 'notInPool':
      return `${w.t}:${w.a}:${w.pool}`;
    case 'seat':
      return `${w.t}:${w.a}:${w.kind}`;
    case 'alone':
    case 'neighbor':
      return `${w.t}:${w.a}`;
    case 'groupNotInPool':
      return `${w.t}:${groupKey(w.g)}:${w.pool}`;
    case 'groupAlone':
    case 'groupShare':
      return `${w.t}:${groupKey(w.g)}`;
    case 'groupNotNext': {
      const [x, y] = [groupKey(w.g), groupKey(w.h)].sort();
      return `${w.t}:${x}:${y}`;
    }
    case 'count':
      return `${w.t}:${groupKey(w.g)}:${w.pool}:${w.n}`;
  }
}

/** Every wish mentions the given guests and pools only. */
export function wishFitsPuzzle(
  w: Wish,
  guests: readonly GuestId[],
  pools: readonly PoolId[]
): boolean {
  const hasGuest = (id: GuestId): boolean => guests.includes(id);
  const hasPool = (id: PoolId): boolean => pools.includes(id);
  switch (w.t) {
    case 'next':
    case 'notNext':
    case 'across':
    case 'samePool':
    case 'diffPool':
      return hasGuest(w.a) && hasGuest(w.b);
    case 'inPool':
    case 'notInPool':
      return hasGuest(w.a) && hasPool(w.pool);
    case 'seat':
    case 'alone':
    case 'neighbor':
      return hasGuest(w.a);
    case 'groupNotInPool':
    case 'count':
      return hasPool(w.pool) && groupMembers(w.g, guests).length > 0;
    case 'groupAlone':
      return groupMembers(w.g, guests).length > 0;
    case 'groupShare':
      return groupMembers(w.g, guests).length > 1;
    case 'groupNotNext':
      return groupMembers(w.g, guests).length > 0 && groupMembers(w.h, guests).length > 0;
  }
}
