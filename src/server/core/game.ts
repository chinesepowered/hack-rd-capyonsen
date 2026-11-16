// Gameplay endpoints: everything a player does with a post's spring.

import { context, reddit, redis } from '@devvit/web/server';
import type {
  ClockInfo,
  CommentResponse,
  HintResponse,
  InitResponse,
  MeInfo,
  PostInfo,
  ProgressInfo,
  ResultInfo,
  SolveResponse,
  StartResponse,
} from '../../shared/api';
import { dateKeyFromMs, dayIndexFromKey, nextResetAt, shiftDateKey, weekdayName } from '../../shared/dates';
import { computeHint, isHintKind, type HintKind } from '../../shared/hints';
import {
  applyDailySolve,
  difficultyFor,
  MAX_HINTS,
  rankKey,
  scoreFor,
  shareLine,
  topPercent,
  visibleStreak,
} from '../../shared/scoring';
import { compile, isValidFull, placementToSeats } from '../../shared/solver';
import { clampInt, isRecord, parsePlacement } from '../../shared/validate';
import { updateStreakFlair } from './flair';
import { keys } from './keys';
import { ensureStickyComment, isT1, isT3 } from './posts';
import {
  EMPTY_PLAY,
  loadPlay,
  loadPost,
  loadUser,
  savePlay,
  saveUser,
  type PlayRecord,
  type StoredPost,
  type UserRecord,
} from './store';

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 500;

export class HttpError extends Error {
  readonly status: ErrorStatus;
  constructor(status: ErrorStatus, message: string) {
    super(message);
    this.status = status;
  }
}

const MAX_SOLVE_MS = 6 * 60 * 60 * 1000;

export type Player = { userId: string; username: string };

export async function currentPlayer(): Promise<Player | null> {
  const userId = context.userId;
  if (!userId) return null;
  const username = context.username ?? (await reddit.getCurrentUsername()) ?? 'a capybara fan';
  return { userId, username };
}

export async function requirePlayer(action: string): Promise<Player> {
  const player = await currentPlayer();
  if (!player) throw new HttpError(401, `Log in to ${action}.`);
  return player;
}

export async function currentPost(): Promise<StoredPost> {
  const postId = context.postId;
  if (!postId) throw new HttpError(400, 'This only works inside an onsen post.');
  const post = await loadPost(postId);
  if (!post) throw new HttpError(404, 'This post has no spring yet.');
  return post;
}

export function postLabel(post: StoredPost): string {
  if (post.kind === 'community' && post.springTitle) return post.springTitle;
  return `Capybara Onsen #${post.number}`;
}

function postInfo(post: StoredPost): PostInfo {
  return {
    postId: post.postId,
    kind: post.kind,
    number: post.number,
    dateKey: post.dateKey,
    weekday: weekdayName(post.dateKey),
    label: postLabel(post),
    springTitle: post.springTitle,
    builtBy: post.builtBy,
    difficulty: difficultyFor({ score: post.ratingScore }),
  };
}

function clock(now: number): ClockInfo {
  return { serverNow: now, nextResetAt: nextResetAt(now), todayKey: dateKeyFromMs(now) };
}

/** Only the day's own daily post counts (with grace until the next one is up). */
export async function countsForStreak(post: StoredPost, now: number): Promise<boolean> {
  if (post.kind !== 'daily') return false;
  const today = dateKeyFromMs(now);
  if (post.dateKey === today) return true;
  if (post.dateKey !== shiftDateKey(today, -1)) return false;
  const todays = await redis.get(keys.daily(today));
  return !todays;
}

function meInfo(player: Player | null, user: UserRecord | null, today: number): MeInfo {
  if (!player || !user) {
    return {
      loggedIn: false,
      username: null,
      streak: 0,
      best: 0,
      totalSolved: 0,
      tutorialDone: false,
      subscribed: false,
    };
  }
  return {
    loggedIn: true,
    username: player.username,
    streak: visibleStreak(user, today),
    best: user.best,
    totalSolved: user.total,
    tutorialDone: user.tutorialDone,
    subscribed: user.subscribed,
  };
}

async function resultFor(
  post: StoredPost,
  play: PlayRecord,
  userId: string,
  user: UserRecord,
  today: number
): Promise<ResultInfo | null> {
  if (play.solvedAt === null || play.timeMs === null) return null;
  const lb = keys.leaderboard(post.postId);
  const [rankIndex, solvers] = await Promise.all([redis.zRank(lb, userId), redis.zCard(lb)]);
  const rank = rankIndex === undefined ? null : rankIndex + 1;
  const hints = play.hints.length;
  const streak = play.streakCounted ? play.streakAfter : visibleStreak(user, today);
  return {
    timeMs: play.timeMs,
    moves: play.moves ?? 0,
    hints,
    score: scoreFor(play.timeMs, hints),
    rank,
    wouldRank: null,
    solvers,
    topPercent: rank === null ? null : topPercent(rank, solvers),
    streak,
    best: Math.max(play.bestAfter, user.best),
    streakCounted: play.streakCounted,
    shareLine: shareLine({ label: postLabel(post), timeMs: play.timeMs, hints, streak: play.streakCounted ? streak : 0 }),
    commented: play.commented,
    flair: play.flair,
  };
}

