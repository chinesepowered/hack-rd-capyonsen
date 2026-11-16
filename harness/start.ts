// `pnpm harness`: serves the client entry points in a normal browser and runs
// the real Hono server routes against in-memory stand-ins for Devvit.
//
// Environment:
//   PORT=7474                     port to listen on
//   HARNESS_NOW=2026-12-08T09:00Z start the fake clock at this time
//
// Run directly by Node 24 (type stripping), so this file only imports packages.

import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Plugin, type ViteDevServer } from 'vite';
import FakeTimers from '@sinonjs/fake-timers';
import { getRequestListener } from '@hono/node-server';

const startAt = process.env['HARNESS_NOW'] ? Date.parse(process.env['HARNESS_NOW']) : Date.now();
const clock = FakeTimers.install({
  now: Number.isFinite(startAt) ? startAt : Date.now(),
  toFake: ['Date'],
  shouldAdvanceTime: true,
  advanceTimeDelta: 20,
});

type Identity = { user: string | null; post: string | null };

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function identityFrom(req: IncomingMessage): Identity {
  const user = firstHeader(req.headers['x-harness-user']);
  const post = firstHeader(req.headers['x-harness-post']);
  if (user || post) return { user: user ?? null, post: post ?? null };
  const referer = firstHeader(req.headers['referer']);
  if (referer) {
    try {
      const url = new URL(referer);
      return { user: url.searchParams.get('user'), post: url.searchParams.get('post') };
    } catch {
      // fall through
    }
  }
  return { user: null, post: null };
}

function sendJson(res: ServerResponse, data: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(data));
}

function handleClock(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://harness');
  const days = Number(url.searchParams.get('advanceDays') ?? '0');
  const ms = Number(url.searchParams.get('advanceMs') ?? '0');
  const set = url.searchParams.get('set');
  if (set) {
    const target = Date.parse(set);
    if (Number.isFinite(target)) clock.setSystemTime(target);
  }
  if (Number.isFinite(days) && days) clock.setSystemTime(Date.now() + days * 86_400_000);
  if (Number.isFinite(ms) && ms) clock.setSystemTime(Date.now() + ms);
  sendJson(res, { now: Date.now(), iso: new Date(Date.now()).toISOString() });
}

function harnessPlugin(): Plugin {
  return {
    name: 'capybara-onsen-harness',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '/';
        if (url === '/' || url === '/harness') {
          res.statusCode = 302;
          res.setHeader('location', '/harness/index.html');
          res.end();
          return;
        }
        if (url.startsWith('/__harness/clock')) {
          handleClock(req, res);
          return;
        }
        if (!url.startsWith('/api/') && !url.startsWith('/internal/') && !url.startsWith('/__harness/')) {
          next();
          return;
        }
        const identity = identityFrom(req);
        server
          .ssrLoadModule('/harness/server-entry.ts')
          .then(async (mod) => {
            const dispatch: unknown = mod['dispatch'];
            if (typeof dispatch !== 'function') throw new Error('harness server entry is missing dispatch');
            const listener = getRequestListener((request: Request) => dispatch(request, identity));
            await listener(req, res);
          })
          .catch((error: unknown) => {
            if (error instanceof Error) server.ssrFixStacktrace(error);
            console.error(error);
            sendJson(res, { error: String(error) }, 500);
          });
      });
    },
  };
}

const server = await createServer({
  configFile: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
  plugins: [harnessPlugin()],
  server: { port: Number(process.env['PORT'] ?? 7474) },
});
await server.listen();
server.printUrls();
console.log(`\n  Harness clock: ${new Date(Date.now()).toISOString()}`);
console.log('  Open /harness/index.html for the control panel.\n');
