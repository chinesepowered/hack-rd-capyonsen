import { expect, test, type Page } from '@playwright/test';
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

/** Checks that play fits: no page scrolling, the board never runs into the wishes, 44 px targets. */
async function expectFits(page: Page, wishListMayScroll: boolean): Promise<void> {
  const m = await page.evaluate(() => {
    const app = document.querySelector('.app');
    const area = document.querySelector('.board-area')?.getBoundingClientRect();
    const board = document.querySelector('.board')?.getBoundingClientRect();
    const side = document.querySelector('.side')?.getBoundingClientRect();
    const list = document.querySelector('.wish-list');
    const wide = document.querySelector('.play.is-wide') !== null;
    return {
      doc: document.documentElement.scrollHeight - window.innerHeight,
      app: app ? app.scrollHeight - app.clientHeight : 0,
      boardPastArea: board && area ? board.bottom - area.bottom : 0,
      sideOverArea: !wide && side && area ? area.bottom - side.top : 0,
      listScroll: list ? list.scrollHeight - list.clientHeight : 0,
      sizes: [...document.querySelectorAll('.token, .seat-empty, .ctl, .icon-btn, .wish')].map((el) => {
        const r = el.getBoundingClientRect();
        return Math.min(r.width, r.height);
      }),
    };
  });
  expect(m.doc).toBeLessThanOrEqual(1);
  expect(m.app).toBeLessThanOrEqual(1);
  expect(m.boardPastArea).toBeLessThanOrEqual(1);
  expect(m.sideOverArea).toBeLessThanOrEqual(0);
  if (!wishListMayScroll) expect(m.listScroll).toBeLessThanOrEqual(1);
  expect(m.sizes.length).toBeGreaterThan(10);
  for (const size of m.sizes) expect(size).toBeGreaterThanOrEqual(43.5);
}

test('Saturday fits the viewport with no scrolling and 44px targets', async ({ page, request }) => {
  await setClock(request, '2026-12-12T09:00:00Z');
  const post = await dailyPost(request);
  await openDaily(page, post, 'alice');
  await expectFits(page, false);
});

test('the busiest Saturday, nine guests and nine wishes, fits too', async ({ page, request }) => {
  await setClock(request, '2026-12-05T09:00:00Z');
  const post = await dailyPost(request);
  await openDaily(page, post, 'alice');
  await expect(page.locator('.wish')).toHaveCount(9);
  await expect(page.locator('.deck [data-guest]')).toHaveCount(9);
  await expectFits(page, false);
});

test('on a shorter phone only the wish list scrolls and nothing overlaps', async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone sizes only');
  await page.setViewportSize({ width: 390, height: 700 });
  await setClock(request, '2026-12-05T09:00:00Z');
  const post = await dailyPost(request);
  await openDaily(page, post, 'alice');
  await expectFits(page, true);
  const last = page.locator('.wish').last();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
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
