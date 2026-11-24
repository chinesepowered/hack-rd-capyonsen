# Capybara Onsen: project brief

Build **Capybara Onsen**, a daily logic puzzle game that runs inside a Reddit post, for Reddit's Game of the Day
Hackathon. Read this whole brief before starting. It is the only context you get.

## 1. The hackathon

- Reddit's Game of the Day Hackathon (Devpost `redditgameofday2026`). Submissions close **Tue Dec 8 2026, 6:00 PM
  PT**. Winners are announced Dec 17.
- Prizes this entry targets: **Best Daily Game, $15,000 (1 winner)** and **Honorable Mentions, $1,000 (10
  winners)**. A project can win only one prize.
- The challenge, in the host's words: "create a new daily game for the users of Reddit using our Developer Platform",
  built with Devvit Web, "around a bite-sized daily experience that offers enough variety and replayability to keep
  players coming back". "Bonus points for layering in Reddit features like Devvit journeys, flair, comments,
  snoovatars, streaks, etc to make the experience feel both native and sticky." Examples they name: r/hotandcold,
  r/colorpuzzlegame, r/syllo, r/pocketgrids.
- **Judging criteria (equal weight):**
  - **Delightful UX**: exciting layouts and themes; easy and fun to uncover what the app offers.
  - **Polish**: as close to publishable as possible, compliant with the Devvit Rules; judges must understand
    everything by interacting with the example post.
  - **Reddit-y**: its own identity, community-minded, brings something fresh; the best apps bring a community
    together.
  - **Daily Content**: recurring content, challenges and intrigue; smart use of fresh content.
- **What the host says makes a daily game stand out:** intuitive onboarding (contextual hints, no wall of text);
  visual craft (clear identity, accessible contrast, legible text, uncluttered controls, responsive feedback, no
  generic unstyled components); calibrated daily content (fair, solvable, a good difficulty curve); focused gameplay
  (start screen shows only name, description, date, attribution, stats); clear end states (one result card with a
  meaningful next step: stats, streaks, a place to comment, a subscribe prompt); Devvit Journeys instrumentation.
- **What the host does not want:** "AI slop" (it must not look AI-made the moment the app opens; fit the UI in the
  viewport, give it a unique identity, make it accessible); on-the-nose Reddit theming (no Snoo, karma or
  subreddit jokes; "Reddit-y" means community, creativity, comments, flair); common ideas (space shooters, clones,
  simple platformers, collaborative stories, trivia); and games not running on Reddit.
- Judges score the demo post. They may also judge only from the Devpost text, images and video, so those matter.

## 2. The game

**Pitch.** Every day the hot spring opens with a new group of capybara guests, each with a fussy wish. Seat them all
so everyone is happy. One puzzle a day, the same for everyone. Regulars earn a streak flair, and on Sundays the
spring is one that a player built.

### 2.1 The board and the guests

- An onsen seen from above: 2 to 4 pools (the hot pool, the warm pool, the yuzu pool, the little pool), each with 2
  to 4 seats, 5 to 9 seats in total. Seats have positions that wishes can name: corner, middle, next to, across.
- 5 to 9 capybaras per puzzle, drawn from a cast of about 16 named characters (Momo, Kiwi, Pip, Yuzu, Mochi, Tofu,
  Bean, Sesame, Plum, Nori, Biscuit, Clover, Poppy, Juniper, Pebble, Saffron). Each has visible traits:
  - towel colour (4 colours, each with its own pattern too, so colour is never the only cue)
  - accessory: yuzu on the head, rubber duck, sunglasses, flower, none
  - temperament: sleepy, splashy, chatty
- Tap or long-press a capybara to see its name and traits in a small tag.

### 2.2 Wishes (the constraints)

Short plain sentences, each with a small icon, for example:

- "Momo sits next to Kiwi." / "Pip won't sit next to Bean."
- "No splashers in the hot pool."
- "Sleepy guests sit alone in their pool."
- "Everyone with a yuzu shares a pool."
- "Tofu takes a corner seat."
- "The warm pool has exactly two blue towels."

Every wish shows live state: neutral, satisfied (soft check) or broken (gentle red outline, only after the player
has placed the guests involved). Tapping a wish highlights the guests it mentions.

### 2.3 Playing

- Drag a capybara to a seat, or tap a capybara and then a seat. Undo, and clear the board.
- The puzzle is solved when every guest is seated and every wish holds. Celebrate: steam puffs, every capybara
  closes its eyes happily, a soft chime (sound is off by default; one toggle).
