import { expect, test } from '@playwright/test';
import { dailyPost, openDaily, reset, solveAll, springSolution, state } from './harness';

test.beforeEach(async ({ request }) => {
  await reset(request);
});

test('build a spring, share it, and another player solves and puffs it', async ({ page, request }) => {
  const post = await dailyPost(request);
  await openDaily(page, post, 'carol');
  await page.getByRole('button', { name: 'Community springs' }).click();
  await expect(page.getByText('No community springs yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Build the first one' }).click();

  // Pools: hot 3 + little 2.
  await page.getByRole('button', { name: 'hot pool with 3 seats, little pool with 2 seats' }).click();
  await page.getByRole('button', { name: 'Next: guests' }).click();
  for (const name of ['Momo', 'Kiwi', 'Pip', 'Yuzu', 'Mochi']) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Next: wishes' }).click();

  // Compose one wish by hand, then let the helper suggest the rest.
  const composer = page.locator('.composer');
  await composer.getByLabel('Wish').selectOption('inPool');
  await composer.getByLabel('Guest').selectOption('pip');
  await composer.getByLabel('Pool').selectOption('little');
  await expect(page.locator('.composer-preview')).toHaveText('Pip soaks in the little pool.');
  await page.getByRole('button', { name: 'Add wish' }).click();
  const verdict = page.locator('.verdict');
  for (let i = 0; i < 8; i++) {
    if ((await verdict.textContent())?.includes('Exactly one way!')) break;
    await page.getByRole('button', { name: 'Suggest a wish' }).click();
  }
  await expect(verdict).toContainText('Exactly one way!');
  await page.getByRole('button', { name: 'Next: name and share' }).click();
  await page.getByLabel('First word').selectOption({ label: 'Sleepy' });
  await page.getByLabel('Second word').selectOption({ label: 'Yuzu' });
  await expect(page.locator('.spring-name')).toHaveText('The Sleepy Yuzu Spring');
  await page.getByRole('button', { name: 'Share to Community springs' }).click();
  await expect(page.locator('.spring-card')).toContainText('The Sleepy Yuzu Spring');
  await expect(page.locator('.spring-card')).toContainText('by u/warm_towel');

  // The builder cannot puff their own spring.
  await page.locator('.spring-card').first().click();
  await expect(page.locator('.bar h1')).toHaveText('The Sleepy Yuzu Spring');
  const sol = await springSolution(request, 's1');
  await solveAll(page, sol, 'tap');
  await expect(page.getByRole('dialog')).toContainText('This is your spring');

  // Another player plays it, solves it and gives a steam puff.
  await openDaily(page, post, 'bob');
  await page.getByRole('button', { name: 'Community springs' }).click();
  await page.locator('.spring-card').first().click();
  await expect(page.locator('.bar h1')).toHaveText('The Sleepy Yuzu Spring');
  await solveAll(page, sol, 'mixed');
  const card = page.getByRole('dialog');
  await expect(card).toContainText('The Sleepy Yuzu Spring is full of happy guests!');
  await card.getByRole('button', { name: /Give a steam puff \(0\)/ }).click();
  await expect(card.getByRole('button', { name: /Puffed \(1\)/ })).toBeVisible();
  await card.getByRole('button', { name: 'More community springs' }).click();
  await expect(page.locator('.spring-card').first()).toContainText('Soaked');
  await expect(page.getByLabel('1 steam puffs')).toBeVisible();
});

test('the builder refuses springs with no solution or several', async ({ page, request }) => {
  const post = await dailyPost(request);
  await openDaily(page, post, 'carol');
  await page.getByRole('button', { name: 'Community springs' }).click();
  await page.getByRole('button', { name: 'Build a spring' }).click();
  await page.getByRole('button', { name: 'hot pool with 3 seats, little pool with 2 seats' }).click();
  await page.getByRole('button', { name: 'Next: guests' }).click();
  for (const name of ['Momo', 'Kiwi', 'Pip', 'Yuzu', 'Mochi']) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Next: wishes' }).click();
  const composer = page.locator('.composer');
  await composer.getByLabel('Wish').selectOption('inPool');
  await composer.getByLabel('Guest').selectOption('pip');
  await composer.getByLabel('Pool').selectOption('little');
  await page.getByRole('button', { name: 'Add wish' }).click();
  await expect(page.locator('.verdict')).toContainText('Several ways');
  await expect(page.getByRole('button', { name: 'Next: name and share' })).toBeDisabled();
  await composer.getByLabel('Wish').selectOption('notInPool');
  await composer.getByLabel('Guest').selectOption('pip');
  await composer.getByLabel('Pool').selectOption('little');
  await page.getByRole('button', { name: 'Add wish' }).click();
  await expect(page.locator('.verdict')).toContainText('No way to seat everyone');
});

test('moderator menu posts a community spring with credit', async ({ request }) => {
  await dailyPost(request);
  await request.post('/__harness/seed-springs', { data: { count: 2 } });
  await request.post('/__harness/menu/post-community', { data: {} });
  const s = await state(request);
  expect(s.posts[0]?.title).toMatch(/^Community spring: The .+ Spring$/);
  const sticky = s.comments.find((c) => c.postId === s.posts[0]?.id && c.stickied);
  expect(sticky?.text).toMatch(/was built by u\//);
});

test('on Sunday the most puffed spring becomes the daily post', async ({ request }) => {
  await request.post('/__harness/seed-springs', { data: { count: 3 } });
  await request.post(`/__harness/clock?set=${encodeURIComponent('2026-12-13T00:00:05Z')}`, { data: {} });
  const post = await dailyPost(request);
  const s = await state(request);
  expect(s.posts[0]?.id).toBe(post);
  expect(s.posts[0]?.title).toMatch(/^Capybara Onsen #1: Sunday, The .+ Spring$/);
});
