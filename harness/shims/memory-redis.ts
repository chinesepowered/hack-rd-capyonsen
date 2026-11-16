// In-memory stand-in for Devvit Redis. It implements only the commands the
// app uses, with the same signatures as the real client. Expiry follows
// Date.now(), so the harness clock can fast-forward through TTLs.

import type { RedisClient, SetOptions, ZRangeOptions } from '@devvit/web/server';

type Entry =
  | { type: 'string'; value: string; expiresAt: number | null }
  | { type: 'hash'; value: Map<string, string>; expiresAt: number | null }
  | { type: 'zset'; value: Map<string, number>; expiresAt: number | null };

export type UsedRedis = Pick<
  RedisClient,
  | 'get'
  | 'set'
  | 'del'
  | 'exists'
  | 'incrBy'
  | 'expire'
  | 'hGet'
  | 'hSet'
  | 'hSetNX'
  | 'hGetAll'
  | 'hDel'
  | 'hIncrBy'
  | 'zAdd'
  | 'zCard'
  | 'zScore'
  | 'zRank'
  | 'zIncrBy'
  | 'zRange'
  | 'zRem'
>;

export class MemoryRedis implements UsedRedis {
  private data = new Map<string, Entry>();
  /** Every command, for the harness log and tests. */
  readonly commandCounts = new Map<string, number>();

  private touch(command: string): void {
    this.commandCounts.set(command, (this.commandCounts.get(command) ?? 0) + 1);
  }

  private live(key: string): Entry | undefined {
    const entry = this.data.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }

  private hash(key: string, create: boolean): Map<string, string> | undefined {
    const entry = this.live(key);
    if (entry) {
      if (entry.type !== 'hash') throw new Error(`WRONGTYPE ${key} is not a hash`);
      return entry.value;
    }
    if (!create) return undefined;
    const value = new Map<string, string>();
    this.data.set(key, { type: 'hash', value, expiresAt: null });
    return value;
  }

  private zset(key: string, create: boolean): Map<string, number> | undefined {
    const entry = this.live(key);
    if (entry) {
      if (entry.type !== 'zset') throw new Error(`WRONGTYPE ${key} is not a sorted set`);
      return entry.value;
    }
    if (!create) return undefined;
    const value = new Map<string, number>();
    this.data.set(key, { type: 'zset', value, expiresAt: null });
    return value;
  }

