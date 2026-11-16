import { Hono } from 'hono';
import { redis } from '@devvit/web/server';
import type {
  PuffResponse,
  SpringDetailResponse,
  SpringSolveResponse,
  SpringsResponse,
  SubmitSpringResponse,
} from '../../shared/api';
import { dateKeyFromMs } from '../../shared/dates';
import { hashString } from '../../shared/rng';
import { analyze, compile, isValidFull, placementToSeats } from '../../shared/solver';
import { isTitle } from '../../shared/titles';
import { clampInt, COMMUNITY_RULES, isRecord, parsePlacement, parsePuzzle } from '../../shared/validate';
import { currentPlayer, HttpError, requirePlayer } from '../core/game';
import { keys } from '../core/keys';
import {
  createSpring,
  listSprings,
  loadSpring,
  myMarks,
  puffSpring,
  recordSpringSolve,
  summarize,
} from '../core/springs';
import { readBody, respond } from './respond';

export const springs = new Hono();

const SUBMITS_PER_DAY = 3;

async function springOr404(id: string) {
  const spring = await loadSpring(id);
  if (!spring) throw new HttpError(404, 'That spring has drained away.');
  return spring;
}

springs.get('/', (c) =>
  respond(c, async (): Promise<SpringsResponse> => {
    const sort = c.req.query('sort') === 'new' ? 'new' : 'top';
    const player = await currentPlayer();
    return { springs: await listSprings(sort, player?.userId), sort };
  })
);

springs.get('/:id', (c) =>
  respond(c, async (): Promise<SpringDetailResponse> => {
    const spring = await springOr404(c.req.param('id'));
    const player = await currentPlayer();
    const marks = await myMarks(player?.userId);
    return {
      spring: summarize(spring, { puffed: marks.puffed.has(spring.id), solved: marks.solved.has(spring.id) }),
      puzzle: spring.puzzle,
    };
  })
);

springs.post('/', async (c) => {
  const body = await readBody(c);
  return respond(c, async (): Promise<SubmitSpringResponse> => {
    const player = await requirePlayer('share a spring');
    if (!isRecord(body)) throw new HttpError(400, 'Missing spring.');
    const puzzle = parsePuzzle(body['puzzle'], COMMUNITY_RULES);
    const title = body['title'];
    if (!puzzle || !isTitle(title)) {
      throw new HttpError(400, 'That spring uses something outside the onsen lists.');
    }
    const analysis = analyze(puzzle);
    if (analysis.verdict !== 'unique' || !analysis.example) {
      throw new HttpError(400, 'A spring needs exactly one way to seat everyone.');
    }
    if (!analysis.rating?.deducible) {
      throw new HttpError(400, 'This spring needs a lucky guess. Add a wish so it can be reasoned out.');
    }
    const fingerprint = String(hashString(JSON.stringify(puzzle)));
    const today = dateKeyFromMs(Date.now());
    const submitsKey = keys.userSubmits(player.userId, today);
    const count = await redis.incrBy(submitsKey, 1);
    await redis.expire(submitsKey, 2 * 24 * 60 * 60);
    if (count > SUBMITS_PER_DAY) {
      throw new HttpError(429, 'You have shared three springs today. Come back tomorrow!');
    }
    const fresh = await redis.hSetNX('co:springs:fingerprints', fingerprint, '1');
    if (!fresh) throw new HttpError(409, 'An identical spring is already in the community springs.');
    const record = await createSpring({
      puzzle,
      solution: analysis.example,
      ratingScore: analysis.rating.score,
      title: { adj: title.adj, noun: title.noun },
      author: player.username,
      authorId: player.userId,
      createdAt: Date.now(),
    });
    return { spring: summarize(record, { puffed: false, solved: false }) };
  });
});

springs.post('/:id/puff', (c) =>
  respond(c, async (): Promise<PuffResponse> => {
    const player = await requirePlayer('give a steam puff');
    const spring = await springOr404(c.req.param('id'));
    if (spring.authorId === player.userId) {
      throw new HttpError(403, 'Steam puffs are for springs built by other players.');
    }
    const marks = await myMarks(player.userId);
    if (!marks.solved.has(spring.id)) {
      throw new HttpError(409, 'Solve the spring first, then give it a puff.');
    }
    const { puffs } = await puffSpring(spring, player.userId);
    return { puffs, puffedByMe: true };
  })
);

springs.post('/:id/solve', async (c) => {
  const body = await readBody(c);
  return respond(c, async (): Promise<SpringSolveResponse> => {
    const spring = await springOr404(c.req.param('id'));
    if (!isRecord(body)) throw new HttpError(400, 'Missing board.');
    const placement = parsePlacement(body['placement'], spring.puzzle);
    const seats = placement ? placementToSeats(spring.puzzle, placement) : undefined;
    if (!seats || !isValidFull(compile(spring.puzzle), seats)) {
      throw new HttpError(400, 'Not every wish has come true yet.');
    }
    const timeMs = clampInt(body['activeMs'], 1000, 6 * 60 * 60 * 1000, 60_000);
    const player = await currentPlayer();
    const plays = player ? await recordSpringSolve(spring, player.userId, timeMs) : spring.plays;
    return { plays, timeMs };
  });
});
