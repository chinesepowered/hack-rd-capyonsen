// Creating the daily post, community posts and the sticky comment for results.

import { context, reddit, redis } from '@devvit/web/server';
import { dateKeyFromMs, weekdayFromKey, weekdayName } from '../../shared/dates';
import { generateDaily } from '../../shared/generator';
import { guestById } from '../../shared/cast';
import { titleText } from '../../shared/titles';
import { wishText } from '../../shared/wishes';
import type { Puzzle } from '../../shared/solver';
import { keys } from './keys';
import { savePost, setStickyId, type StoredPost } from './store';
import { markFeatured, pickSpringToFeature, type SpringRecord } from './springs';

const LOCK_KEY = 'co:locks';
const LOCK_STALE_MS = 2 * 60 * 1000;

export type CreatedPost = { postId: string; url: string; created: boolean };

function subredditName(): string {
  const name = context.subredditName;
  if (!name) throw new Error('No subreddit in context');
  return name;
}

function postUrl(postId: string): string {
  return `https://www.reddit.com/r/${subredditName()}/comments/${postId.replace(/^t3_/, '')}/`;
}

function fallbackText(heading: string, puzzle: Puzzle): string {
  const guests = puzzle.guests.map((id) => guestById(id).name).join(', ');
  const wishes = puzzle.wishes.map((w) => `- ${wishText(w)}`).join('\n');
  return [
    `**${heading}**`,
    '',
    'Seat every capybara at the hot spring so that all of their wishes come true. One spring a day, the same for everyone.',
    '',
    `Today's guests: ${guests}.`,
    '',
    'Wishes:',
    wishes,
    '',
    'Open this post in the Reddit app or on reddit.com to play.',
  ].join('\n');
}

async function postStickyComment(postId: string, text: string): Promise<string | null> {
  if (!isT3(postId)) return null;
  try {
    const comment = await reddit.submitComment({ id: postId, text });
    await comment.distinguish(true);
    await setStickyId(postId, comment.id);
    return comment.id;
  } catch (error) {
    console.error('Could not post the sticky results comment', error);
    return null;
  }
}

export function isT3(id: string): id is `t3_${string}` {
  return id.startsWith('t3_');
}

export function isT1(id: string): id is `t1_${string}` {
  return id.startsWith('t1_');
}

export function stickyText(post: Pick<StoredPost, 'kind' | 'builtBy' | 'springTitle'>): string {
  const lines: string[] = [];
  if (post.builtBy && post.springTitle) {
    lines.push(
      `♨️ ${post.springTitle} was built by u/${post.builtBy} in the community springs. Thank you for the spring!`
    );
    lines.push('');
  }
  lines.push(
    '♨️ Soak results go in the replies to this comment. Finish the spring and tap "Comment my result" to add yours, or just say hi.'
  );
  return lines.join('\n');
}

export async function ensureStickyComment(post: StoredPost): Promise<string | null> {
  if (post.stickyId) return post.stickyId;
  return postStickyComment(post.postId, stickyText(post));
}

async function acquireLock(name: string): Promise<boolean> {
  const now = Date.now();
  if (await redis.hSetNX(LOCK_KEY, name, String(now))) return true;
  const held = Number.parseInt((await redis.hGet(LOCK_KEY, name)) ?? '0', 10);
  if (now - held > LOCK_STALE_MS) {
    await redis.hSet(LOCK_KEY, { [name]: String(now) });
    return true;
  }
  return false;
}

async function releaseLock(name: string): Promise<void> {
  await redis.hDel(LOCK_KEY, [name]);
}

type Content = {
  puzzle: Puzzle;
  solution: number[];
  ratingScore: number;
  spring: SpringRecord | null;
};

async function dailyContent(dateKey: string): Promise<Content> {
  if (weekdayFromKey(dateKey) === 0) {
    const spring = await pickSpringToFeature();
    if (spring) {
      return { puzzle: spring.puzzle, solution: spring.solution, ratingScore: spring.ratingScore, spring };
    }
  }
  const g = generateDaily(dateKey);
  return { puzzle: g.puzzle, solution: g.solution, ratingScore: g.rating.score, spring: null };
}

/** Creates the daily post for `dateKey` once; later calls return the existing post. */
export async function createDailyPost(dateKey: string = dateKeyFromMs(Date.now())): Promise<CreatedPost | null> {
  const existing = await redis.get(keys.daily(dateKey));
  if (existing) return { postId: existing, url: postUrl(existing), created: false };
  const lock = `daily:${dateKey}`;
  if (!(await acquireLock(lock))) return null;
  try {
    const again = await redis.get(keys.daily(dateKey));
    if (again) return { postId: again, url: postUrl(again), created: false };

    const content = await dailyContent(dateKey);
    const number = await redis.incrBy(keys.dayCounter(), 1);
    const weekday = weekdayName(dateKey);
    const springTitle = content.spring ? titleText(content.spring.title) : null;
    const title = springTitle
      ? `Capybara Onsen #${number}: ${weekday}, ${springTitle}`
      : `Capybara Onsen #${number}: ${weekday}`;
    const post = await reddit.submitCustomPost({
      subredditName: subredditName(),
      title,
      entry: 'default',
      textFallback: { text: fallbackText(title, content.puzzle) },
      styles: { backgroundColor: '#F4E7D2FF', backgroundColorDark: '#2B2420FF' },
    });
    const stored: StoredPost = {
      postId: post.id,
      kind: 'daily',
      number,
      dateKey,
      puzzle: content.puzzle,
      solution: content.solution,
      ratingScore: content.ratingScore,
      springId: content.spring?.id ?? null,
      springTitle,
      builtBy: content.spring?.author ?? null,
      stickyId: null,
      createdAt: Date.now(),
    };
    await savePost(stored);
    await redis.set(keys.daily(dateKey), post.id);
    await redis.set(keys.latestDaily(), post.id);
    if (content.spring) await markFeatured(content.spring.id, dateKey);
    await postStickyComment(post.id, stickyText(stored));
    return { postId: post.id, url: postUrl(post.id), created: true };
  } finally {
    await releaseLock(lock);
  }
}

/** Posts the best-liked unused community spring as its own post. */
export async function createCommunityPost(): Promise<CreatedPost | null> {
  const spring = await pickSpringToFeature();
  if (!spring) return null;
  const dateKey = dateKeyFromMs(Date.now());
  const springTitle = titleText(spring.title);
  const title = `Community spring: ${springTitle}`;
  const post = await reddit.submitCustomPost({
    subredditName: subredditName(),
    title,
    entry: 'default',
    textFallback: { text: fallbackText(`${springTitle}, built by u/${spring.author}`, spring.puzzle) },
    styles: { backgroundColor: '#F4E7D2FF', backgroundColorDark: '#2B2420FF' },
  });
  const stored: StoredPost = {
    postId: post.id,
    kind: 'community',
    number: 0,
    dateKey,
    puzzle: spring.puzzle,
    solution: spring.solution,
    ratingScore: spring.ratingScore,
    springId: spring.id,
    springTitle,
    builtBy: spring.author,
    stickyId: null,
    createdAt: Date.now(),
  };
  await savePost(stored);
  await markFeatured(spring.id, dateKey);
  await postStickyComment(post.id, stickyText(stored));
  return { postId: post.id, url: postUrl(post.id), created: true };
}

export async function deletePostData(postId: string): Promise<void> {
  await redis.del(keys.post(postId), keys.plays(postId), keys.leaderboard(postId));
  await redis.zRem(keys.posts(), [postId]);
}
