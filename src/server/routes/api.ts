import { Hono } from 'hono';
import {
  handleComment,
  handleHint,
  handleInit,
  handleMigrate,
  handleSolve,
  handleStart,
  handleSubscribe,
  handleTutorialDone,
} from '../core/game';
import { readBody, respond } from './respond';

export const api = new Hono();

api.get('/init', (c) => respond(c, handleInit));
api.post('/start', (c) => respond(c, handleStart));
api.post('/hint', async (c) => {
  const body = await readBody(c);
  return respond(c, () => handleHint(body));
});
api.post('/solve', async (c) => {
  const body = await readBody(c);
  return respond(c, () => handleSolve(body));
});
api.post('/migrate', async (c) => {
  const body = await readBody(c);
  return respond(c, () => handleMigrate(body));
});
api.post('/comment', (c) => respond(c, handleComment));
api.post('/subscribe', (c) =>
  respond(c, async () => {
    await handleSubscribe();
    return { ok: true };
  })
);
api.post('/tutorial-done', (c) =>
  respond(c, async () => {
    await handleTutorialDone();
    return { ok: true };
  })
);
