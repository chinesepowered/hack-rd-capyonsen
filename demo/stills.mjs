// Takes the six Devpost stills from the harness stage (1920x1080 PNG):
// feed, tutorial, puzzle in progress, solved, result card, spring builder.
// Needs the harness running on port 7474. Usage: node demo/stills.mjs

import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', 'package.json'));
const { chromium } = require('@playwright/test');
const BASE = process.env.BASE ?? 'http://127.0.0.1:7474';
const out = join(here, '..', 'docs', 'screenshots');
mkdirSync(out, { recursive: true });

async function call(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

await call('/__harness/reset', {});
await call(`/__harness/clock?set=${encodeURIComponent('2026-12-08T08:40:00Z')}`, {});
await call('/__harness/seed-springs', { count: 4 });
await call('/__harness/set-day-counter', { value: 11 });
await call('/__harness/scheduler', {});
const post = (await call('/__harness/state')).posts[0];
await call('/__harness/seed-solvers', { postId: post.id, count: 47 });
await call('/__harness/seed-streak', { user: 'alice', streak: 4 });
const dump = await call('/__harness/redis');
const puzzle = JSON.parse(dump[`co:post:${post.id}`].puzzle);
const solution = JSON.parse(dump[`co:post:${post.id}`].solution);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(`${BASE}/harness/stage/stage.html`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const game = page.frameLocator('#game');
const inline = page.frameLocator('#inline');

async function caption(kicker, text) {
  await page.evaluate(([k, t]) => window.stage.caption(k, t), [kicker, text]);
  await page.waitForTimeout(500);
}
async function open(user, mode) {
  await page.evaluate(([id, title, who]) => window.stage.setPost(id, title, who), [post.id, post.title, user]);
  if (mode === 'feed') {
    await page.evaluate(() => window.stage.feed());
    await inline.locator('.inline-stats strong').first().waitFor();
  } else {
    await page.evaluate(() => window.stage.expand());
    await game.locator('.wishes').waitFor();
  }
  await page.waitForTimeout(900);
}
async function shot(name) {
  await page.evaluate(() => window.stage.hideFinger());
  await page.screenshot({ path: join(out, name) });
  console.log('saved', name);
}
async function seat(i) {
  await game.locator(`[data-guest="${puzzle.guests[i]}"]`).click();
  await game.locator(`[data-seat="${solution[i]}"]`).click();
  await page.waitForTimeout(250);
}

await open('alice', 'feed');
await caption('In the feed', 'Today’s pools and guests, the day number, solvers so far and your streak.');
await shot('01-feed.png');

await open('carol', 'game');
await game.locator('[data-guest="pip"]').click();
await page.waitForTimeout(300);
await caption('First visit', 'A three-guest spring teaches the game in under thirty seconds.');
await shot('02-tutorial.png');

await open('alice', 'game');
await seat(0);
await seat(1);
await seat(2);
await game.locator('.wish').nth(4).click();
await page.waitForTimeout(500);
await caption('Seat the guests', 'Wishes light up as they come true. Tap a wish to see who it is about.');
await shot('03-puzzle.png');

await game.locator('.wish').nth(4).click();
for (let i = 3; i < puzzle.guests.length; i++) await seat(i);
await game.getByRole('dialog').waitFor();
await page.waitForTimeout(1200);
await caption('Everyone is happy', 'One result card: time, moves, hints, rank, streak, and a comment button.');
await shot('05-result.png');

await game.getByRole('button', { name: 'See the onsen' }).click();
await page.waitForTimeout(700);
await caption('Solved', 'Every capybara closes its eyes and soaks.');
await shot('04-solved.png');

try {
  await game.getByRole('button', { name: 'Community springs' }).first().click();
  await game.locator('.springs').waitFor();
  await game.locator('.springs-tools').getByRole('button', { name: 'Build a spring' }).click();
  await game.locator('.layout-card').first().waitFor();
} catch (error) {
  await page.screenshot({ path: join(here, 'work', 'stills-failure.png') });
  throw error;
}
await game.getByRole('button', { name: 'hot pool with 4 seats, warm pool with 3 seats', exact: true }).click();
await game.getByRole('button', { name: 'Next: guests' }).click();
for (const name of ['Momo', 'Tofu', 'Plum', 'Clover', 'Biscuit', 'Nori']) {
  await game.getByRole('button', { name, exact: true }).click();
}
await game.getByRole('button', { name: 'Next: wishes' }).click();
const verdict = game.locator('.verdict');
for (let i = 0; i < 9; i++) {
  if ((await verdict.textContent())?.includes('Exactly one way!')) break;
  await game.getByRole('button', { name: 'Suggest a wish' }).click();
  await page.waitForTimeout(250);
}
await game.locator('.builder').evaluate((el) => el.scrollTo(0, 0));
await page.waitForTimeout(400);
await caption('Build a spring', 'The solver says live whether there is no answer, several, or exactly one.');
await shot('06-builder.png');

await browser.close();
