# Needs the owner

Only things that need the owner or a Reddit login. Newest first. Everything else is done and
tested in the local harness.

## 2026-11-30 (owner session)

- Done: `devvit login` as u/chinanyc; app uploaded (v0.0.1); public home subreddit created and the app installed there (day #1 posted on install); playtest subreddit created by Devvit; demo video on YouTube; README and docs/devpost.md updated with the live links.
- Do **not** run `devvit publish` during the hackathon: the rules ask entrants to upload and playtest only, and publish after it ends.

## 2026-11-16

### Before the deadline (Dec 7)

- [ ] **Log in and upload.** On your machine: `pnpm install`, `pnpm devvit:login`, then
  `pnpm devvit:upload`. If the app name `capybara-onsen` is taken, change `name` in
  `devvit.json` (3 to 20 characters: lowercase letters, digits, hyphens) and upload again.
- [ ] **Dependabot pull requests.** Ten are open on GitHub (Devvit 0.15.3 to 0.15.4, Vite, Hono,
  Playwright, ESLint, tsx, Prettier and two GitHub Actions). The app was built and tested on the
  pinned versions, so none is needed for the hackathon. If you take the Devvit one, merge it
  before uploading, then run `pnpm install`, `pnpm check` and `pnpm test:e2e`.
- [ ] **Make a home subreddit** for the game (for example r/CapybaraOnsen) and install the app
  there. Installing posts today's spring right away (the `onAppInstall` trigger). The judges'
  example post should be one of these daily posts.
- [ ] **Playtest** with `pnpm devvit:playtest` in that subreddit and check, in this order:
  1. The inline post in the feed: today's pools with guests waiting, "Open the onsen", feed
     scrolls past it on mobile and desktop.
  2. Tap "Open the onsen": first visit shows the three-guest tutorial.
  3. Solve the daily spring (drag and tap), use a hint, check the result card.
  4. "Comment my result": during playtest Reddit posts `runAs: 'USER'` comments from the app
     account unless you (the app owner) press it. It should appear as a reply under the pinned
     "Soak results go in the replies" comment, and "See your comment" should open it.
  5. "Subscribe": same playtest rule as comments.
  6. Moderator menu (subreddit three-dot menu): "Capybara Onsen: open today's spring now" and
     "Capybara Onsen: post a community spring now" (needs at least one community spring).
  7. Build a spring in the app, share it, and solve and puff it from a second account.
  8. Log out (or use a private window) and play: the result card should offer "Log in to keep
     your streak", and logging in should keep the result.
- [ ] **Scheduler.** The `daily-post` task runs at `0 0 * * *` (UTC). After the first midnight,
  confirm "Capybara Onsen #2" appeared. If it did not, the moderator menu item posts it, and
  `devvit logs` shows the error.
- [ ] **User flair.** For the "♨️ N-day soak" flair: in the subreddit's mod tools enable user
  flair, and make sure the app account has flair permission. The app only replaces a flair that
  is empty or that it set itself. If flair cannot be set, the streak still shows in the app and
  nothing else breaks. Check it after two days of solving in a row.
- [ ] **Devvit Journeys approval.** Journeys are instrumented (`App.Ready`, `Journey.Start`,
  `Journey.Progress`, `Journey.Interaction`, `Journey.End` with `complete` and
  `game { win, score }`) and `permissions.journeys` is on, but Reddit must allowlist the app
  and approve the journey map before events are recorded. Until then receipts say
  `JOURNEY_RECEIPT_DENIED_NOT_ALLOWLISTED`, which is expected. Ask in r/Devvit or the Devvit
  Discord.
- [ ] **Publish for review** with `pnpm devvit:publish` once playtesting looks right. User
  actions (comment and subscribe as the player) only work for everyone after approval.
- [ ] **Video.** Upload `demo/video.mp4` (1:24, 1920x1080, H.264) to YouTube or Vimeo and paste the
  link into Devpost.
- [ ] **Devpost.** Paste the name, tagline, description and "built with" list from
  `docs/devpost.md`, add the six images from `docs/screenshots/`, link the repository and the
  example post.
- [ ] **Feedback award.** Submit `docs/feedback.md` through Reddit's developer feedback survey.

### Things only a real Reddit session can confirm

- The expanded view's real height on iOS and Android. Play fits 390x844 with no scrolling, even
  on the busiest Saturday (nine guests, nine wishes). Inside the Reddit app the view is shorter
  (Reddit's bar, the status bar), so on such screens the wish list scrolls inside its panel while
  the board keeps its 44 px seats; nothing overlaps (tested down to 390x640). Check how it feels
  on a real phone, especially a Saturday.
- Dark mode: the app keeps its warm light palette on purpose; the post's loading background is
  set for both modes (`#F4E7D2` light, `#2B2420` dark).
- Lighthouse score of the inline view (Reddit asks for above 80). The inline entry is small
  (React plus the board), but measure it on a real post as the View Modes doc describes.