  /** Members sorted the Redis way: by score, then by member. */
  private sorted(key: string): { member: string; score: number }[] {
    const z = this.zset(key, false);
    if (!z) return [];
    return [...z.entries()]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0));
  }

  async get(key: string): Promise<string | undefined> {
    this.touch('get');
    const entry = this.live(key);
    if (!entry) return undefined;
    if (entry.type !== 'string') throw new Error(`WRONGTYPE ${key} is not a string`);
    return entry.value;
  }

  async set(key: string, value: string, options?: SetOptions): Promise<string> {
    this.touch('set');
    const exists = this.live(key) !== undefined;
    if (options?.nx && exists) return '';
    if (options?.xx && !exists) return '';
    const expiresAt = options?.expiration ? options.expiration.getTime() : null;
    this.data.set(key, { type: 'string', value, expiresAt });
    return 'OK';
  }

  async del(...keys: string[]): Promise<void> {
    this.touch('del');
    for (const key of keys) this.data.delete(key);
  }

  async exists(...keys: string[]): Promise<number> {
    this.touch('exists');
    return keys.filter((key) => this.live(key) !== undefined).length;
  }

  async incrBy(key: string, value: number): Promise<number> {
    this.touch('incrBy');
    const entry = this.live(key);
    const current = entry && entry.type === 'string' ? Number.parseInt(entry.value, 10) : 0;
    if (entry && entry.type !== 'string') throw new Error(`WRONGTYPE ${key} is not a string`);
    const next = (Number.isFinite(current) ? current : 0) + value;
    this.data.set(key, { type: 'string', value: String(next), expiresAt: entry?.expiresAt ?? null });
    return next;
  }

  async expire(key: string, seconds: number): Promise<void> {
    this.touch('expire');
    const entry = this.live(key);
    if (entry) entry.expiresAt = Date.now() + seconds * 1000;
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    this.touch('hGet');
    return this.hash(key, false)?.get(field);
  }

  async hSet(key: string, fieldValues: { [field: string]: string }): Promise<number> {
    this.touch('hSet');
    const h = this.hash(key, true);
    if (!h) return 0;
    let added = 0;
    for (const [field, value] of Object.entries(fieldValues)) {
      if (!h.has(field)) added++;
      h.set(field, value);
    }
    return added;
  }

  async hSetNX(key: string, field: string, value: string): Promise<number> {
    this.touch('hSetNX');
    const h = this.hash(key, true);
    if (!h || h.has(field)) return 0;
    h.set(field, value);
    return 1;
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    this.touch('hGetAll');
    return Object.fromEntries(this.hash(key, false) ?? new Map<string, string>());
  }

  async hDel(key: string, fields: string[]): Promise<number> {
    this.touch('hDel');
    const h = this.hash(key, false);
    if (!h) return 0;
    let removed = 0;
    for (const field of fields) if (h.delete(field)) removed++;
    return removed;
  }

  async hIncrBy(key: string, field: string, value: number): Promise<number> {
    this.touch('hIncrBy');
    const h = this.hash(key, true);
    if (!h) return 0;
    const next = Number.parseInt(h.get(field) ?? '0', 10) + value;
    h.set(field, String(next));
    return next;
  }

  async zAdd(key: string, ...members: { member: string; score: number }[]): Promise<number> {
    this.touch('zAdd');
    const z = this.zset(key, true);
    if (!z) return 0;
    let added = 0;
    for (const { member, score } of members) {
      if (!z.has(member)) added++;
      z.set(member, score);
    }
    return added;
  }

  async zCard(key: string): Promise<number> {
    this.touch('zCard');
    return this.zset(key, false)?.size ?? 0;
  }

  async zScore(key: string, member: string): Promise<number | undefined> {
    this.touch('zScore');
    return this.zset(key, false)?.get(member);
  }

  async zRank(key: string, member: string): Promise<number | undefined> {
    this.touch('zRank');
    const index = this.sorted(key).findIndex((row) => row.member === member);
    return index < 0 ? undefined : index;
  }

  async zIncrBy(key: string, member: string, value: number): Promise<number> {
    this.touch('zIncrBy');
    const z = this.zset(key, true);
    if (!z) return 0;
    const next = (z.get(member) ?? 0) + value;
    z.set(member, next);
    return next;
  }

  async zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: ZRangeOptions
  ): Promise<{ member: string; score: number }[]> {
    this.touch('zRange');
    let rows = this.sorted(key);
    const by = options?.by ?? 'rank';
    if (by === 'rank') {
      if (options?.reverse) rows = rows.reverse();
      const n = rows.length;
      const toIndex = (v: number | string): number => {
        const i = typeof v === 'number' ? v : Number.parseInt(v, 10);
        return i < 0 ? n + i : i;
      };
      return rows.slice(Math.max(0, toIndex(start)), toIndex(stop) + 1);
    }
    if (by === 'score') {
      const toScore = (v: number | string, inf: number): number => {
        if (typeof v === 'number') return v;
        if (v === '-inf') return -Infinity;
        if (v === '+inf' || v === 'inf') return Infinity;
        const parsed = Number.parseFloat(v);
        return Number.isFinite(parsed) ? parsed : inf;
      };
      const lo = toScore(options?.reverse ? stop : start, -Infinity);
      const hi = toScore(options?.reverse ? start : stop, Infinity);
      let picked = rows.filter((row) => row.score >= lo && row.score <= hi);
      if (options?.reverse) picked = picked.reverse();
      const offset = options?.limit?.offset ?? 0;
      const count = options?.limit?.count ?? 1000;
      return picked.slice(offset, offset + count);
    }
    throw new Error('zRange by lex is not used by the app');
  }

  async zRem(key: string, members: string[]): Promise<number> {
    this.touch('zRem');
    const z = this.zset(key, false);
    if (!z) return 0;
    let removed = 0;
    for (const member of members) if (z.delete(member)) removed++;
    return removed;
  }

  /** Harness helpers (not part of the Redis API). */
  keys(): string[] {
    return [...this.data.keys()].filter((key) => this.live(key) !== undefined).sort();
  }

  dump(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of this.keys()) {
      const entry = this.data.get(key);
      if (!entry) continue;
      out[key] =
        entry.type === 'string' ? entry.value : Object.fromEntries(entry.value.entries());
    }
    return out;
  }
}
