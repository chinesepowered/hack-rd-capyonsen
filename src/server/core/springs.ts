// Community springs: built by players from fixed lists, so nothing needs moderating.

import { redis } from '@devvit/web/server';
import type { SpringSort, SpringSummary } from '../../shared/api';
import { seatCount } from '../../shared/layout';
import { difficultyFor } from '../../shared/scoring';
import type { Puzzle } from '../../shared/solver';
import { isTitle, titleText, type SpringTitle } from '../../shared/titles';
import { parseJson, parsePuzzle, parseSolution } from '../../shared/validate';
import { keys } from './keys';

export type SpringRecord = {
  id: string;
  puzzle: Puzzle;
  solution: number[];
  ratingScore: number;
  title: SpringTitle;
  author: string;
  authorId: string;
  createdAt: number;
  puffs: number;
  plays: number;
  featuredOn: string | null;
};

function int(value: string | undefined): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : 0;
}

export async function loadSpring(id: string): Promise<SpringRecord | undefined> {
  if (!/^s\d+$/.test(id)) return undefined;
  const h = await redis.hGetAll(keys.spring(id));
  if (!h || !h['puzzle']) return undefined;
  const puzzle = parsePuzzle(parseJson(h['puzzle']));
  if (!puzzle) return undefined;
  const solution = parseSolution(parseJson(h['solution']), puzzle.guests.length, seatCount(puzzle.layout));
  const title = parseJson(h['title']);
  if (!solution || !isTitle(title)) return undefined;
  return {
    id,
    puzzle,
    solution,
    ratingScore: int(h['ratingScore']),
    title: { adj: title.adj, noun: title.noun },
    author: h['author'] ?? 'someone',
    authorId: h['authorId'] ?? '',
    createdAt: int(h['createdAt']),
    puffs: int(h['puffs']),
    plays: int(h['plays']),
    featuredOn: h['featuredOn'] ? h['featuredOn'] : null,
  };
}

export async function createSpring(input: Omit<SpringRecord, 'id' | 'puffs' | 'plays' | 'featuredOn'>): Promise<SpringRecord> {
  const n = await redis.incrBy(keys.springCounter(), 1);
  const id = `s${n}`;
  await redis.hSet(keys.spring(id), {
    puzzle: JSON.stringify(input.puzzle),
    solution: JSON.stringify(input.solution),
    ratingScore: String(input.ratingScore),
    title: JSON.stringify(input.title),
    author: input.author,
    authorId: input.authorId,
    createdAt: String(input.createdAt),
    puffs: '0',
    plays: '0',
    featuredOn: '',
  });
  await redis.zAdd(keys.springsTop(), { member: id, score: 0 });
  await redis.zAdd(keys.springsNew(), { member: id, score: input.createdAt });
  return { ...input, id, puffs: 0, plays: 0, featuredOn: null };
}

export function summarize(
  s: SpringRecord,
  mine: { puffed: boolean; solved: boolean }
): SpringSummary {
  return {
    id: s.id,
    title: titleText(s.title),
    author: s.author,
    createdAt: s.createdAt,
    difficulty: difficultyFor({ score: s.ratingScore }),
    guests: s.puzzle.guests.length,
    wishes: s.puzzle.wishes.length,
    puffs: s.puffs,
    plays: s.plays,
    puffedByMe: mine.puffed,
    solvedByMe: mine.solved,
    featuredOn: s.featuredOn,
  };
}

export async function myMarks(userId: string | undefined): Promise<{ puffed: Set<string>; solved: Set<string> }> {
  if (!userId) return { puffed: new Set(), solved: new Set() };
  const [puffed, solved] = await Promise.all([
    redis.hGetAll(keys.userPuffs(userId)),
    redis.hGetAll(keys.userSprings(userId)),
  ]);
  return { puffed: new Set(Object.keys(puffed ?? {})), solved: new Set(Object.keys(solved ?? {})) };
}

export async function listSprings(sort: SpringSort, userId: string | undefined, limit = 30): Promise<SpringSummary[]> {
  const key = sort === 'top' ? keys.springsTop() : keys.springsNew();
  const rows = await redis.zRange(key, 0, limit - 1, { by: 'rank', reverse: true });
  const marks = await myMarks(userId);
  const springs = await Promise.all(rows.map((r) => loadSpring(r.member)));
  const out: SpringSummary[] = [];
  for (const s of springs) {
    if (!s) continue;
    out.push(summarize(s, { puffed: marks.puffed.has(s.id), solved: marks.solved.has(s.id) }));
  }
  return out;
}

export async function puffSpring(s: SpringRecord, userId: string): Promise<{ puffs: number; added: boolean }> {
  const added = await redis.hSetNX(keys.springPuffs(s.id), userId, '1');
  if (!added) return { puffs: s.puffs, added: false };
  const puffs = await redis.hIncrBy(keys.spring(s.id), 'puffs', 1);
  await redis.zIncrBy(keys.springsTop(), s.id, 1);
  await redis.hSet(keys.userPuffs(userId), { [s.id]: '1' });
  return { puffs, added: true };
}

export async function recordSpringSolve(s: SpringRecord, userId: string, timeMs: number): Promise<number> {
  const firstTime = await redis.hSetNX(keys.userSprings(userId), s.id, String(timeMs));
  if (!firstTime) return s.plays;
  return redis.hIncrBy(keys.spring(s.id), 'plays', 1);
}

/** The best-liked spring that has not had its Sunday yet. */
export async function pickSpringToFeature(): Promise<SpringRecord | undefined> {
  const rows = await redis.zRange(keys.springsTop(), 0, 99, { by: 'rank', reverse: true });
  for (const row of rows) {
    const s = await loadSpring(row.member);
    if (s && !s.featuredOn) return s;
  }
  return undefined;
}

export async function markFeatured(id: string, dateKey: string): Promise<void> {
  await redis.hSet(keys.spring(id), { featuredOn: dateKey });
}
