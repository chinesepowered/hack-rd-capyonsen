// Loaded by the harness dev server (through Vite, so the Devvit modules are
// swapped for the shims). Routes /api and /internal to the real Hono app and
// /__harness to the control panel.

import { createApp } from '../src/server/app';
import { generateWithPlan, DAY_PLANS } from '../src/shared/generator';
import { createRng } from '../src/shared/rng';
import { seatsToPlacement } from '../src/shared/solver';
import { TITLE_ADJECTIVES, TITLE_NOUNS } from '../src/shared/titles';
import { dateKeyFromMs, dayIndexFromKey } from '../src/shared/dates';
import { rankKey } from '../src/shared/scoring';
import { runWithContext } from './shims/devvit-server';
import {
  contextFor,
  HARNESS_USERS,
  logEvent,
  resetWorld,
  SUBREDDIT,
  userByKey,
  world,
} from './shims/world';

const app = createApp();

export type Identity = { user: string | null; post: string | null };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function callApp(
  method: 'GET' | 'POST',
  path: string,
  options: { user?: string | null; post?: string | null; body?: unknown } = {}
): Promise<{ status: number; data: unknown }> {
  const user = options.user === 'anon' || options.user === null ? undefined : userByKey(options.user ?? 'keeper');
  const ctx = contextFor(user, options.post ?? null);
  const init: RequestInit = { method, headers: { 'content-type': 'application/json' } };
  if (options.body !== undefined) init.body = JSON.stringify(options.body);
  const response = await runWithContext(ctx, async () => app.fetch(new Request(`http://harness${path}`, init)));
  const text = await response.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: response.status, data };
}

function state() {
  const w = world();
  return {
    now: Date.now(),
    today: dateKeyFromMs(Date.now()),
    subreddit: SUBREDDIT.name,
    users: HARNESS_USERS,
    posts: w.posts.slice().reverse(),
    comments: w.comments.slice(-40).reverse(),
    flairs: Object.fromEntries(w.flairs),
    subscriptions: [...w.subscriptions],
    events: w.events.slice(-80).reverse(),
    redisKeys: w.redis.keys().length,
  };
}

async function seedSprings(count: number): Promise<unknown[]> {
  const rng = createRng(`seed-springs:${Date.now()}`);
  const builders = ['bob', 'carol', 'alice'];
  const made: unknown[] = [];
  for (let i = 0; i < count; i++) {
    const plan = DAY_PLANS[1 + (i % 4)] ?? DAY_PLANS[2];
    if (!plan) break;
    const g = generateWithPlan(`community:${Date.now()}:${i}`, plan, 30);
    const builder = builders[i % builders.length] ?? 'bob';
    const res = await callApp('POST', '/api/springs', {
      user: builder,
      body: {
        puzzle: g.puzzle,
        title: { adj: rng.int(TITLE_ADJECTIVES.length), noun: rng.int(TITLE_NOUNS.length) },
      },
    });
    made.push(res.data);
    const spring = typeof res.data === 'object' && res.data !== null && 'spring' in res.data ? res.data.spring : null;
    const id = typeof spring === 'object' && spring !== null && 'id' in spring ? spring.id : null;
    if (typeof id !== 'string') continue;
    // Other players solve it and some give it a steam puff.
    const placement = seatsToPlacement(g.puzzle, g.solution);
    const fans = HARNESS_USERS.filter((u) => u.key !== builder).slice(0, 1 + (i % 3));
    for (const fan of fans) {
      await callApp('POST', `/api/springs/${id}/solve`, {
        user: fan.key,
        body: { placement, moves: g.puzzle.guests.length, activeMs: 40_000 + i * 9000 },
      });
      await callApp('POST', `/api/springs/${id}/puff`, { user: fan.key });
    }
  }
  return made;
}

async function control(url: URL, request: Request): Promise<Response> {
  const path = url.pathname.replace('/__harness', '');
  let body: unknown = undefined;
  if (request.method === 'POST') {
    try {
      body = await request.json();
    } catch {
      body = undefined;
    }
  }
  const field = (name: string): unknown =>
    typeof body === 'object' && body !== null && name in body ? Reflect.get(body, name) : undefined;

  if (path === '/state') return json(state());
  if (path === '/redis') return json(world().redis.dump());
  if (path === '/events') return json(world().events);
  if (path === '/reset') {
    resetWorld();
    logEvent('harness.reset', {});
    return json({ ok: true });
  }
  if (path === '/scheduler') {
    const res = await callApp('POST', '/internal/scheduler/daily-post', { user: null, body: { name: 'daily-post' } });
    logEvent('scheduler.daily-post', { status: res.status });
    return json({ ...state(), ran: res.data });
  }
  if (path === '/install') {
    const res = await callApp('POST', '/internal/triggers/on-app-install', {
      user: 'keeper',
      body: { type: 'AppInstall' },
    });
    return json({ ...state(), ran: res.data });
  }
  if (path.startsWith('/menu/')) {
    const item = path.slice('/menu/'.length);
    const res = await callApp('POST', `/internal/menu/${item}`, {
      user: 'keeper',
      body: { location: 'subreddit', targetId: 't5_onsen' },
    });
    logEvent('menu', { item, response: res.data });
    return json({ ...state(), response: res.data });
  }
  if (path === '/seed-springs') {
    const n = field('count');
    const made = await seedSprings(typeof n === 'number' ? Math.min(8, Math.max(1, n)) : 4);
    return json({ made });
  }
  // Demo seeding: give the day a history, other solvers and an existing streak.
  if (path === '/set-day-counter') {
    const value = field('value');
    await world().redis.set('co:counter:day', String(typeof value === 'number' ? value : 0));
    return json({ ok: true });
  }
  if (path === '/seed-solvers') {
    const postId = field('postId');
    const count = field('count');
    if (typeof postId !== 'string' || typeof count !== 'number') return json({ error: 'postId and count' }, 400);
    const rng = createRng(`solvers:${postId}`);
    for (let i = 0; i < count; i++) {
      const hints = rng.next() < 0.7 ? 0 : rng.int(3) + 1;
      const ms = 24_000 + Math.floor(rng.next() * rng.next() * 420_000);
      await world().redis.zAdd(`co:lb:${postId}`, { member: `t2_sample${i}`, score: rankKey(ms, hints) });
    }
    return json({ ok: true });
  }
  if (path === '/seed-streak') {
    const user = userByKey(typeof field('user') === 'string' ? String(field('user')) : 'alice');
    const streak = field('streak');
    if (!user || typeof streak !== 'number') return json({ error: 'user and streak' }, 400);
    const yesterday = dayIndexFromKey(dateKeyFromMs(Date.now())) - 1;
    await world().redis.hSet(`co:user:${user.id}`, {
      streak: String(streak),
      best: String(streak),
      lastDay: String(yesterday),
      total: String(streak + 3),
      username: user.username,
      tutorialDone: '1',
    });
    return json({ ok: true });
  }
  if (path === '/delete-post') {
    const postId = field('postId');
    const res = await callApp('POST', '/internal/triggers/on-post-delete', {
      user: null,
      body: { type: 'PostDelete', postId },
    });
    return json(res);
  }
  return json({ error: `unknown harness route ${path}` }, 404);
}

export async function dispatch(request: Request, identity: Identity): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/__harness/')) return control(url, request);
  const user = identity.user === 'anon' ? undefined : userByKey(identity.user ?? 'alice');
  const ctx = contextFor(user, identity.post);
  return runWithContext(ctx, async () => app.fetch(request));
}