- Hints, up to 3, each costing score: show one broken wish; seat one guest correctly; show which pool a guest
  belongs in.
- **Every daily puzzle has exactly one solution and can be solved by deduction without guessing.** Write a solver
  that checks uniqueness and rates difficulty by the deduction steps it needs. The generator keeps trying until a
  puzzle meets the day's difficulty target.
- **Difficulty curve over the week:** Monday 5 guests and gentle wishes, rising to Saturday 8 or 9 guests. Sunday is
  the community spring (2.6).

### 2.4 The daily loop

- A scheduler task in `devvit.json` (cron, 00:00 UTC) creates the day's post with `reddit.submitCustomPost`:
  "Capybara Onsen #12: Tuesday". The puzzle comes from a seed derived from the date and is stored per post in Redis,
  so every player gets the same puzzle and old posts keep their puzzle.
- Moderator menu items: post today's onsen now; post a community spring now.
- Older posts stay playable, but only the day's own post counts toward streaks.
- **Streaks:** consecutive days solved. Show the streak in the app, and set a user flair such as "♨️ 12-day soak" if
  the platform allows the app to set user flair (check the Reddit API docs; if it needs a permission or a mod
  setting, write that into `docs/needs-user.md` and keep the in-app streak).

### 2.5 The result card (one end screen only)

- Time, moves, hints used, today's rank among solvers (percentile and position), current streak.
- A share line, for example `♨️ Capybara Onsen #12 · 1:42 · no hints · 🔥 5`, with a "Post my result as a comment"
  button (comment on behalf of the user via the user actions API, only when they press it), a subscribe prompt for
  players not subscribed, and a countdown to tomorrow's spring.

### 2.6 Community springs (the Reddit-y heart)

- "Build a spring": an editor where a player picks a pool layout, the guests and the wishes from the same curated
  lists. The solver says live whether the spring has no solution, several, or exactly one, and how hard it is. Only
  springs with exactly one solution can be submitted.
- No free text, so nothing needs moderating: names, wishes and layouts come from fixed lists. The spring's title is
  built from word lists ("The Sleepy Yuzu Spring").
- Submitted springs appear in a "Community springs" tab inside the app, where players can play them and give a
  steam puff (one per player per spring). Every Sunday the top-rated unused spring becomes the daily post, credited
  "Built by u/name".

### 2.7 First visit and the feed view

- First-time players get a 3-guest tutorial spring with one contextual hint at a time, finished in under 30 seconds,
  then today's puzzle.
- The inline (feed) view is light and fast: the day's pools with the guests waiting beside them, the day number,
  solvers so far, your streak if you have one, and one button, "Open the onsen", that opens the expanded view.
- Logged-out visitors: read Reddit's "Building for Logged Out Players" guide and make the puzzle playable for them,
  with streaks and leaderboards saying "log in to keep your streak".

### 2.8 Look and sound

- A warm, hand-made look built in code (SVG and CSS): soft teal water, wooden decks, rising steam, yuzu. Capybaras
  with distinct silhouettes per accessory. No stock art, no AI images, no generic Tailwind look.
- One friendly rounded typeface, self-hosted, with an open font license recorded in `docs/CREDITS.md`.
- Sounds made in code with Web Audio (plops, a chime), off by default.
- Everything fits the viewport with no scrolling during play, on a phone (390x844) and on desktop. Tap targets at
  least 44 px. Respect reduced motion. Contrast at WCAG AA. Never use colour as the only cue.

## 3. The platform (checked Nov 16 2026)

- Devvit Web, packages `devvit` and `@devvit/web` 0.15.x. Start from the official React template
  (`reddit/devvit-template-react`: Hono server, React 19, Tailwind 4, Vite) by copying its files into this repo.
  Read its `AGENTS.md`, and read the docs index at https://developers.reddit.com/docs/llms.txt. The pages are
  plain Markdown: fetch them with curl (some fetch tools are blocked there). Read at least: the Devvit Web
  configuration, view modes and entry points, launch screen customization, Redis, scheduler, Reddit API, user
  actions, Devvit Journeys, logged-out players, and the community engagement playbook.
- Entry points: an inline view in the feed (keep it light) and an expanded game view opened with
  `requestExpandedMode`. Use `navigateTo`, `showToast` and `showForm` from `@devvit/web/client`; no
  `window.alert`, no inline scripts, no camera, microphone or geolocation.
- Server: Hono with `redis`, `reddit` and `context` from `@devvit/web/server`; scheduler tasks and menu items in
  `devvit.json` with endpoints under `/internal/`.
