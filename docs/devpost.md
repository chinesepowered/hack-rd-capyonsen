# Devpost submission

## Name

Capybara Onsen

## Tagline

A cozy daily logic puzzle: seat the capybara guests at the hot spring so every fussy wish comes true. One fair spring a day, and on Sundays a spring built by a player.

## Description

### Inspiration

Capybaras soak in hot springs with a yuzu balanced on their heads, looking completely at peace.
We wanted a daily puzzle with that mood: no timer pressure, no twitchy controls, just a small,
satisfying knot to untangle with your morning coffee. Seating puzzles ("Momo sits next to
Kiwi") fit a Reddit post perfectly: one screen, a handful of pieces, and an answer everyone can
talk about in the comments.

### What it does

Every day at 00:00 UTC the app posts a new spring. Five to nine capybaras arrive, each with a
towel, an accessory, a mood and a wish in plain words: "No splashers in the hot pool." "The
warm pool has exactly two striped blue towels." Drag guests into seats (or tap, then tap); each
wish lights up when it comes true and gets a gentle outline if you break it. When everyone is
happy, the capybaras close their eyes and soak, and one result card shows your time, moves,
hints, rank among the day's solvers and streak, with a button to comment your result.

Monday is Gentle and each day climbs a step (Easy, Medium, Tricky, Hard) to a Fiendish Saturday.
Every daily spring has exactly one solution and can be reasoned out without guessing; a solver
checks both before posting. First-timers get a thirty-second tutorial spring, and logged-out
visitors can play everything.

Sunday belongs to the community. Players build springs from the same pools, guests and wishes,
and the solver says live whether a spring has no solution, several, or exactly one, and how
hard it is. There is no free text, so nothing needs moderating. Others play these springs and
give steam puffs; every Sunday the most-puffed one becomes the daily post, credited "Built by
u/name". Regulars earn a "♨️ 12-day soak" flair.

### How we built it

Devvit Web with React 19, Tailwind 4 and a Hono server, from Reddit's React template. The game
rules are shared TypeScript: a constraint solver that counts solutions up to each pool's mirror
images, a difficulty rater that solves like a person and scores the techniques it needs, and a
seeded generator that adds true wishes until one seating survives. Redis holds springs,
leaderboards, streaks and community springs; the scheduler posts the daily spring; Devvit
Journeys tracks play. Every capybara, pool and sound is made in code with SVG and Web Audio.

We could not log in to Reddit from our build machine, so we wrote a local harness that runs the
real client and server code in a browser with stand-ins for the platform (in-memory Redis, a
fake Reddit API, a movable clock). Playwright tests the whole loop on phone and desktop sizes.

### Challenges

Uniqueness: no wish can tell a pool's left seat from its right, so we count solutions up to
symmetry and let the deduction engine "pick either mirror" for free. Making Saturday harder
than Monday meant rating the reasoning needed, not just counting guests. Fitting nine guests,
four pools and nine wishes on a phone with 44 px tap targets and no scrolling took many rounds
of layout math.

### What's next

Seasonal guests and pools, a weekly leaderboard for community builders, streak reminders
through push notifications, and a hard mode that hides who each wish is about.

## Built with

- Devvit Web 0.15 (`@devvit/web`, `@devvit/start`, Devvit Journeys)
- Reddit API (custom posts, comments, user flair, subscribe)
- Redis (Devvit)
- Devvit Scheduler
- React 19
- TypeScript 6
- Tailwind CSS 4
- Vite 8
- Hono
- Web Audio API
- SVG
- Vitest
- Playwright
- ElevenLabs (demo narration only)
- FFmpeg (demo video only)
