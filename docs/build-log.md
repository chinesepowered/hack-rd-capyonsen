# Build log

Decisions and problems, newest first.

## 2026-11-16 (video and stills)

- **Narration.** `demo/narration.json` holds eight short scenes (1,144 characters). `demo/tts.mjs`
  checks the voice first (`GET /v1/voices/cgSgspJ2msm6clMCkdW9`: "Jessica - Playful, Bright,
  Warm", labels young, female, American) and renders each scene with `eleven_multilingual_v2`.
  Clips are cached by text hash and a ledger in `demo/work` refuses to pass 6,000 characters.
  Total ElevenLabs use for the project: 1,144 characters, one render per scene, no retries.
- **Recording.** `demo/record.mjs` seeds the harness (a day counter so the post is #12, sample
  solvers on the leaderboard, a four-day streak for the demo player, community springs and a
  Sunday post), opens a 1920x1080 stage page with a phone frame that shows the post in a feed
  and the expanded view, and drives it with Playwright while a touch indicator shows every tap
  and drag. Frames come from the Chrome DevTools screencast with timestamps, so the video keeps
  real timing. Each scene lasts at least as long as its narration.
- **Assembly.** `demo/assemble.mjs` turns the frames into 30 fps H.264 (CRF 18), places each
  narration clip at its scene start, mixes in the game's own plop, chime and puff sounds (rendered
  offline by `demo/sfx.mjs` with the same parameters as the Web Audio code) and normalizes to
  -16 LUFS. Result: 1:30, 1920x1080, 7.6 MB. No music.
- **Problems met.** The first stage load triggered a Vite dependency reload that wiped the
  stage, so the recorder retries until the post is visible. The builder's new sticky Back and
  Next bar covered buttons after a plain scroll-into-view, so the recorder centers each target
  before tapping. Playwright's `name` matching is a substring match, so layout cards need
  `exact: true`.
- **Stills.** `demo/stills.mjs` takes the six Devpost images from the same stage: feed,
  tutorial, puzzle in progress, solved, result card and builder.

## 2026-11-16 (later)

- **Drag then tap bug.** After a drag, the dragged token re-mounts in its new seat, so the browser
  never sends the trailing click. The "ignore the click after a drag" guard stayed set and ate the
  next tap. The guard now resets on every pointer-down and right after the drop. Found by the
  Playwright suite, which mixes drags and taps.
- **Saved boards per player.** The in-progress board is kept in localStorage per post and per
  player, and a solved (locked) board is never saved. Before this, a second account on the same
  device could inherit someone else's finished board.
- **Select labels.** Builder dropdowns wrapped in `<label>` exposed their option text as part of
  their accessible name; each now has an explicit `aria-label`.
- **E2E through the harness.** `pnpm test:e2e` starts the harness on port 7475 with a fixed clock
  and runs 14 scenarios at 390x844 and 1280x800 (tutorial, daily solve, hints, undo and clear,
  result card with comment and subscribe, next-day streak and flair, community build, puff and
  Sunday feature, inline view, logged-out play and login, viewport fit and 44 px targets,
  keyboard play, reduced motion).

## 2026-11-16

- **Template and versions.** Copied `reddit/devvit-template-react` (commit 97a03bb) and kept its
  pinned versions: `devvit`, `@devvit/web` and `@devvit/start` 0.15.3. Version 0.15.4 came out the
  same morning; staying one patch behind avoids a release that is only hours old.
- **pnpm instead of npm.** Every command runs with pnpm 10. No Devvit tool needed npm. pnpm 10
  blocks dependency build scripts by default; `esbuild` and `protobufjs` are listed as ignored and
  nothing broke without them.
- **Node 24.** The container shipped Node 22, so Node 24.18.0 (the template's `.nvmrc`) was
  installed from nodejs.org after checking its SHA-256.
- **Uniqueness up to mirror images.** No wish can tell the left seat of a pool from the right one,
  so a seating and its mirror image are the same answer. The solver counts solutions up to the
  symmetries of each pool (mirror for rows, the four flips of a two-by-two pool) and the game
  accepts any seating that satisfies every wish.
- **Difficulty by deduction.** The rater solves the way a person would: direct wishes, then pair
  wishes, then group and capacity reasoning, then "two or three guests share two or three seats",
  and finally one-step what-if reasoning. It takes the easiest step that makes progress and adds
  its weight. "Pick either mirror" steps are free. Daily springs must be solved this way with no
  guessing; the generator retries until a spring fits the weekday's band.
- **Generator.** Pick a layout, guests and a secret seating, then repeatedly ask the solver for
  another seating that also fits the wishes so far and add a true wish that rules it out. Unneeded
  wishes are dropped at the end. Ten weeks of springs build in under 250 ms each.
- **Journeys on Hono.** `@devvit/analytics/server/reddit` exports `createTelemetryRouter()` as an
  Express router, while the docs show it mounted on a Hono app. The five telemetry routes are
  written for Hono in `src/server/routes/telemetry.ts`, forwarding to the server `telemetry`
  client with the same validation.
- **Post height style.** `submitCustomPost` `styles.height` is typed as a numeric enum from
  `@devvit/protos`, which is not a direct dependency, while the docs show the string `"TALL"`.
  The height is left to `devvit.json` (`"height": "tall"`), which is also the default.
- **No casts.** ESLint enforces `consistent-type-assertions: never` and `no-non-null-assertion`.
  Untrusted JSON goes through type guards in `src/shared/validate.ts`.
- **Em dash check.** `scripts/check-text.mjs` (run by `pnpm lint`) fails on any em dash or anything
  that looks like an API key. Lockfiles are skipped: `pnpm-lock.yaml` contains an em dash inside a
  third-party package's deprecation notice copied from the registry.
- **Local harness.** Vite serves the client entries with `@devvit/web/client` aliased to a shim;
  `/api` and `/internal` requests run the real Hono app through `getRequestListener`, with
  `@devvit/web/server` aliased to an in-memory Redis, a fake Reddit API and an AsyncLocalStorage
  request context. The fake post and user come from the page URL. `@sinonjs/fake-timers` fakes
  `Date` in the harness process so tests can jump to the next day.
