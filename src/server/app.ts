// The Hono app with every route. `index.ts` serves it on Devvit; the local
// harness imports this same app.

import { Hono } from 'hono';
import { api } from './routes/api';
import { internal } from './routes/internal';
import { springs } from './routes/springs';
import { telemetryRoutes } from './routes/telemetry';

export function createApp(): Hono {
  const app = new Hono();
  app.route('/api/springs', springs);
  app.route('/api/telemetry', telemetryRoutes);
  app.route('/api', api);
  app.route('/internal', internal);
  return app;
}
