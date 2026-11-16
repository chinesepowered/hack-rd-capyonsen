# Devvit friction log

Real problems met while building Capybara Onsen on Devvit Web 0.15.3 (November 2026), each
with what happened, what we expected, and a suggested fix. Written for Reddit's developer
feedback survey.

## 1. The Journeys route adapter is Express-only, but the docs mount it on Hono

- **What happened:** The Devvit Journeys page says client events need the route adapters and
  shows `app.use(createTelemetryRouter())` next to Hono examples. In
  `@devvit/analytics/server/reddit`, `createTelemetryRouter()` returns an `express.Router`. It
  cannot be mounted on a Hono app (the React template's server), and it pulls Express into the
  server bundle.
- **Expected:** A Hono-friendly adapter, since Hono is the template's framework.
- **Suggested fix:** Export framework-neutral handlers (`Request` in, `Response` out) or a Hono
  router, and show the matching snippet in the docs. We wrote the five routes by hand in
  `src/server/routes/telemetry.ts`.

## 2. `asUser` says opposite things in the docs and in the schema

- **What happened:** The User Actions page says to list `SUBMIT_COMMENT` and
  `SUBSCRIBE_TO_SUBREDDIT` under `permissions.reddit.asUser`. The published `devvit.json`
  schema describes `asUser` as "not currently in use, please set scope to `user` instead", and
  also says `scope: "moderator"` is deprecated and treated as `"user"`.
- **Expected:** One answer for how to enable `runAs: 'USER'`.
- **Suggested fix:** Align the schema description and the User Actions page.

## 3. `styles.height` takes an enum from a package apps cannot import cleanly

- **What happened:** The Creating a Custom Post page shows
  `styles: { height: "TALL" }`. In TypeScript, `SubmitCustomPostOptions.styles.height` is the
  numeric `EntrypointHeight` enum from `@devvit/protos`, which is not a dependency of a Devvit
  Web app (it only arrives transitively), so the documented string does not type-check.
- **Expected:** The documented string literal to work.
- **Suggested fix:** Accept `'SHORT' | 'REGULAR' | 'TALL'` strings (and pixel numbers, as
  `devvit.json` does), or re-export the enum from `@devvit/web/server`.

## 4. No way to run client and server together locally

- **What happened:** Playtesting means uploading to Reddit, and the Vite plugin is build-only.
  `@devvit/test` covers server unit tests, but there is no supported way to open the web view in
  a normal browser with the real server routes behind it. We built our own harness: Vite serves
  the entry points with `@devvit/web/client` aliased to a shim, and `/api` requests run the real
  Hono app against an in-memory Redis, a fake Reddit API and an AsyncLocalStorage context.
- **Expected:** Something like `devvit dev --local` for fast UI iteration, offline work and
  automated end-to-end tests.
- **Suggested fix:** Ship an official local mode that reuses the `@devvit/test` mocks for Redis,
  Reddit and the scheduler, injects a fake context, and serves the client entries.

## 5. The scroll trap guide shows an invalid `devvit.json`

- **What happened:** "Avoid Scroll Traps in Inline Apps" ends with
  `"entrypoints": { "inline": "dist/inline.html", "expanded": "dist/expanded.html" }`. The schema
  requires a `default` entry, and every entry must be an object with an `entry` field.
- **Expected:** Examples that pass schema validation.
- **Suggested fix:** Use `"default": { "entry": "inline.html" }` and
  `"game": { "entry": "game.html" }`.

## 6. The React template sets a deprecated option and skips a needed one

- **What happened:** The template's `devvit.json` sets `"inline": true` on the default
  entrypoint; the schema says `inline` is deprecated and has no effect. The template also calls
  `redis.get` and `redis.incrBy` without `"permissions": { "redis": true }`, while the
  configuration page says `redis` defaults to `false`.
- **Expected:** The starting point to match the current schema and permissions.
- **Suggested fix:** Drop `inline` and add `"redis": true` to the template (or document that
  Redis is on by default).

## 7. Logged-out guide mixes the Blocks API into Devvit Web examples

- **What happened:** "Building for Logged Out Players" imports `Context` from
  `@devvit/public-api` and `showLoginPrompt` from `@devvit/client`. A Devvit Web app reads
  `context.userId` from `@devvit/web/server` or `@devvit/web/client`, and the template's AGENTS
  file tells agents never to use `@devvit/public-api`.
- **Expected:** Examples in the same style as the rest of Devvit Web.
- **Suggested fix:** Rewrite the samples with `@devvit/web/client` (`showLoginPrompt`,
  `context`) and a Hono route for saving the migrated score.

## 8. Small inconsistencies that cost time

- Redis docs give two different transaction limits: "30 concurrent transaction blocks" in the
  shared state section and "20" in the limits table and the command table.
- The Adding Streaks sample divides by `1000 * 60 * 60 * 26` to count days (26 hours).
- The splash migration page calls `await requestExpandedMode(...)`, but the function returns
  `void` in the 0.15 types.

**Suggested fix:** A pass over these pages; the 20 versus 30 limit matters when sizing locks.

## 9. No account deletion trigger, but the rules require cleanup

- **What happened:** The Devvit Rules say a deleted account's user ID must be removed from
  Redis. There are triggers for post and comment deletion, but none for account deletion, so an
  app cannot react when it happens.
- **Expected:** A trigger, or official guidance.
- **Suggested fix:** Add an account deletion event, or state that expiring user keys within 30
  days satisfies the rule. We expire every per-player key 30 days after the player's last
  activity.

## 10. Unclear permission story for setting user flair

- **What happened:** `reddit.setUserFlair` exists and the FAQ shows it, but no page says what
  the app account needs in the subreddit for it to work (moderator flair permission, user flair
  enabled in the subreddit), and the schema treats `scope: "moderator"` as `"user"`.
- **Expected:** One line on the Reddit API page listing the requirements.
- **Suggested fix:** Document the subreddit settings and app account permissions needed for
  user flair, and what error to expect when they are missing.
