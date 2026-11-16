import { expect, test } from '@playwright/test';
import { dailyPost, eventsOf, gameUrl, openDaily, reset, solution, solveAll, state, tapSeat } from './harness';

test.beforeEach(async ({ request }) => {
  await reset(request);
});

test('first visit: the tutorial teaches the game, then opens today', async ({ page, request }) => {
  const post = await dailyPost(request);
  await page.goto(gameUrl(post, 'bob'));
  const coach = page.locator('.coach');
  await expect(coach).toContainText('Pip wishes for the hot pool');
  const started = Date.now();
  // Pip goes in the hot pool (seats 0 and 1), Momo and Kiwi share the little pool (2 and 3).
  await tapSeat(page, 'pip', 0);
  await expect(coach).toContainText('Momo and Kiwi');
  await tapSeat(page, 'momo', 2);
  await tapSeat(page, 'kiwi', 3);
  await expect(coach).toContainText('That is the whole game');
  expect(Date.now() - started).toBeLessThan(30_000);
  await page.getByRole('button', { name: "Open today's spring" }).click();
  await expect(page.locator('.wishes')).toBeVisible();
  await expect(page.locator('.bar h1')).toContainText('#1');

  // The tutorial is remembered on the server.
  await page.goto(gameUrl(post, 'bob'));
  await expect(page.locator('.wishes')).toBeVisible();
  await expect(page.locator('.coach')).toHaveCount(0);
});

test('a full daily solve ends on one result card', async ({ page, request }) => {
  const post = await dailyPost(request);
  const sol = await solution(request, post);
  await openDaily(page, post, 'alice');

  // Tapping a wish lights up the guests it mentions.
  await page.locator('.wish').first().click();
  await expect(page.locator('.token.is-highlighted').first()).toBeVisible();
  await page.locator('.wish').first().click();

  await solveAll(page, sol, 'mixed');
  const card = page.getByRole('dialog');
  await expect(card).toContainText('Everyone is soaking happily!');
  await expect(card).toContainText('Time');
  await expect(card).toContainText('Moves');
  await expect(card).toContainText('Hints');
  await expect(card).toContainText('1st of 1');
  await expect(card).toContainText('1 day');
  await expect(card.locator('.share-line')).toContainText('Capybara Onsen #1');
  await expect(card.locator('.share-line')).toContainText('no hints');
  await expect(card).toContainText('Next spring opens in');

  // Commenting is a separate, explicit action that replies to the sticky comment.
  await card.getByRole('button', { name: /Comment my result as u\/pebble_friend/ }).click();
  await expect(card.getByRole('button', { name: 'Result commented' })).toBeVisible();
  const s = await state(request);
  const sticky = s.comments.find((c) => c.stickied && c.postId === post);
  expect(sticky?.author).toBe('capybara-onsen');
  const mine = s.comments.find((c) => c.author === 'pebble_friend');
  expect(mine?.parentId).toBe(sticky?.id);
  expect(mine?.text).toContain('Capybara Onsen #1');

  // The posted comment is one tap away, through navigateTo.
  await card.getByRole('button', { name: 'See your comment' }).click();
  const link = `https://www.reddit.com/r/CapybaraOnsen/comments/${post.replace(/^t3_/, '')}/comment/${(mine?.id ?? '').replace(/^t1_/, '')}/`;
  await expect.poll(async () => (await page.locator('html').getAttribute('data-harness-log')) ?? '').toContain(`navigateTo:${JSON.stringify(link)}`);

  // Subscribing is its own button too.
  await card.getByRole('button', { name: /Subscribe to r\/CapybaraOnsen/ }).click();
  await expect(card.getByRole('button', { name: /Subscribe/ })).toHaveCount(0);
  expect((await state(request)).subscriptions).toContain('pebble_friend');

  // Journeys: ready, start, progress and an end with a win and a score.
  const after = await state(request);
  expect(eventsOf(after, 'App.Ready').length).toBeGreaterThan(0);
  expect(eventsOf(after, 'Journey.Start').length).toBeGreaterThan(0);
  expect(eventsOf(after, 'Journey.Progress').length).toBeGreaterThan(0);
  const end = eventsOf(after, 'Journey.End')[0];
  expect(end?.detail['complete']).toBe(true);
  expect(end?.detail['game']).toMatchObject({ win: true });

  // Coming back shows the solved board and the same result.
  await page.goto(gameUrl(post, 'alice'));
  await expect(page.getByRole('dialog')).toContainText('Result commented');
});

test('the three hints each cost one and the result counts them', async ({ page, request }) => {
  const post = await dailyPost(request);
  const sol = await solution(request, post);
  await openDaily(page, post, 'carol');
  const hint = page.getByRole('button', { name: /^Hint/ });

  await hint.click();
  await page.getByRole('menuitem', { name: /Which pool\?/ }).click();
  await expect(page.locator('.pool.is-highlighted')).toHaveCount(1);
  await expect(page.locator('.hint-count')).toHaveText('2');

  await hint.click();
  await page.getByRole('menuitem', { name: /Seat a guest/ }).click();
  await expect(page.locator('.seat [data-guest]')).toHaveCount(1);
  await expect(page.locator('.hint-count')).toHaveText('1');

  await hint.click();
  await page.getByRole('menuitem', { name: /Spot a problem/ }).click();
  await expect(page.locator('.hint-count')).toHaveText('0');
  await expect(hint).toBeDisabled();

  // Finish the spring: clear and seat everyone.
  await page.getByRole('button', { name: 'Clear' }).click();
  await solveAll(page, sol, 'tap');
  const card = page.getByRole('dialog');
  await expect(card.locator('.share-line')).toContainText('3 hints');
});

test('undo and clear work', async ({ page, request }) => {
  const post = await dailyPost(request);
  const sol = await solution(request, post);
  await openDaily(page, post, 'alice');
  const [g0, g1] = sol.guests;
  const [s0, s1] = sol.seats;
  if (!g0 || !g1 || s0 === undefined || s1 === undefined) throw new Error('need guests');
  await tapSeat(page, g0, s0);
  await tapSeat(page, g1, s1);
  await expect(page.locator('.seat [data-guest]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.seat [data-guest]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.locator('.seat [data-guest]')).toHaveCount(0);
  const s = await state(request);
  const actions = eventsOf(s, 'Journey.Interaction').map((e) => e.detail['action']);
  expect(actions).toContain('undo');
  expect(actions).toContain('clear');
});
