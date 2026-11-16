# Capybara Onsen

<img src="assets/icon.png" alt="A capybara with a yuzu on its head soaking in a steaming hot spring" width="160" align="right" />

Every day the hot spring opens with a new group of capybara guests, each with a fussy wish.
Seat them all so everyone is happy. One puzzle a day, the same for everyone. Regulars earn a
streak flair, and on Sundays the spring is one that a player built.

Capybara Onsen is a daily logic puzzle that runs inside a Reddit post, built on Reddit's
Developer Platform (Devvit Web).

## What it is

- **Who it is for:** anyone who likes a calm, clever puzzle with their morning coffee, and the
  community around a subreddit that wants a daily ritual to talk about.
- **The daily spring:** at 00:00 UTC the app posts "Capybara Onsen #12: Tuesday". Every player
  gets the same spring. Monday is Gentle and each day climbs a step (Easy, Medium, Tricky, Hard)
  to a Fiendish Saturday; Sunday is a spring built by a player.
- **Fair by design:** every daily spring has exactly one solution and can be solved by
  reasoning alone, with no guessing. A built-in solver checks this before a spring is posted.
- **Community springs:** players build their own springs from the same pools, guests and
  wishes, and others play them and give steam puffs. Nothing is typed in free text, so nothing
  needs moderating.
- **Works logged out:** anyone can play. Logging in keeps your streak and puts you on the day's
  leaderboard.

## How to play

1. Open the post and tap **Open the onsen**.
2. Each wish is a short sentence, like "Momo sits next to Kiwi." or "No splashers in the hot
   pool." Tap a wish to light up the guests it is about.
3. Drag a capybara to a seat, or tap a capybara and then a seat. Tap or long-press a capybara to
   see its name, towel, accessory and mood.
4. A wish turns green with a check when it comes true, and gets a dashed red outline if it is
   broken once its guests are seated.
5. When every guest is seated and every wish holds, the capybaras close their eyes and soak.
6. Stuck? There are three hints, each usable once and each costing a little score: **Spot a
   problem**, **Which pool?** and **Seat a guest**. Undo and Clear are always free.

**Seats:** a pool of two is a row of two corner seats; a pool of three has a corner, a middle and
a corner seat; a pool of four is a square with two seats facing two seats "across" the water.
Guests in the same row sit "next to" each other.

**The cast:** sixteen regulars, each with a towel (striped blue, dotted coral, checked yellow or
wavy green), an accessory (a yuzu, a rubber duck, sunglasses, a flower, or none) and a mood
(sleepy, splashy or chatty). Towels always have a pattern, so color is never the only clue.

## After you solve

One result card shows your time, moves, hints, your rank among today's solvers (position and
percentile) and your streak. From there you can:

- **Comment my result**: posts a one-line result such as
  `♨️ Capybara Onsen #12 · 1:42 · no hints · 🔥 5` as a reply under the pinned results comment,
  from your account, only when you press the button. A **See your comment** link then opens it.
- **Subscribe** to the subreddit, as its own separate button.
- See the countdown to tomorrow's spring, play community springs, or build one.

**Streaks** count consecutive days on which you solved that day's own post. Older posts stay
playable but do not count. From a two-day streak the app sets your user flair to
"♨️ 12-day soak" (only if your flair is empty or was set by the app) and clears it when the
streak ends.

## Community springs

Open **Community springs** from the top bar. Pick **Build a spring**:

1. **Pools:** choose one of fifteen pool layouts (five to nine seats).
2. **Guests:** invite five to nine capybaras.
3. **Wishes:** compose wishes from the same lists the daily spring uses, or tap
   **Suggest a wish**. The solver says live whether the spring has no solution, several, or
   exactly one, and how hard it is, and shows one seating that works.
4. **Share:** name it from word lists ("The Sleepy Yuzu Spring") and share it.

Only springs with exactly one solution that can be reasoned out can be shared, three per
player per day. Players who solve a spring can give it one steam puff. Every Sunday the
most-puffed spring that has not been featured becomes the daily post, credited
"Built by u/name", and its builder is thanked in the pinned comment.

## For moderators

- **Install** the app on your subreddit. On install it posts today's spring right away; after
  that a scheduled task posts the new spring every day at 00:00 UTC.
- **Menu items** (subreddit menu, moderators only):
  - *Capybara Onsen: open today's spring now* posts today's spring if it is not up yet, or takes
    you to it.
  - *Capybara Onsen: post a community spring now* posts the most-puffed unused community spring
    as an extra post (it does not count toward streaks).
- **Flair:** for the streak flair to show, user flair must be enabled in your subreddit and the
  app account needs permission to manage flair. Without it the game works the same and keeps the
  streak in the app.
- **Data:** the app stores puzzles, per-post results and leaderboards, streaks, and community
  springs in its own Redis space for your subreddit. Per-player data expires 30 days after the
  player's last activity. Deleting a post deletes its stored data.

---

## For developers

The rest of this file is about running and changing the code.

### Requirements

- Node 24 (see `.nvmrc`) and pnpm 10.
- `pnpm install`

### Run it locally: the harness

You cannot log in to Reddit from automation, so the project ships a local harness:

```bash
pnpm harness
```

Then open http://127.0.0.1:7474/. The harness:

- serves the real client entry points (`src/client/splash.html` and `game.html`) with
  `@devvit/web/client` swapped for a stand-in that reads a fake post and user from the URL
  (`?post=t3_...&user=alice|bob|carol|keeper|anon&mode=inline|expanded`);
- runs the real Hono server routes against an in-memory Redis (only the commands the app uses),
  a fake Reddit API (posts, comments, flair, subscriptions) and a per-request context;
