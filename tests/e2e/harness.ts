// Helpers that drive the local harness from Playwright tests.

import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type HarnessState = {
  now: number;
  today: string;
  posts: { id: string; title: string }[];
  comments: { id: string; parentId: string; postId: string; text: string; author: string; stickied: boolean }[];
  flairs: Record<string, string>;
  subscriptions: string[];
  events: { kind: string; detail: Record<string, unknown> }[];
};

function isState(value: unknown): value is HarnessState {
  return typeof value === 'object' && value !== null && 'posts' in value && 'events' in value;
}

export async function state(request: APIRequestContext): Promise<HarnessState> {
  const res = await request.get('/__harness/state');
  const body: unknown = await res.json();
  if (!isState(body)) throw new Error('bad harness state');
  return body;
}

export async function reset(request: APIRequestContext, at = '2026-12-08T09:00:00Z'): Promise<void> {
  await request.post('/__harness/reset', { data: {} });
  await request.post(`/__harness/clock?set=${encodeURIComponent(at)}`, { data: {} });
}

export async function setClock(request: APIRequestContext, iso: string): Promise<void> {
  await request.post(`/__harness/clock?set=${encodeURIComponent(iso)}`, { data: {} });
}

/** Runs the midnight scheduler and returns the newest post id. */
export async function dailyPost(request: APIRequestContext): Promise<string> {
  await request.post('/__harness/scheduler', { data: {} });
  const s = await state(request);
  const post = s.posts[0];
  if (!post) throw new Error('scheduler made no post');
  return post.id;
}

export type Solution = { guests: string[]; seats: number[] };

export async function solution(request: APIRequestContext, postId: string): Promise<Solution> {
  const res = await request.get('/__harness/redis');
  const dump: unknown = await res.json();
  if (typeof dump !== 'object' || dump === null) throw new Error('bad redis dump');
  const post: unknown = Reflect.get(dump, `co:post:${postId}`);
  if (typeof post !== 'object' || post === null) throw new Error('post not stored');
  const puzzleText: unknown = Reflect.get(post, 'puzzle');
  const solutionText: unknown = Reflect.get(post, 'solution');
  if (typeof puzzleText !== 'string' || typeof solutionText !== 'string') throw new Error('bad post');
  const puzzle: unknown = JSON.parse(puzzleText);
  const seats: unknown = JSON.parse(solutionText);
  const guests: unknown = typeof puzzle === 'object' && puzzle !== null ? Reflect.get(puzzle, 'guests') : undefined;
  if (!Array.isArray(guests) || !Array.isArray(seats)) throw new Error('bad puzzle');
  return { guests: guests.map(String), seats: seats.map(Number) };
}

export async function springSolution(request: APIRequestContext, springId: string): Promise<Solution> {
  const res = await request.get('/__harness/redis');
  const dump: unknown = await res.json();
  if (typeof dump !== 'object' || dump === null) throw new Error('bad redis dump');
  const spring: unknown = Reflect.get(dump, `co:spring:${springId}`);
  if (typeof spring !== 'object' || spring === null) throw new Error('spring not stored');
  const puzzle: unknown = JSON.parse(String(Reflect.get(spring, 'puzzle')));
  const seats: unknown = JSON.parse(String(Reflect.get(spring, 'solution')));
  const guests: unknown = typeof puzzle === 'object' && puzzle !== null ? Reflect.get(puzzle, 'guests') : undefined;
  if (!Array.isArray(guests) || !Array.isArray(seats)) throw new Error('bad spring');
  return { guests: guests.map(String), seats: seats.map(Number) };
}

export function gameUrl(postId: string, user: string): string {
  return `/src/client/game.html?post=${postId}&user=${user}&mode=expanded`;
}

export function inlineUrl(postId: string, user: string): string {
  return `/src/client/splash.html?post=${postId}&user=${user}&mode=inline`;
}

export async function openDaily(page: Page, postId: string, user: string): Promise<void> {
  await page.goto(gameUrl(postId, user));
  const skip = page.getByRole('button', { name: 'Skip' });
  const board = page.locator('.deck');
  await expect(skip.or(board).first()).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('.wishes')).toBeVisible();
}

/** Seats a guest by tapping it and then the seat. */
export async function tapSeat(page: Page, guest: string, seat: number): Promise<void> {
  await page.locator(`[data-guest="${guest}"]`).click();
  await page.locator(`[data-seat="${seat}"]`).click();
}

/** Seats a guest by dragging it onto the seat. */
export async function dragSeat(page: Page, guest: string, seat: number): Promise<void> {
  const from = await page.locator(`[data-guest="${guest}"]`).boundingBox();
  const to = await page.locator(`[data-seat="${seat}"]`).boundingBox();
  if (!from || !to) throw new Error('missing element to drag');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 - 12, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
}

export async function solveAll(page: Page, sol: Solution, mode: 'tap' | 'drag' | 'mixed' = 'mixed'): Promise<void> {
  for (let i = 0; i < sol.guests.length; i++) {
    const guest = sol.guests[i];
    const seat = sol.seats[i];
    if (guest === undefined || seat === undefined) continue;
    const useDrag = mode === 'drag' || (mode === 'mixed' && i % 2 === 1);
    if (useDrag) await dragSeat(page, guest, seat);
    else await tapSeat(page, guest, seat);
    await expect(page.locator(`[data-seat="${seat}"] [data-guest="${guest}"]`)).toBeVisible();
  }
}

export function eventsOf(s: HarnessState, kind: string): HarnessState['events'] {
  return s.events.filter((e) => e.kind === kind);
}
