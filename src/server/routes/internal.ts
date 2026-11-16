// Scheduler, moderator menu and trigger endpoints (all under /internal).

import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { dateKeyFromMs, dayIndexFromKey } from '../../shared/dates';
import { isRecord } from '../../shared/validate';
import { clearExpiredFlairs } from '../core/flair';
import { createCommunityPost, createDailyPost, deletePostData } from '../core/posts';
import { readBody } from './respond';

export const internal = new Hono();

// Cron "0 0 * * *": the day's post at 00:00 UTC.
internal.post('/scheduler/daily-post', async (c) => {
  const today = dateKeyFromMs(Date.now());
  try {
    const post = await createDailyPost(today);
    console.log(`daily post for ${today}: ${post ? post.postId : 'already being created'}`);
  } catch (error) {
    console.error('daily post failed', error);
  }
  try {
    const cleared = await clearExpiredFlairs(dayIndexFromKey(today));
    if (cleared) console.log(`cleared ${cleared} expired soak flairs`);
  } catch (error) {
    console.error('flair cleanup failed', error);
  }
  return c.json({ status: 'ok' }, 200);
});

internal.post('/menu/post-daily', async (c) => {
  try {
    const post = await createDailyPost(dateKeyFromMs(Date.now()));
    if (!post) {
      return c.json<UiResponse>({ showToast: 'Today\'s onsen is being set up. Try again in a minute.' });
    }
    return c.json<UiResponse>({
      showToast: { text: post.created ? 'Today\'s onsen is open!' : 'Today\'s onsen was already open.', appearance: 'success' },
      navigateTo: post.url,
    });
  } catch (error) {
    console.error('post-daily failed', error);
    return c.json<UiResponse>({ showToast: 'Could not open today\'s onsen.' });
  }
});

internal.post('/menu/post-community', async (c) => {
  try {
    const post = await createCommunityPost();
    if (!post) {
      return c.json<UiResponse>({ showToast: 'No unused community springs yet. Players can build one in the app.' });
    }
    return c.json<UiResponse>({
      showToast: { text: 'Community spring posted!', appearance: 'success' },
      navigateTo: post.url,
    });
  } catch (error) {
    console.error('post-community failed', error);
    return c.json<UiResponse>({ showToast: 'Could not post a community spring.' });
  }
});

internal.post('/triggers/on-app-install', async (c) => {
  try {
    await createDailyPost(dateKeyFromMs(Date.now()));
  } catch (error) {
    console.error('install post failed', error);
  }
  return c.json({}, 200);
});

internal.post('/triggers/on-post-delete', async (c) => {
  const body = await readBody(c);
  const postId = isRecord(body) ? body['postId'] : undefined;
  if (typeof postId === 'string' && postId) {
    try {
      await deletePostData(postId.startsWith('t3_') ? postId : `t3_${postId}`);
    } catch (error) {
      console.error('post cleanup failed', error);
    }
  }
  return c.json({}, 200);
});
