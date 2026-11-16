// Streak flair ("♨️ 12-day soak"). The app only replaces an empty flair or one
// it set itself, so nobody loses a flair they chose.

import { context, reddit, redis } from '@devvit/web/server';
import { flairText, isOwnFlair } from '../../shared/scoring';
import { keys } from './keys';

const FLAIR_BACKGROUND = '#F2C14E';

async function currentFlair(username: string, subredditName: string): Promise<string | null | undefined> {
  try {
    const user = await reddit.getUserByUsername(username);
    if (!user) return undefined;
    const flair = await user.getUserFlairBySubreddit(subredditName);
    return flair?.flairText ?? null;
  } catch (error) {
    console.warn('Could not read user flair', error);
    return undefined;
  }
}

/** Sets the soak flair for the current streak. Returns the flair text set, if any. */
export async function updateStreakFlair(username: string, streak: number, day: number): Promise<string | null> {
  const text = flairText(streak);
  const subredditName = context.subredditName;
  if (!text || !subredditName) return null;
  const existing = await currentFlair(username, subredditName);
  if (existing === undefined || !isOwnFlair(existing)) return null;
  try {
    await reddit.setUserFlair({
      subredditName,
      username,
      text,
      backgroundColor: FLAIR_BACKGROUND,
      textColor: 'dark',
    });
    await redis.zAdd(keys.flairs(), { member: username, score: day });
    return text;
  } catch (error) {
    // Usually means the app account lacks flair permission in this subreddit.
    console.warn('Could not set streak flair', error);
    return null;
  }
}

/** Clears soak flairs whose streak ended (no solve yesterday or today). */
export async function clearExpiredFlairs(today: number, batch = 50): Promise<number> {
  const subredditName = context.subredditName;
  if (!subredditName) return 0;
  const stale = await redis.zRange(keys.flairs(), 0, today - 2, {
    by: 'score',
    limit: { offset: 0, count: batch },
  });
  let cleared = 0;
  for (const row of stale) {
    const username = row.member;
    try {
      const existing = await currentFlair(username, subredditName);
      if (existing && isOwnFlair(existing)) {
        await reddit.removeUserFlair(subredditName, username);
        cleared++;
      }
    } catch (error) {
      console.warn('Could not clear flair', error);
    }
    await redis.zRem(keys.flairs(), [username]);
  }
  return cleared;
}
