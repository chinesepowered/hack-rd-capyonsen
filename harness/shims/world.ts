// Shared state of the local harness: one fake subreddit with a few players.
// It lives on globalThis so it survives Vite reloading the server modules.

import { AsyncLocalStorage } from 'node:async_hooks';
import { MemoryRedis } from './memory-redis';

export type HarnessUser = { key: string; id: `t2_${string}`; username: string; moderator: boolean };

export const HARNESS_USERS: readonly HarnessUser[] = [
  { key: 'alice', id: 't2_alice', username: 'pebble_friend', moderator: false },
  { key: 'bob', id: 't2_bob', username: 'steam_puff', moderator: false },
  { key: 'carol', id: 't2_carol', username: 'warm_towel', moderator: false },
  { key: 'keeper', id: 't2_keeper', username: 'onsen_keeper', moderator: true },
];

export const SUBREDDIT = { id: 't5_onsen', name: 'CapybaraOnsen' };
export const APP_USERNAME = 'capybara-onsen';

export type FakePost = {
  id: `t3_${string}`;
  title: string;
  entry: string;
  createdAt: number;
  textFallback: string;
  author: string;
};

export type FakeComment = {
  id: `t1_${string}`;
  parentId: string;
  postId: string;
  text: string;
  author: string;
  stickied: boolean;
  createdAt: number;
};

export type HarnessEvent = { at: number; kind: string; detail: Record<string, unknown> };

export type World = {
  redis: MemoryRedis;
  posts: FakePost[];
  comments: FakeComment[];
  flairs: Map<string, string>;
  subscriptions: Set<string>;
  events: HarnessEvent[];
  counter: number;
};

export type RequestContext = {
  postId: `t3_${string}` | undefined;
  userId: `t2_${string}` | undefined;
  username: string | undefined;
  subredditId: `t5_${string}`;
  subredditName: string;
  appName: string;
  appSlug: string;
  appVersion: string;
  loid: string | undefined;
  commentId: `t1_${string}` | undefined;
  postData: undefined;
  snoovatar: string | undefined;
  metadata: Record<string, never>;
};

function newWorld(): World {
  return {
    redis: new MemoryRedis(),
    posts: [],
    comments: [],
    flairs: new Map(),
    subscriptions: new Set(),
    events: [],
    counter: 0,
  };
}

declare global {
  var __onsenHarnessWorld: World | undefined;
  var __onsenHarnessStorage: AsyncLocalStorage<RequestContext> | undefined;
}

export function world(): World {
  if (!globalThis.__onsenHarnessWorld) globalThis.__onsenHarnessWorld = newWorld();
  return globalThis.__onsenHarnessWorld;
}

export function resetWorld(): World {
  globalThis.__onsenHarnessWorld = newWorld();
  return globalThis.__onsenHarnessWorld;
}

export function storage(): AsyncLocalStorage<RequestContext> {
  if (!globalThis.__onsenHarnessStorage) {
    globalThis.__onsenHarnessStorage = new AsyncLocalStorage<RequestContext>();
  }
  return globalThis.__onsenHarnessStorage;
}

export function nextId(prefix: string): string {
  const w = world();
  w.counter++;
  return `${prefix}${w.counter.toString(36)}${Math.floor(Date.now() % 100000).toString(36)}`;
}

export function logEvent(kind: string, detail: Record<string, unknown>): void {
  const w = world();
  w.events.push({ at: Date.now(), kind, detail });
  if (w.events.length > 500) w.events.splice(0, w.events.length - 500);
}

export function userByKey(key: string | null | undefined): HarnessUser | undefined {
  return HARNESS_USERS.find((u) => u.key === key || u.id === key || u.username === key);
}

export function contextFor(user: HarnessUser | undefined, postId: string | null): RequestContext {
  return {
    postId: postId && postId.startsWith('t3_') ? `t3_${postId.slice(3)}` : undefined,
    userId: user?.id,
    username: user?.username,
    subredditId: 't5_onsen',
    subredditName: SUBREDDIT.name,
    appName: APP_USERNAME,
    appSlug: APP_USERNAME,
    appVersion: '0.0.0-harness',
    loid: user ? undefined : 'harness-loid',
    commentId: undefined,
    postData: undefined,
    snoovatar: undefined,
    metadata: {},
  };
}

export function currentContext(): RequestContext {
  const ctx = storage().getStore();
  if (!ctx) throw new Error('No context found. Is this code running as part of a server request?');
  return ctx;
}