- Devvit Journeys (`@devvit/analytics/client/reddit`): fire `App.Ready`, `Journey.Start` when play begins,
  `Journey.Progress` as guests are seated, `Journey.Interaction` for hints and undo, and `Journey.End` with
  `complete` and `game { win, score }`. Journey maps need Reddit's approval: instrument anyway and list the
  approval in `docs/needs-user.md`.
- No outside network calls and no AI at runtime. All content is generated in code.

## 4. What you can and cannot do in this session

- **You cannot log in to Reddit.** Never run `devvit login`, `devvit upload` or `devvit playtest`, and never ask for
  Reddit credentials. The owner's local session uploads and playtests on Reddit and will send you what it finds.
- So build a **local harness**: `pnpm harness` serves the client entry points in a normal browser with a stand-in for
  the `@devvit/web/client` context (a fake post, user and subreddit), and runs the real Hono server routes against an
  in-memory Redis stand-in that implements only the commands the app uses. Same app code; only the platform
  modules are swapped.
- Test through the harness with Playwright: the first-visit tutorial, a full daily solve, hints, the result card,
  a second visit the next day (streak), building and submitting a community spring, and the inline view. Run at
  390x844 and 1280x800.
- Unit-test the generator, the solver (uniqueness, difficulty rating), scoring and streak logic.

## 5. Engineering rules

- Use pnpm. If a Devvit tool truly requires npm, use npm for that step and record why in `docs/build-log.md`.
- Node 24, as the template requires. TypeScript strict; no type casts.
- `pnpm build`, the type check, lint and all tests must pass before every push.
- Git identity: `chinesepowered <22500229+chinesepowered@users.noreply.github.com>`. No Co-Authored-By lines.
  Commit and push to `main` often, at least after every working milestone.
- No em dashes anywhere: app text, docs, README, Devpost copy.
- Keys live only in `.env`, which is git-ignored. Never commit a key; check the full history before the final push.
- Keep `docs/build-log.md` (decisions and problems) and `docs/needs-user.md` (only things that need the owner or a
  Reddit login), newest first.

## 6. Deliverables

1. The working app: `devvit.json`, `src/client`, `src/server`, `src/shared`, the harness and the tests.
2. `README.md`: what it is, how to play, how to run the harness and tests, the architecture, and how the daily post
   and community springs work.
3. `docs/devpost.md`, ready to paste and written for the judges: name, tagline (200 characters at most), and a
   description in this order: a 3-4 sentence summary of the game with the demo post and video links on their own
   line; the problem and our solution; a summary table of the Reddit Developer Platform features used (feature, what
   it does in the game); a short section for each of those features; and an architecture diagram as a text diagram
   in a code block. Do not use Devpost's default "Inspiration / What it does / Challenges" headings and do not open
   with the backstory. Add a "built with" list. Write `README.md` in the same order. The owner's rule for every README: "make the readme.md for the judges. 3-4 sentence description of our project. the problem we're solving and our solution. summary table of sponsors used. detailed section for each sponsor. maybe an architecture diagram somewhere too. it should pitch our project well to judges reading." No caveats, limitations or "challenges" in the README or Devpost text; keep every claim true and put caveats in `docs/build-log.md`.
4. `docs/screenshots/`: 5 or 6 PNG stills from the harness (tutorial, puzzle in progress, solved, result card, the
   spring builder, the feed view).
5. `demo/video.mp4`: at most 1:45, 1920x1080, H.264, recorded from the harness inside a phone-sized frame that
   looks like a post. Narration by ElevenLabs voice **Jessica** (`cgSgspJ2msm6clMCkdW9`, model
   `eleven_multilingual_v2`, a young female voice). No music unless it is made in code. Check the voice's labels
   with `GET /v1/voices/cgSgspJ2msm6clMCkdW9` before rendering, and keep total ElevenLabs use under 6,000
   characters.
6. `docs/feedback.md`: a friction log of real problems with Devvit and its docs met during the build (each with what
   happened, what you expected, and a suggested fix). The owner submits it to Reddit's feedback survey for the
   Feedback award.
7. `docs/CREDITS.md`: fonts and anything else not written here, with licenses.

## 7. Timeline

- Playable end to end in the harness and pushed: **Mon Nov 30**.
- Polish, community springs and accessibility: until **Fri Dec 4**.
- Video, screenshots and docs done: **Sat Dec 5**. The owner uploads, playtests and submits by Dec 7.