- fakes the clock with `@sinonjs/fake-timers` so you can jump to the next day;
- has a control panel: switch players or log out, run the midnight scheduler, use the moderator
  menu items, seed community springs, move the clock, and watch Journeys events, comments and
  flair changes.

Set `HARNESS_NOW=2026-12-12T09:00:00Z` to start on a given day and `PORT` to change the port.

### Tests and checks

```bash
pnpm check
```

runs the type check, ESLint (with no type casts allowed), a text check (no em dashes, nothing
that looks like an API key), the unit tests and the production build. Separately:

```bash
pnpm test:e2e
```

starts the harness on port 7475 and runs the Playwright suite at 390x844 and 1280x800.

- **Unit tests** (`tests/unit`, Vitest): the solver against brute force on random springs,
  mirror-image counting, live wish status, the difficulty rating, the generator's guarantees
  over several weeks, hints, scoring, streaks across the new year, and input validation.
- **End-to-end tests** (`tests/e2e`, Playwright): the first-visit tutorial, a full daily solve,
  hints, undo and clear, the result card (comment and subscribe), a second visit the next day
  (streak and flair), building, sharing, solving and puffing a community spring, the Sunday
  feature, the inline view, logged-out play and login, fitting the viewport with 44 px targets
  (also on the busiest Saturday and on a shorter phone, where only the wish list may scroll),
  keyboard play and reduced motion.

### Architecture

```
src/shared   game rules shared by client and server (pure TypeScript)
  cast.ts        the sixteen capybaras and their traits
  layout.ts      pools, seats, next-to / across geometry, layout presets
  wishes.ts      wish types, sentences, live status, validation
  solver.ts      constraint solver: uniqueness up to mirror images, difficulty rating
  generator.ts   seeded daily generator and weekday difficulty plans
  hints.ts       the three hints
  scoring.ts     score, rank key, share line, streaks, flair text
src/server   Hono app (app.ts) served by index.ts on Devvit
  routes/api.ts        /api/init, start, hint, solve, migrate, comment, subscribe
  routes/springs.ts    /api/springs (list, detail, submit, puff, solve)
  routes/telemetry.ts  /api/telemetry/journey/* for Devvit Journeys
  routes/internal.ts   scheduler, moderator menu items, install and post-delete triggers
  core/                Redis keys and storage, posts, flair, community springs, gameplay
src/client   React 19 + Tailwind 4
  splash.html    inline feed view (light, tap-only)
  game.html      expanded view: tutorial, daily spring, community springs, builder
  art/           capybaras, pools and icons drawn in SVG
  game/          board (drag and tap), wishes, result card, sizing
  lib/           API calls, Web Audio sounds, Journeys, storage
harness      local stand-in for Reddit (see above), plus stage pages for the video
tests        unit and end-to-end tests
```

**The solver.** Guests are variables, seats are values, and each wish becomes a bitmask
constraint. Mirror images inside a pool (a row read backwards, the four flips of a square pool)
change no wish, so solutions are counted up to those symmetries, and the search only tries one
seat per symmetry orbit. The difficulty rater solves like a person: it applies the easiest
technique that makes progress (direct wishes, pair wishes, group and pool capacity reasoning,
"these two guests share these two seats", then one-step what-if), adds that technique's weight,
and repeats. A spring is fair when this finishes without guessing.

**The daily post.** `devvit.json` schedules `/internal/scheduler/daily-post` at `0 0 * * *`.
The handler takes a lock in Redis, builds the spring from a seed derived from the date
(`capybara-onsen:2026-12-08`), or on Sundays picks the most-puffed unused community spring,
creates the post with `reddit.submitCustomPost`, stores the puzzle and its solution under the
post id (so old posts keep their spring), and pins a results comment that score comments reply
to. The generator picks a layout, guests and a secret seating, then repeatedly asks the solver
for another seating that also fits the wishes so far and adds a true wish that rules it out,
then drops wishes that are no longer needed and rates the result against the weekday's band.

**Scores and streaks.** The server times each solve (capped by the time since the player
started), ranks by fewest hints and then fastest time in a sorted set, and only counts a solve
toward the streak if the post is that day's own daily post.

**Journeys.** The client fires `App.Ready`, `Journey.Start` on the first committed move,
`Journey.Progress` as guests are seated, `Journey.Interaction` for hints, undo and clear, and
`Journey.End` with `complete` and `game { win, score }`.

### Demo video and stills

`demo/video.mp4` (1:24) and `docs/screenshots/` are recorded from the harness. With the
harness running on port 7474:

```bash
pnpm demo:tts
```

```bash
pnpm demo:sfx
```

```bash
pnpm demo:record
```

```bash
pnpm demo:assemble
```

```bash
pnpm demo:stills
```

`demo:tts` renders the narration in `demo/narration.json` with ElevenLabs voice Jessica
(`ELEVENLABS_API_KEY` in a git-ignored `.env`), caches clips and refuses to pass 6,000
characters. `demo:record` drives a 1920x1080 stage page with a phone frame through the whole
game; `demo:assemble` encodes 30 fps H.264 and mixes the narration with the game's own sounds.

### Deploying (project owner)

These need a Reddit login and are never run by automation:

```bash
pnpm devvit:login
```

```bash
pnpm devvit:upload
```

```bash
pnpm devvit:playtest
```

See `docs/needs-user.md` for the remaining steps that need the owner.

### More

- `docs/build-log.md`: decisions and problems
- `docs/needs-user.md`: what needs the owner or a Reddit login
- `docs/feedback.md`: Devvit friction log
- `docs/devpost.md`: the Devpost submission text
- `docs/CREDITS.md`: fonts, libraries and licenses
