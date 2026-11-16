// Stand-in for `@devvit/web/server` in the local harness: in-memory Redis, a
// fake Reddit API for one subreddit, and a per-request context. Only what the
// app uses is implemented.

import { createServer as nodeCreateServer, type Server } from 'node:http';
import {
  APP_USERNAME,
  currentContext,
  logEvent,
  nextId,
  storage,
  userByKey,
  world,
  type FakeComment,
  type RequestContext,
} from './world';

export const redis = new Proxy(
  {},
  {
    get(_target, prop) {
      const r = world().redis;
      const value: unknown = Reflect.get(r, prop);
      return typeof value === 'function' ? value.bind(r) : value;
    },
  }
);

export const context = new Proxy(
  {},
  {
    get(_target, prop) {
      return Reflect.get(currentContext(), prop);
    },
    ownKeys() {
      return Reflect.ownKeys(currentContext());
    },
    getOwnPropertyDescriptor(_target, prop) {
      return { enumerable: true, configurable: true, value: Reflect.get(currentContext(), prop) };
    },
  }
);

export function runWithContext<T>(ctx: RequestContext, callback: () => Promise<T>): Promise<T> {
  return storage().run(ctx, callback);
}

function subredditName(): string {
  return currentContext().subredditName;
}

function commentObject(comment: FakeComment) {
  const permalink = `/r/${subredditName()}/comments/${comment.postId.replace(/^t3_/, '')}/comment/${comment.id.replace(/^t1_/, '')}/`;
  return {
    id: comment.id,
    permalink,
    url: `https://www.reddit.com${permalink}`,
    body: comment.text,
    authorName: comment.author,
    async distinguish(makeSticky?: boolean): Promise<void> {
      comment.stickied = makeSticky === true;
      logEvent('comment.distinguish', { id: comment.id, sticky: comment.stickied });
    },
  };
}

type SubmitCustomPostOpts = {
  title: string;
  entry?: string;
  subredditName?: string;
  textFallback?: { text: string } | { richtext: unknown };
};

type SubmitCommentOpts = { id: string; text?: string; runAs?: 'USER' | 'APP' };

type FlairOpts = { subredditName: string; username: string; text?: string };

export const reddit = {
  async submitCustomPost(opts: SubmitCustomPostOpts) {
    const id = `t3_${nextId('p')}`;
    const post = {
      id: `t3_${id.slice(3)}` satisfies `t3_${string}`,
      title: opts.title,
      entry: opts.entry ?? 'default',
      createdAt: Date.now(),
      textFallback: opts.textFallback && 'text' in opts.textFallback ? opts.textFallback.text : '',
      author: APP_USERNAME,
    };
    world().posts.push(post);
    logEvent('post.created', { id: post.id, title: post.title });
    const permalink = `/r/${opts.subredditName ?? subredditName()}/comments/${post.id.slice(3)}/`;
    return { ...post, permalink, url: `https://www.reddit.com${permalink}` };
  },

  async submitComment(opts: SubmitCommentOpts) {
    const ctx = currentContext();
    const parent = opts.id;
    const parentComment = world().comments.find((c) => c.id === parent);
    const postId = parentComment ? parentComment.postId : parent;
    const asUser = opts.runAs === 'USER';
    if (asUser && !ctx.userId) throw new Error('runAs USER needs a logged-in user');
    const comment: FakeComment = {
      id: `t1_${nextId('c')}`,
      parentId: parent,
      postId,
      text: opts.text ?? '',
      author: asUser ? (ctx.username ?? 'unknown') : APP_USERNAME,
      stickied: false,
      createdAt: Date.now(),
    };
    world().comments.push(comment);
    logEvent('comment.created', { id: comment.id, parentId: parent, author: comment.author, text: comment.text });
    return commentObject(comment);
  },

  async getCommentById(id: string) {
    const comment = world().comments.find((c) => c.id === id);
    if (!comment) throw new Error(`No comment ${id}`);
    return commentObject(comment);
  },

  async getCurrentUsername(): Promise<string | undefined> {
    return currentContext().username;
  },

  async getUserByUsername(username: string) {
    const user = userByKey(username);
    if (!user) return undefined;
    return {
      id: user.id,
      username: user.username,
      async getUserFlairBySubreddit(_subreddit: string) {
        const text = world().flairs.get(user.username);
        return text === undefined ? undefined : { flairText: text, flairCssClass: undefined };
      },
    };
  },

  async setUserFlair(opts: FlairOpts): Promise<void> {
    world().flairs.set(opts.username, opts.text ?? '');
    logEvent('flair.set', { username: opts.username, text: opts.text ?? '' });
  },

  async removeUserFlair(_subreddit: string, username: string): Promise<void> {
    world().flairs.delete(username);
    logEvent('flair.removed', { username });
  },

  async subscribeToCurrentSubreddit(): Promise<void> {
    const name = currentContext().username;
    if (!name) throw new Error('subscribe needs a logged-in user');
    world().subscriptions.add(name);
    logEvent('subscribed', { username: name });
  },
};

export function createServer(): Server {
  return nodeCreateServer();
}

export function getServerPort(): number {
  return 0;
}
