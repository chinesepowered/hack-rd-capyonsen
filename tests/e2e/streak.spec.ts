import { expect, test } from '@playwright/test';
import { dailyPost, gameUrl, inlineUrl, openDaily, reset, setClock, solution, solveAll, state } from './harness';

test.beforeEach(async ({ request }) => {
  await reset(request);
});

test('a second visit the next day grows the streak and sets the soak flair', async ({ page, request }) => {
  // Day 1
  const day1 = await dailyPost(request);
  await openDaily(page, day1, 'alice');
  await solveAll(page, await solution(request, day1));
  await expect(page.getByRole('dialog')).toContainText('1 day');

  // Day 2 at 00:00 UTC: the scheduler posts #2.
  await setClock(request, '2026-12-09T00:00:05Z');
  const day2 = await dailyPost(request);
  expect(day2).not.toBe(day1);
  const s = await state(request);
  expect(s.posts[0]?.title).toBe('Capybara Onsen #2: Wednesday');

  // The inline view shows the streak before playing.
  await page.goto(inlineUrl(day2, 'alice'));
  await expect(page.locator('.inline-streak')).toContainText('1-day streak');

  await openDaily(page, day2, 'alice');
  await solveAll(page, await solution(request, day2));
  const card = page.getByRole('dialog');
  await expect(card).toContainText('2 days');
  await expect(card.locator('.share-line')).toContainText('2');
  await expect(card).toContainText('2-day soak');
  expect((await state(request)).flairs['pebble_friend']).toBe('♨️ 2-day soak');

  // Yesterday's post stays playable but no longer counts.
  await page.goto(gameUrl(day1, 'bob'));
  const skip = page.getByRole('button', { name: 'Skip' });
  if (await skip.isVisible()) await skip.click();
  await solveAll(page, await solution(request, day1), 'tap');
  await expect(page.getByRole('dialog')).toContainText("Only today's spring counts");
});
