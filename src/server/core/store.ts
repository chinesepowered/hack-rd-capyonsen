// Typed reads and writes on top of Redis. Everything read back is validated.

import { redis } from '@devvit/web/server';
import type { PostKind } from '../../shared/api';
import { isHintKind, type HintKind } from '../../shared/hints';
import { EMPTY_STREAK, type StreakState } from '../../shared/scoring';
import type { Puzzle } from '../../shared/solver';
import { isRecord, parseJson, parsePuzzle, parseSolution } from '../../shared/validate';
import { seatCount } from '../../shared/layout';
import { keys, USER_TTL_SECONDS } from './keys';

export type StoredPost = {
  postId: string;
  kind: PostKind;
  number: number;
  dateKey: string;
  puzzle: Puzzle;
  solution: number[];
  ratingScore: number;
  springId: string | null;
  springTitle: string | null;
  builtBy: string | null;
  stickyId: string | null;
  createdAt: number;
};

function int(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function str(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export async function savePost(post: StoredPost): Promise<void> {
  await redis.hSet(keys.post(post.postId), {
    kind: post.kind,
    number: String(post.number),
    dateKey: post.dateKey,
    puzzle: JSON.stringify(post.puzzle),
    solution: JSON.stringify(post.solution),
    ratingScore: String(post.ratingScore),
    springId: post.springId ?? '',
    springTitle: post.springTitle ?? '',
    builtBy: post.builtBy ?? '',
    stickyId: post.stickyId ?? '',
    createdAt: String(post.createdAt),
  });
  await redis.zAdd(keys.posts(), { member: post.postId, score: post.createdAt });
}

export async function loadPost(postId: string): Promise<StoredPost | undefined> {
  const h = await redis.hGetAll(keys.post(postId));
  if (!h || !h['puzzle']) return undefined;
  const puzzle = parsePuzzle(parseJson(h['puzzle']));
  if (!puzzle) return undefined;
  const solution = parseSolution(parseJson(h['solution']), puzzle.guests.length, seatCount(puzzle.layout));
  if (!solution) return undefined;
  const kind: PostKind = h['kind'] === 'community' ? 'community' : 'daily';
  return {
    postId,
    kind,
    number: int(h['number'], 0),
    dateKey: h['dateKey'] ?? '',
    puzzle,
    solution,
    ratingScore: int(h['ratingScore'], 0),
    springId: str(h['springId']),
    springTitle: str(h['springTitle']),
    builtBy: str(h['builtBy']),
    stickyId: str(h['stickyId']),
    createdAt: int(h['createdAt'], 0),
  };
}

export async function setStickyId(postId: string, stickyId: string): Promise<void> {
  await redis.hSet(keys.post(postId), { stickyId });
}

// ---------------------------------------------------------------------------
// Play records: one per player per post.

export type PlayRecord = {
  startedAt: number | null;
  hints: HintKind[];
  solvedAt: number | null;
  timeMs: number | null;
  moves: number | null;
  streakCounted: boolean;
  streakAfter: number;
  bestAfter: number;
  flair: string | null;
  commented: boolean;
};

export const EMPTY_PLAY: PlayRecord = {
  startedAt: null,
  hints: [],
  solvedAt: null,
  timeMs: null,
  moves: null,
  streakCounted: false,
  streakAfter: 0,
  bestAfter: 0,
  flair: null,
  commented: false,
};

function numOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parsePlay(text: string | undefined): PlayRecord {
  const raw = parseJson(text);
  if (!isRecord(raw)) return { ...EMPTY_PLAY };
  const hintsRaw = raw['hints'];
  const hints: HintKind[] = Array.isArray(hintsRaw)
    ? hintsRaw.filter(isHintKind).filter((h, i, all) => all.indexOf(h) === i)
    : [];
  const flair = raw['flair'];
  return {
    startedAt: numOrNull(raw['startedAt']),
    hints,
    solvedAt: numOrNull(raw['solvedAt']),
    timeMs: numOrNull(raw['timeMs']),
    moves: numOrNull(raw['moves']),
    streakCounted: raw['streakCounted'] === true,
    streakAfter: numOrNull(raw['streakAfter']) ?? 0,
    bestAfter: numOrNull(raw['bestAfter']) ?? 0,
    flair: typeof flair === 'string' ? flair : null,
    commented: raw['commented'] === true,
  };
}

export async function loadPlay(postId: string, userId: string): Promise<PlayRecord> {
  return parsePlay(await redis.hGet(keys.plays(postId), userId));
}

export async function savePlay(postId: string, userId: string, play: PlayRecord): Promise<void> {
  const key = keys.plays(postId);
  await redis.hSet(key, { [userId]: JSON.stringify(play) });
  await redis.expire(key, USER_TTL_SECONDS);
}

// ---------------------------------------------------------------------------
// Player profile (streak and preferences).

export type UserRecord = StreakState & {
  username: string | null;
  tutorialDone: boolean;
  subscribed: boolean;
  flair: string | null;
};

export async function loadUser(userId: string): Promise<UserRecord> {
  const h = await redis.hGetAll(keys.user(userId));
  return {
    streak: int(h['streak'], EMPTY_STREAK.streak),
    best: int(h['best'], EMPTY_STREAK.best),
    lastDay: int(h['lastDay'], EMPTY_STREAK.lastDay),
    total: int(h['total'], EMPTY_STREAK.total),
    username: str(h['username']),
    tutorialDone: h['tutorialDone'] === '1',
    subscribed: h['subscribed'] === '1',
    flair: str(h['flair']),
  };
}

export async function saveUser(userId: string, fields: Partial<UserRecord>): Promise<void> {
  const out: Record<string, string> = {};
  if (fields.streak !== undefined) out['streak'] = String(fields.streak);
  if (fields.best !== undefined) out['best'] = String(fields.best);
  if (fields.lastDay !== undefined) out['lastDay'] = String(fields.lastDay);
  if (fields.total !== undefined) out['total'] = String(fields.total);
  if (fields.username !== undefined) out['username'] = fields.username ?? '';
  if (fields.tutorialDone !== undefined) out['tutorialDone'] = fields.tutorialDone ? '1' : '';
  if (fields.subscribed !== undefined) out['subscribed'] = fields.subscribed ? '1' : '';
  if (fields.flair !== undefined) out['flair'] = fields.flair ?? '';
  if (Object.keys(out).length === 0) return;
  const key = keys.user(userId);
  await redis.hSet(key, out);
  await redis.expire(key, USER_TTL_SECONDS);
}