// ---------------------------------------------------------------------------

export async function handleInit(): Promise<InitResponse> {
  const post = await currentPost();
  const now = Date.now();
  const today = dayIndexFromKey(dateKeyFromMs(now));
  const player = await currentPlayer();
  const [user, play, solvers, counts] = await Promise.all([
    player ? loadUser(player.userId) : Promise.resolve(null),
    player ? loadPlay(post.postId, player.userId) : Promise.resolve({ ...EMPTY_PLAY }),
    redis.zCard(keys.leaderboard(post.postId)),
    countsForStreak(post, now),
  ]);
  if (player && user && user.username !== player.username) {
    await saveUser(player.userId, { username: player.username });
  }
  const result = player && user ? await resultFor(post, play, player.userId, user, today) : null;
  const progress: ProgressInfo = {
    state: result ? 'solved' : play.startedAt !== null ? 'started' : 'new',
    startedAt: play.startedAt,
    hintsUsed: play.hints,
    result,
  };
  return {
    post: postInfo(post),
    puzzle: post.puzzle,
    me: meInfo(player, user, today),
    progress,
    solvers,
    clock: clock(now),
    countsForStreak: counts,
    subredditName: context.subredditName ?? '',
  };
}

export async function handleStart(): Promise<StartResponse> {
  const post = await currentPost();
  const player = await currentPlayer();
  const now = Date.now();
  if (!player) return { startedAt: now };
  const play = await loadPlay(post.postId, player.userId);
  if (play.startedAt !== null) return { startedAt: play.startedAt };
  await savePlay(post.postId, player.userId, { ...play, startedAt: now });
  return { startedAt: now };
}

export async function handleHint(body: unknown): Promise<HintResponse> {
  const post = await currentPost();
  if (!isRecord(body) || !isHintKind(body['kind'])) throw new HttpError(400, 'Unknown hint.');
  const kind = body['kind'];
  const placement = parsePlacement(body['placement'], post.puzzle);
  if (!placement) throw new HttpError(400, 'That board does not look right.');
  const player = await currentPlayer();
  const hint = computeHint(post.puzzle, post.solution, placement, kind);
  if (!player) return { hint, hintsUsed: [kind] };
  const play = await loadPlay(post.postId, player.userId);
  if (play.solvedAt !== null) throw new HttpError(409, 'This spring is already solved.');
  if (!play.hints.includes(kind)) {
    if (play.hints.length >= MAX_HINTS) throw new HttpError(409, 'No hints left.');
    await savePlay(post.postId, player.userId, {
      ...play,
      startedAt: play.startedAt ?? Date.now(),
      hints: [...play.hints, kind],
    });
    return { hint, hintsUsed: [...play.hints, kind] };
  }
  return { hint, hintsUsed: play.hints };
}

function parseHintList(value: unknown): HintKind[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isHintKind).filter((h, i, all) => all.indexOf(h) === i).slice(0, MAX_HINTS);
}

function checkSolved(post: StoredPost, body: unknown): { moves: number; activeMs: number; hints: HintKind[] } {
  if (!isRecord(body)) throw new HttpError(400, 'Missing board.');
  const placement = parsePlacement(body['placement'], post.puzzle);
  const seats = placement ? placementToSeats(post.puzzle, placement) : undefined;
  if (!seats || !isValidFull(compile(post.puzzle), seats)) {
    throw new HttpError(400, 'Not every wish has come true yet.');
  }
  return {
    moves: clampInt(body['moves'], 0, 9999, 0),
    activeMs: clampInt(body['activeMs'], 1000, MAX_SOLVE_MS, 60_000),
    hints: parseHintList(body['hintsUsed']),
  };
}

async function recordSolve(
  post: StoredPost,
  player: Player,
  play: PlayRecord,
  timeMs: number,
  moves: number,
  hints: HintKind[]
): Promise<ResultInfo> {
  const now = Date.now();
  const todayKey = dateKeyFromMs(now);
  const today = dayIndexFromKey(todayKey);
  let user = await loadUser(player.userId);
  const counts = await countsForStreak(post, now);
  let streakAfter = visibleStreak(user, today);
  let flair: string | null = null;
  if (counts) {
    const next = applyDailySolve(user, dayIndexFromKey(post.dateKey));
    user = { ...user, ...next };
    streakAfter = next.streak;
    await saveUser(player.userId, { ...next, username: player.username });
    flair = await updateStreakFlair(player.username, next.streak, next.lastDay);
    if (flair) await saveUser(player.userId, { flair });
  }
  const solved: PlayRecord = {
    ...play,
    startedAt: play.startedAt ?? now - timeMs,
    hints,
    solvedAt: now,
    timeMs,
    moves,
    streakCounted: counts,
    streakAfter,
    bestAfter: user.best,
    flair,
  };
  await savePlay(post.postId, player.userId, solved);
  const lb = keys.leaderboard(post.postId);
  await redis.zAdd(lb, { member: player.userId, score: rankKey(timeMs, hints.length) });
  await redis.expire(lb, 30 * 24 * 60 * 60);
  const result = await resultFor(post, solved, player.userId, user, today);
  if (!result) throw new HttpError(500, 'Could not save the result.');
  return result;
}

