# Capybara Onsen

<img src="assets/icon.png" alt="A capybara with a yuzu on its head soaking in a steaming hot spring" width="160" align="right" />

**A cozy daily logic puzzle inside a Reddit post: seat the capybara guests at the hot spring so every fussy wish comes true.**

Every day at 00:00 UTC Capybara Onsen posts a new spring to its subreddit, the same puzzle for everyone, climbing from a Gentle Monday to a Fiendish Saturday. Each spring is checked by a built-in solver to have exactly one answer that can be reasoned out without guessing, so every solve feels fair. Solvers get a result card with their time, rank and streak, post it to the pinned results thread in one tap, and earn a "♨️ 12-day soak" flair. On Sundays the daily spring is one a player built and the community voted up, credited "Built by u/name".

**Play it:** [r/CapybaraOnsen](https://www.reddit.com/r/CapybaraOnsen/) ([spring #1](https://www.reddit.com/r/CapybaraOnsen/comments/1y9apjs/capybara_onsen_1_monday/)) · **Watch it:** [84-second video](https://youtu.be/PL5i9OUZe3E) · **App:** [developers.reddit.com/apps/capybara-onsen](https://developers.reddit.com/apps/capybara-onsen)

![Solving a spring: capybaras seated in the hot pool and little pool, with every wish turned green](docs/screenshots/04-solved.png)

## The problem and our solution

**The problem.** A subreddit needs a reason to come back every day, and most daily games are either word games that have been done many times or puzzles that end in guessing when the clues run out. Guessing makes a bad day's score feel like luck, which kills the conversation in the comments and the streak that brings people back.

**Our solution.** Capybara Onsen is a seating puzzle made for a Reddit post: one screen, a handful of guests, and wishes in plain words like "Momo sits next to Kiwi." or "No splashers in the hot pool." A constraint solver guarantees every daily spring has one solution, and a difficulty rater that solves like a person (it only uses deductions, never trial and error) sets each weekday's level. The game lives on Reddit's own surfaces: the daily post comes from the scheduler, results go into a pinned comment thread, streaks show as user flair, and players build next Sunday's spring themselves.

## How to play

1. Open the post and tap **Open the onsen**. First-timers get a thirty-second, three-guest tutorial.
2. Drag a capybara to a seat, or tap a capybara and then a seat. Tap a wish to light up the guests it is about.
3. A wish turns green with a check when it comes true and gets a dashed outline when it is broken.
4. When every guest is seated and every wish holds, the capybaras close their eyes and soak.
5. Three hints (**Spot a problem**, **Which pool?**, **Seat a guest**) each cost a little score. Undo and Clear are free.

Sixteen regular guests each have a towel (striped, dotted, checked or wavy, so color is never the only clue), an accessory and a mood. Fifteen pool layouts seat five to nine guests in pools of two, three and four seats, with "next to" and "across the water" positions.

## Reddit Developer Platform features

| Feature | What it does in Capybara Onsen |
| --- | --- |
| Devvit Web with the React template (Vite, Hono, React 19, Tailwind 4) | The whole app: a Hono server and two web views built from Reddit's official template |
| Inline and expanded entry points (`requestExpandedMode`) | A light, tap-only spring preview in the feed, and the full game in expanded mode |
| Custom posts (`submitCustomPost`, text fallback, entry styles) | One post per day, titled "Capybara Onsen #12: Tuesday", with readable text on old Reddit and a warm loading background |
| Scheduler (cron task at 00:00 UTC) | Generates and posts the daily spring, or picks the community's Sunday spring |
| Redis (hashes, sorted sets, expiry) | Puzzles and solutions per post, per-day leaderboards, streaks, community springs and steam puffs |
| App comments (`submitComment`, `distinguish`) | The pinned "Soak results go in the replies" comment on every daily post |
| User actions (`SUBMIT_COMMENT`, `SUBSCRIBE_TO_SUBREDDIT`) | "Comment my result" posts a one-line result from the player's account; "Subscribe" joins the subreddit; both only when pressed |
| User flair (`setUserFlair`, `removeUserFlair`) | A "♨️ N-day soak" streak flair that the app sets and clears |
| Menu items | Two moderator tools: open today's spring now, and post a community spring now |
| Triggers (`onAppInstall`, `onPostDelete`) | The first spring is posted on install; a deleted post's stored data is cleaned up |
| Client effects (`showToast`, `navigateTo`, `showLoginPrompt`) | Toasts, "See your comment" after commenting, and "Log in to keep your streak" |
| Devvit Journeys (`@devvit/analytics`) | `App.Ready`, `Journey.Start`, `Journey.Progress`, `Journey.Interaction`, `Journey.End` with `game { win, score }` |
| Logged-out support | Anyone can play; logging in keeps the result and the streak |

### Devvit Web with the React template

The project started from `reddit/devvit-template-react`. `src/server` is a Hono app (`app.ts`) served by Devvit, `src/client` holds two React 19 web views, and `src/shared` is pure TypeScript game logic used by both, so the server re-checks every solve with the same rules the client shows.

### Inline and expanded entry points

`devvit.json` declares two entry points. `splash.html` is the inline view at `tall` height: today's pools with the guests waiting, the solver count and one **Open the onsen** button, all tap-only so the feed still scrolls past it. The button calls `requestExpandedMode` to open `game.html`, where dragging, the tutorial, the builder and the result card live.

### Custom posts

`createDailyPost()` in `src/server/core/posts.ts` calls `reddit.submitCustomPost` with a numbered, weekday title, a `textFallback` for clients without web views, and `styles` that set the loading background for light and dark mode (`#F4E7D2` and `#2B2420`). The puzzle and its solution are stored under the post id, so older posts stay playable forever.

### Scheduler

The `daily-post` task runs at `0 0 * * *`. The handler in `src/server/routes/internal.ts` takes a Redis lock so a retry can never double-post, builds the spring from a seed derived from the date (`capybara-onsen:2026-12-08`), or on Sundays picks the most-puffed community spring that has not been featured, then posts it and pins the results comment.

### Redis

Per-post hashes hold the spring, its solution and each player's attempt. A sorted set per post ranks solvers by fewest hints and then fastest time, which gives every player a position and percentile. Streaks, community springs, puff counts and the "three shares per day" limit are hashes and counters. Per-player data expires 30 days after the player's last activity.

### App comments

Each daily post gets a comment from the app, distinguished and stickied: "Soak results go in the replies to this comment." Result comments reply to it, so the main thread stays free for talk about the spring.

### User actions

`devvit.json` asks for `asUser: ["SUBMIT_COMMENT", "SUBSCRIBE_TO_SUBREDDIT"]`. **Comment my result** posts `♨️ Capybara Onsen #12 · 1:42 · no hints · 🔥 5` from the player's own account under the pinned comment, and **See your comment** then opens it with `navigateTo`. **Subscribe** is its own button. Nothing is posted or joined without a press.

### User flair

From a two-day streak the app sets "♨️ 12-day soak" as the player's flair, and clears it when the streak ends. It only replaces a flair that is empty or that it set itself, and moderators keep full control through the subreddit's flair settings.

### Menu items and triggers

Two subreddit menu items, visible to moderators only, post today's spring early or post an extra community spring. `onAppInstall` posts today's spring the moment the app is installed, so a new community has a game straight away, and `onPostDelete` removes that post's stored data.

### Client effects

`showToast` confirms a saved soak, a posted result and a new subscription; `navigateTo` opens the player's posted comment; `showLoginPrompt` turns a logged-out solve into a kept streak.

### Devvit Journeys

`src/client/lib/journey.ts` fires `App.Ready` when the game loads, `Journey.Start` on the first committed move, `Journey.Progress` as guests are seated, `Journey.Interaction` for hints, undo and clear, and `Journey.End` with `complete` and `game { win, score }`. `src/server/routes/telemetry.ts` forwards them with `@devvit/analytics`.

### Logged-out support

Logged-out visitors can play every spring. Their result card offers **Log in to keep your streak**, and the solve is migrated to their account when they log in.

## Community springs

Players open **Community springs** and **Build a spring** in four steps: pick a pool layout, invite five to nine guests, compose wishes from the same lists the daily spring uses (or tap **Suggest a wish**), and name it from word lists ("The Sleepy Yuzu Spring"). The solver reports live whether the spring has no solution, several, or exactly one, how hard it is, and shows one seating that works. Only fair springs with exactly one solution can be shared. Others solve them and give one steam puff each, and every Sunday the most-puffed spring becomes the daily post. There is no free text anywhere, so nothing needs moderating.

## The puzzle engine

**Solver.** Guests are variables, seats are values, and each wish becomes a bitmask constraint. Mirror images inside a pool (a row read backwards, the four flips of a square pool) change no wish, so solutions are counted up to those symmetries and the search tries one seat per symmetry orbit.

**Difficulty rater.** It solves like a person: it applies the easiest technique that makes progress (direct wishes, pair wishes, group and pool capacity reasoning, "these two guests share these two seats", then one-step what-if), adds that technique's weight, and repeats. A spring is fair when this finishes without guessing.

**Generator.** It picks a layout, guests and a secret seating, asks the solver for another seating that also fits the wishes so far, adds a true wish that rules it out, then removes wishes that are no longer needed and rates the result against the weekday's band. Over a generated year the average difficulty climbs every day of the week (Mon 7.6, Tue 14.0, Wed 19.3, Thu 25.4, Fri 43.6, Sat 70.4), every spring has exactly one solution, and the slowest day generates in 0.2 s.

## Architecture

```mermaid
flowchart LR
  subgraph Reddit
    S[Scheduler 00:00 UTC] --> SRV
    T[Triggers: install, post delete] --> SRV
    M[Moderator menu items] --> SRV
    P[Daily custom post] --> IN[Inline view: splash.html]
    IN -- requestExpandedMode --> EX[Expanded view: game.html]
  end
  subgraph "Devvit server (Hono)"
    SRV[routes: api, springs, internal, telemetry]
    SRV --> R[(Redis: springs, leaderboards, streaks, puffs)]
    SRV --> API[Reddit API: submitCustomPost, submitComment, distinguish, setUserFlair]
  end
  subgraph "src/shared (client and server)"
    SOL[Solver and difficulty rater] --- GEN[Seeded generator]
    SOL --- WISH[Wishes, hints, scoring]
  end
  EX -- fetch /api --> SRV
  EX --> SOL
  SRV --> GEN
  EX -- Journeys --> J[Devvit analytics]
```

```
src/shared   game rules shared by client and server (pure TypeScript)
  cast.ts, layout.ts, wishes.ts   guests, pools and seats, wish types and live status
  solver.ts, generator.ts         uniqueness up to mirror images, difficulty, seeded daily springs
  hints.ts, scoring.ts            the three hints, score, rank, share line, streaks, flair text
src/server   Hono app on Devvit: routes/api.ts, springs.ts, telemetry.ts, internal.ts; core/ storage and Reddit calls
src/client   React 19 + Tailwind 4: splash.html (inline), game.html (expanded); art/ in SVG, sounds in Web Audio
harness      local stand-in for Reddit that runs the real client and server
tests        Vitest unit tests and Playwright end-to-end tests
```

## For moderators

Install the app on a subreddit and it posts today's spring right away, then a new one every day at 00:00 UTC. For the streak flair, enable user flair in the subreddit's settings. Deleting a post deletes its stored data.

## Run it locally

Requires Node 24 and pnpm 10.

```bash
pnpm install
pnpm harness
```

Open http://127.0.0.1:7474/. The harness serves the real client entry points with a stand-in for `@devvit/web/client`, runs the real Hono routes against an in-memory Redis and a fake Reddit API, fakes the clock so you can jump to the next day, and has a control panel to switch players, run the midnight scheduler and use the moderator menu.

```bash
pnpm check
```

runs the type check, ESLint, the unit tests (the solver against brute force on random springs, the generator over several weeks, hints, scoring, streaks across the new year) and the production build. `pnpm test:e2e` runs the Playwright suite at 390x844 and 1280x800: the tutorial, a full daily solve, hints, the result card, a second day's streak and flair, building and puffing a community spring, the Sunday feature, logged-out play, 44 px touch targets and keyboard play.

To deploy: `pnpm devvit:login`, `pnpm devvit:upload`, then `pnpm devvit:playtest`.

## Built with

Devvit Web 0.15, Reddit API, Redis, Devvit Scheduler, Devvit Journeys, React 19, TypeScript, Tailwind CSS 4, Vite 8, Hono, Web Audio, SVG, Vitest, Playwright. The demo video's narration uses ElevenLabs.

## Credits and license

Fonts, libraries and licenses are listed in [docs/CREDITS.md](docs/CREDITS.md). Every capybara, pool and sound is made in code. Licensed under BSD-3-Clause ([LICENSE](LICENSE)).
