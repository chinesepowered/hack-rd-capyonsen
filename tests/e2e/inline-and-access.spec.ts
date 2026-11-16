import { expect, test } from '@playwright/test';
import { dailyPost, gameUrl, inlineUrl, openDaily, reset, setClock, solution, solveAll, state } from './harness';

test.beforeEach(async ({ request }) => {
  await reset(request);
});

test('the inline view is light, fits its frame, and opens the onsen', async ({ page, request }) => {
  const post = await dailyPost(request);
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 390, height: 512 });
  await page.goto(inlineUrl(post, 'alice'));
  await expect(page.getByRole('heading', { name: 'Capybara Onsen' })).toBeVisible();
  await expect(page.locator('.inline-title')).toContainText('#1');
  await expect(page.locator('.inline-stats')).toContainText('0 soaked so far');
  // Today's guests wait on the deck beside the pools.
  const waiting = await page.locator('.deck [data-guest]').count();
  expect(waiting).toBeGreaterThanOrEqual(5);
  // No scrolling inside the post, and nothing blocks feed scrolling.
  const fits = await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1);
  expect(fits).toBe(true);
  const touchAction = await page.evaluate(() => getComputedStyle(document.querySelector('.inline') ?? document.body).touchAction);
  expect(touchAction).toBe('pan-y');
  await page.getByRole('button', { name: 'Open the onsen' }).click();
  await expect(page).toHaveURL(/game\.html/);
  await expect(page.locator('.coach, .wishes').first()).toBeVisible();
});

test('logged-out players can play, then keep the result after logging in', async ({ page, request }) => {
  const post = await dailyPost(request);
  await page.goto(inlineUrl(post, 'anon'));
  await expect(page.locator('.inline-stats')).toContainText('Playable without an account');
  await openDaily(page, post, 'anon');
  await solveAll(page, await solution(request, post));
  const card = page.getByRole('dialog');
  await expect(card).toContainText('Log in to keep your streak');
  await expect(card).toContainText('Would be 1st');
  await card.getByRole('button', { name: 'Log in to keep your streak' }).click();
  // The harness login prompt reloads the page as a logged-in player.
  await expect(page).toHaveURL(/user=alice/);
  await expect(page.getByRole('dialog')).toContainText('1st of 1');
  await expect(page.getByRole('dialog')).toContainText('1 day');
  const s = await state(request);
  expect(s.events.some((e) => e.kind === 'post.created')).toBe(true);
});

test('Saturday fits the viewport with no scrolling and 44px targets', async ({ page, request }) => {
  await setClock(request, '2026-12-12T09:00:00Z');
  const post = await dailyPost(request);
  await openDaily(page, post, 'alice');
  const scroll = await page.evaluate(() => {
    const el = document.querySelector('.app');
    return { doc: document.documentElement.scrollHeight - window.innerHeight, app: el ? el.scrollHeight - el.clientHeight : 0 };
  });
  expect(scroll.doc).toBeLessThanOrEqual(1);
  expect(scroll.app).toBeLessThanOrEqual(1);
  const sizes = await page.locator('.token, .seat-empty, .ctl, .icon-btn').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return Math.min(r.width, r.height);
    })
  );
  expect(sizes.length).toBeGreaterThan(10);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(43.5);
});

test('keyboard players can seat guests', async ({ page, request }) => {
  const post = await dailyPost(request);
  const sol = await solution(request, post);
  await openDaily(page, post, 'alice');
  const guest = sol.guests[0];
  const seat = sol.seats[0];
  if (!guest || seat === undefined) throw new Error('need a guest');
  await page.locator(`[data-guest="${guest}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(`[data-guest="${guest}"]`)).toHaveAttribute('aria-pressed', 'true');
  await page.locator(`[data-seat="${seat}"] button`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(`[data-seat="${seat}"] [data-guest="${guest}"]`)).toBeVisible();
});

test('reduced motion and sound default off', async ({ page, request }) => {
  const post = await dailyPost(request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(gameUrl(post, 'alice'));
  await expect(page.getByRole('button', { name: 'Sound off' })).toBeVisible();
  await page.getByRole('button', { name: 'Sound off' }).click();
  await expect(page.getByRole('button', { name: 'Sound on' })).toBeVisible();
});