export async function handleSolve(body: unknown): Promise<SolveResponse> {
  const post = await currentPost();
  const { moves, activeMs, hints: clientHints } = checkSolved(post, body);
  const player = await currentPlayer();
  const now = Date.now();
  const today = dayIndexFromKey(dateKeyFromMs(now));

  if (!player) {
    const timeMs = activeMs;
    const lb = keys.leaderboard(post.postId);
    const key = rankKey(timeMs, clientHints.length);
    const [ahead, solvers] = await Promise.all([
      redis.zRange(lb, 0, Math.max(0, key - 1), { by: 'score' }),
      redis.zCard(lb),
    ]);
    const wouldRank = ahead.length + 1;
    return {
      result: {
        timeMs,
        moves,
        hints: clientHints.length,
        score: scoreFor(timeMs, clientHints.length),
        rank: null,
        wouldRank,
        solvers,
        topPercent: topPercent(wouldRank, solvers + 1),
        streak: 0,
        best: 0,
        streakCounted: false,
        shareLine: shareLine({ label: postLabel(post), timeMs, hints: clientHints.length, streak: 0 }),
        commented: false,
        flair: null,
      },
    };
  }

  const play = await loadPlay(post.postId, player.userId);
  if (play.solvedAt !== null) {
    const user = await loadUser(player.userId);
    const existing = await resultFor(post, play, player.userId, user, today);
    if (existing) return { result: existing };
  }
  const wall = play.startedAt !== null ? now - play.startedAt + 2000 : MAX_SOLVE_MS;
  const timeMs = Math.max(1000, Math.min(activeMs, wall));
  const result = await recordSolve(post, player, play, timeMs, moves, play.hints);
  return { result };
}

/** A logged-out player who solved and then logged in keeps their result. */
export async function handleMigrate(body: unknown): Promise<SolveResponse> {
  const post = await currentPost();
  const player = await requirePlayer('save your result');
  const { moves, activeMs, hints } = checkSolved(post, body);
  const play = await loadPlay(post.postId, player.userId);
  if (play.solvedAt !== null) {
    const user = await loadUser(player.userId);
    const today = dayIndexFromKey(dateKeyFromMs(Date.now()));
    const existing = await resultFor(post, play, player.userId, user, today);
    if (existing) return { result: existing };
  }
  return { result: await recordSolve(post, player, play, activeMs, moves, hints) };
}

export async function handleComment(): Promise<CommentResponse> {
  const post = await currentPost();
  const player = await requirePlayer('comment your result');
  const play = await loadPlay(post.postId, player.userId);
  if (play.solvedAt === null || play.timeMs === null) {
    throw new HttpError(409, 'Finish the spring first.');
  }
  if (play.commented) throw new HttpError(409, 'You already shared this result.');
  const user = await loadUser(player.userId);
  const today = dayIndexFromKey(dateKeyFromMs(Date.now()));
  const result = await resultFor(post, play, player.userId, user, today);
  if (!result) throw new HttpError(409, 'Finish the spring first.');
  const stickyId = await ensureStickyComment(post);
  const postId = post.postId;
  const parent = stickyId && isT1(stickyId) ? stickyId : isT3(postId) ? postId : null;
  if (!parent) throw new HttpError(500, 'Could not find where to post the comment.');
  try {
    const comment = await reddit.submitComment({ id: parent, text: result.shareLine, runAs: 'USER' });
    await savePlay(post.postId, player.userId, { ...play, commented: true });
    return { ok: true, commentId: comment.id, url: comment.url || null };
  } catch (error) {
    console.error('Comment failed', error);
    throw new HttpError(500, 'Reddit did not take the comment. Try again in a moment.');
  }
}

export async function handleSubscribe(): Promise<void> {
  const player = await requirePlayer('subscribe');
  try {
    await reddit.subscribeToCurrentSubreddit();
  } catch (error) {
    console.error('Subscribe failed', error);
    throw new HttpError(500, 'Could not subscribe right now.');
  }
  await saveUser(player.userId, { subscribed: true, username: player.username });
}

export async function handleTutorialDone(): Promise<void> {
  const player = await currentPlayer();
  if (!player) return;
  await saveUser(player.userId, { tutorialDone: true, username: player.username });
}
