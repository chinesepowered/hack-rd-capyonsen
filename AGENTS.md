# Agent notes for Capybara Onsen

This is a Devvit Web app (React 19, Tailwind 4, Vite, Hono) that runs inside a Reddit post.
It started from `reddit/devvit-template-react`.

## Layout

- `src/shared`: game rules shared by client and server: the cast, pools and seats, wishes,
  the solver (uniqueness up to mirror images, difficulty rating), the daily generator,
  hints, scoring and streaks. Pure TypeScript, no platform imports.
- `src/server`: Hono app (`app.ts`) with `/api/*` routes for the client and `/internal/*`
  routes for the scheduler, moderator menu items and triggers. `index.ts` serves it on Devvit.
- `src/client`: two entry points. `splash.html` is the inline feed view (keep it light and
  tap-only). `game.html` is the expanded view.
- `harness`: local stand-in for Reddit. `pnpm harness` serves the client entries and runs the
  real server routes against an in-memory Redis and a fake Reddit API.
- `tests/unit` (Vitest) and `tests/e2e` (Playwright through the harness).

## Rules

- Use pnpm. Node 24.
- TypeScript strict. Never cast types (`as`, `!`); validate untrusted data with type guards.
- Prefer type aliases and named exports.
- No em dashes anywhere (app text, docs, comments). `pnpm lint` checks this.
- Use `navigateTo`, `showToast` and `showForm` from `@devvit/web/client` instead of
  `window.location` or `window.alert`. No inline scripts.
- Every new menu item, trigger or scheduler endpoint must also be added to `devvit.json`.
- Never run `devvit login`, `devvit upload` or `devvit playtest` from automation; the owner
  does that on their own machine.

## Commands

- `pnpm harness`: local harness at http://127.0.0.1:7474/
- `pnpm type-check`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`
- `pnpm check`: everything that must pass before a push

Docs: https://developers.reddit.com/docs/llms.txt
