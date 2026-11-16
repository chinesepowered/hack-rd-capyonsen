// Records the demo from the local harness: a 1920x1080 stage with a phone
// showing the post. Frames come from the Chrome screencast with timestamps;
// the timeline (scene starts and sound effects) is saved for assemble.mjs.
//
// Needs the harness running: PORT=7474 node harness/start.ts
// Usage: node demo/record.mjs

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', 'package.json'));
const { chromium } = require('@playwright/test');
const BASE = process.env.BASE ?? 'http://127.0.0.1:7474';
const work = join(here, 'work');
const framesDir = join(work, 'frames');
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

const narration = JSON.parse(readFileSync(join(here, 'narration.json'), 'utf8'));
function clipPath(scene) {
  const hash = createHash('sha256').update(`${narration.voiceId}|${narration.model}|${scene.text}`).digest('hex').slice(0, 16);
  return join(work, 'tts', `${scene.id}.${hash}.mp3`);
}
function seconds(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
}
const scenes = narration.scenes.map((s) => ({ ...s, clip: clipPath(s), length: seconds(clipPath(s)) }));
const sceneById = Object.fromEntries(scenes.map((s) => [s.id, s]));

async function call(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

// ---------------------------------------------------------------- harness setup
await call('/__harness/reset', {});
await call(`/__harness/clock?set=${encodeURIComponent('2026-12-13T00:00:05Z')}`, {});
await call('/__harness/seed-springs', { count: 4 });
await call('/__harness/set-day-counter', { value: 16 });
await call('/__harness/scheduler', {});
const sunday = (await call('/__harness/state')).posts[0];
await call(`/__harness/clock?set=${encodeURIComponent('2026-12-08T08:40:00Z')}`, {});
await call('/__harness/set-day-counter', { value: 11 });
await call('/__harness/scheduler', {});
const tuesday = (await call('/__harness/state')).posts[0];
await call('/__harness/seed-solvers', { postId: tuesday.id, count: 47 });
await call('/__harness/seed-streak', { user: 'alice', streak: 4 });
const dump = await call('/__harness/redis');
const stored = dump[`co:post:${tuesday.id}`];
const puzzle = JSON.parse(stored.puzzle);
const solution = JSON.parse(stored.solution);
console.log('Tuesday:', tuesday.title, puzzle.guests.join(','), 'Sunday:', sunday.title);

// ---------------------------------------------------------------- browser
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await context.newPage();
// The first load can trigger a Vite dependency reload, so retry until the post shows.
for (let attempt = 0; ; attempt++) {
  await page.goto(`${BASE}/harness/stage/stage.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.evaluate(([id, title]) => window.stage.setPost(id, title, 'carol'), [tuesday.id, tuesday.title]);
  await page.evaluate(() => window.stage.feed());
  try {
    await page.frameLocator('#inline').getByRole('button', { name: 'Open the onsen' }).waitFor({ timeout: 15000 });
    break;
  } catch (error) {
    if (attempt >= 2) throw error;
  }
}
await page.waitForTimeout(800);

const timeline = { scenes: [], sfx: [] };
const frames = [];
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const name = `f${String(frames.length).padStart(6, '0')}.jpg`;
  frames.push({ name, t: metadata.timestamp });
  writeFileSync(join(framesDir, name), Buffer.from(data, 'base64'));
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await page.waitForTimeout(300);

const now = () => Date.now() / 1000;
const wait = (ms) => page.waitForTimeout(ms);
const inline = page.frameLocator('#inline');
const game = page.frameLocator('#game');

async function scene(id, run) {
  const s = sceneById[id];
  await page.evaluate(([k, c]) => window.stage.caption(k, c), [s.kicker, s.caption]);
  const start = now();
  timeline.scenes.push({ id, start, clip: s.clip, length: s.length });
  await run();
  const minimum = s.length + 0.9;
  const elapsed = now() - start;
  if (elapsed < minimum) await wait((minimum - elapsed) * 1000);
}

async function finger(x, y, down) {
  await page.evaluate(([fx, fy, d]) => window.stage.finger(fx, fy, d), [x, y, down]);
}

async function center(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await wait(160);
  const box = await locator.boundingBox();
  if (!box) throw new Error('element not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function tap(locator, sfx) {
  const { x, y } = await center(locator);
  await finger(x, y, false);
  await page.mouse.move(x, y, { steps: 4 });
  await wait(170);
  await finger(x, y, true);
  await page.mouse.down();
  await wait(70);
  await page.mouse.up();
  if (sfx) timeline.sfx.push({ t: now(), sound: sfx });
  await finger(x, y, false);
  await wait(120);
  await page.evaluate(() => window.stage.hideFinger());
}

async function drag(from, to, sfx = 'plop') {
  const a = await center(from);
  const b = await center(to);
  await finger(a.x, a.y, false);
  await page.mouse.move(a.x, a.y, { steps: 6 });
  await wait(220);
  await finger(a.x, a.y, true);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 40;
    await page.mouse.move(x, y);
    await finger(x, y, true);
    await wait(18);
  }
  await page.mouse.up();
  timeline.sfx.push({ t: now(), sound: sfx });
  await finger(b.x, b.y, false);
  await wait(200);
  await page.evaluate(() => window.stage.hideFinger());
}

async function seatGuest(i, how) {
  const guest = puzzle.guests[i];
  const seat = solution[i];
  const token = game.locator(`[data-guest="${guest}"]`);
  const target = game.locator(`[data-seat="${seat}"]`);
  if (how === 'drag') {
    await drag(token, target);
  } else {
    await tap(token);
    await wait(250);
    await tap(target, i % 2 ? 'plop-high' : 'plop');
  }
  await wait(300);
}

async function switchUser(user) {
  await page.evaluate(() => window.stage.cover(true));
  await wait(380);
  await page.evaluate(([id, title, who]) => window.stage.setPost(id, title, who), [tuesday.id, tuesday.title, user]);
  await page.evaluate(() => window.stage.expand());
  await game.locator('.wishes').waitFor();
  await wait(500);
  await page.evaluate(() => window.stage.cover(false));
  await wait(350);
}

// ---------------------------------------------------------------- scenes
async function runScenes() {
await scene('01-feed', async () => {
  await wait(5000);
  await tap(inline.getByRole('button', { name: 'Open the onsen' }));
});

await scene('02-tutorial', async () => {
  await game.locator('.coach').waitFor();
  await wait(900);
  await drag(game.locator('[data-guest="pip"]'), game.locator('[data-seat="0"]'));
  await wait(600);
  await tap(game.locator('[data-guest="momo"]'));
  await wait(250);
  await tap(game.locator('[data-seat="2"]'), 'plop');
  await wait(300);
  await drag(game.locator('[data-guest="kiwi"]'), game.locator('[data-seat="3"]'), 'plop-high');
  timeline.sfx.push({ t: now() + 0.1, sound: 'chime' });
  await wait(1300);
});

await scene('03-play', async () => {
  await switchUser('alice');
  await tap(game.locator('.wish').nth(0));
  await wait(1300);
  await tap(game.locator('.wish').nth(0));
  await wait(300);
  await seatGuest(0, 'tap');
  await seatGuest(1, 'drag');
  await seatGuest(2, 'drag');
});

await scene('04-hint', async () => {
  await tap(game.getByRole('button', { name: /^Hint/ }));
  await wait(3200);
  await tap(game.getByRole('button', { name: /^Hint/ }));
  await wait(300);
});

await scene('05-result', async () => {
  for (let i = 3; i < puzzle.guests.length; i++) await seatGuest(i, i % 2 ? 'drag' : 'tap');
  timeline.sfx.push({ t: now() + 0.05, sound: 'chime' });
  await game.getByRole('dialog').waitFor();
  await wait(1200);
});

await scene('06-build', async () => {
  await tap(game.getByRole('button', { name: 'Build a spring' }));
  await wait(450);
  await tap(game.getByRole('button', { name: 'hot pool with 3 seats, little pool with 2 seats' }));
  await wait(300);
  await tap(game.getByRole('button', { name: 'Next: guests' }));
  for (const name of ['Plum', 'Biscuit', 'Clover', 'Poppy', 'Juniper']) {
    await tap(game.getByRole('button', { name, exact: true }));
    await wait(40);
  }
  await tap(game.getByRole('button', { name: 'Next: wishes' }));
  await wait(400);
  const verdict = game.locator('.verdict');
  for (let i = 0; i < 9; i++) {
    if ((await verdict.textContent())?.includes('Exactly one way!')) break;
    await tap(game.getByRole('button', { name: 'Suggest a wish' }), 'plop');
    await wait(320);
  }
  await wait(700);
});

await scene('07-springs', async () => {
  await tap(game.getByRole('button', { name: 'Next: name and share' }));
  await wait(350);
  await tap(game.getByRole('button', { name: /Shuffle/ }));
  await wait(450);
  await tap(game.getByRole('button', { name: 'Share to Community springs' }), 'puff');
  await wait(2000);
  await page.evaluate(() => window.stage.cover(true));
  await wait(380);
  await page.evaluate(([id, title]) => window.stage.setPost(id, title, 'alice'), [sunday.id, sunday.title]);
  await page.evaluate(() => window.stage.feed());
  await inline.getByRole('button', { name: 'Open the onsen' }).waitFor();
  await wait(400);
  await page.evaluate(() => window.stage.cover(false));
  await wait(2200);
});

await scene('08-close', async () => {
  await page.evaluate(() => window.stage.cover(true));
  await wait(380);
  await page.evaluate(([id, title]) => window.stage.setPost(id, title, 'alice'), [tuesday.id, tuesday.title]);
  await page.evaluate(() => window.stage.feed());
  await inline.getByRole('button', { name: 'Open the onsen' }).waitFor();
  await wait(400);
  await page.evaluate(() => window.stage.cover(false));
  await wait(2600);
});

}

try {
  await runScenes();
} catch (error) {
  await page.screenshot({ path: join(work, 'failure.png') });
  console.error(error);
  await browser.close();
  process.exit(1);
}

await wait(600);
await cdp.send('Page.stopScreencast');
await wait(400);
const end = now();
writeFileSync(join(work, 'timeline.json'), JSON.stringify({ frames, end, ...timeline }, null, 2));
console.log(`Recorded ${frames.length} frames over ${(end - frames[0].t).toFixed(1)}s`);
await browser.close();
