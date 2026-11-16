// Devvit Journeys endpoints for the client telemetry SDK.
//
// `@devvit/analytics/server/reddit` ships its route adapter as an Express
// router, so these are the same five routes written for Hono. They validate
// the body the same way and forward to the server telemetry client.

import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';
import { isRecord } from '../../shared/validate';
import { readBody } from './respond';

export const telemetryRoutes = new Hono();

const invalid = {
  status: 'JOURNEY_RECEIPT_INVALID',
  message: 'Invalid: Event payload was not recorded.',
};

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

telemetryRoutes.post('/journey/start', async (c) => {
  try {
    return c.json(await telemetry.startJourney());
  } catch (error) {
    console.error('telemetry start failed', error);
    return c.json({ error: 'telemetry unavailable', receipt: invalid }, 500);
  }
});

telemetryRoutes.post('/journey/progress', async (c) => {
  const body = await readBody(c);
  if (!isRecord(body) || !nonEmpty(body['journeyId'])) {
    return c.json({ error: 'journeyId is required.', receipt: invalid }, 400);
  }
  const progress = body['progress'];
  if (typeof progress !== 'number' || progress < 0 || progress > 1) {
    return c.json({ error: 'progress must be between 0 and 1.', receipt: invalid }, 400);
  }
  const action = body['action'];
  const actionDetails = body['actionDetails'];
  try {
    return c.json(
      await telemetry.journeyProgress({
        journeyId: body['journeyId'],
        progress,
        ...(nonEmpty(action) ? { action } : {}),
        ...(nonEmpty(actionDetails) ? { actionDetails } : {}),
      })
    );
  } catch (error) {
    console.error('telemetry progress failed', error);
    return c.json({ error: 'telemetry unavailable', receipt: invalid }, 500);
  }
});

telemetryRoutes.post('/journey/interaction', async (c) => {
  const body = await readBody(c);
  if (!isRecord(body) || !nonEmpty(body['action'])) {
    return c.json({ error: 'action is required.', receipt: invalid }, 400);
  }
  const journeyId = body['journeyId'];
  const actionDetails = body['actionDetails'];
  try {
    return c.json(
      await telemetry.journeyInteraction({
        journeyId: nonEmpty(journeyId) ? journeyId : '',
        action: body['action'],
        actionDetails: nonEmpty(actionDetails) ? actionDetails : '',
      })
    );
  } catch (error) {
    console.error('telemetry interaction failed', error);
    return c.json({ error: 'telemetry unavailable', receipt: invalid }, 500);
  }
});

telemetryRoutes.post('/journey/end', async (c) => {
  const body = await readBody(c);
  if (!isRecord(body) || !nonEmpty(body['journeyId'])) {
    return c.json({ error: 'journeyId is required.', receipt: invalid }, 400);
  }
  const complete = body['complete'] === true;
  const game = body['game'];
  const gameResult = isRecord(game)
    ? {
        win: game['win'] === true,
        score: typeof game['score'] === 'number' ? game['score'] : 0,
      }
    : undefined;
  try {
    return c.json(
      await telemetry.endJourney({
        journeyId: body['journeyId'],
        complete,
        ...(gameResult ? { game: gameResult } : {}),
      })
    );
  } catch (error) {
    console.error('telemetry end failed', error);
    return c.json({ error: 'telemetry unavailable', receipt: invalid }, 500);
  }
});

telemetryRoutes.post('/journey/app-ready', async (c) => {
  try {
    return c.json(await telemetry.appReady());
  } catch (error) {
    console.error('telemetry app-ready failed', error);
    return c.json({ error: 'telemetry unavailable', receipt: invalid }, 500);
  }
});
