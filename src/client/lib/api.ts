// Calls to the app's own /api routes. Responses are checked for their
// expected shape before use.

import type {
  CommentResponse,
  HintResponse,
  InitResponse,
  PuffResponse,
  SolveResponse,
  SpringDetailResponse,
  SpringSolveResponse,
  SpringSort,
  SpringsResponse,
  StartResponse,
  SubmitSpringResponse,
} from '../../shared/api';
import type { HintKind } from '../../shared/hints';
import type { Puzzle } from '../../shared/solver';
import type { Placement } from '../../shared/wishes';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function hasKeys<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && keys.every((k) => k in value);
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, 'The onsen is out of reach. Check your connection.');
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    data = undefined;
  }
  if (!res.ok) {
    const message =
      hasKeys(data, ['error']) && typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data;
}

function post(path: string, body?: unknown): Promise<unknown> {
  return request(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
}

function isInit(v: unknown): v is InitResponse {
  return hasKeys(v, ['post', 'puzzle', 'me', 'progress', 'clock']);
}
function isSolve(v: unknown): v is SolveResponse {
  return hasKeys(v, ['result']);
}
function isHint(v: unknown): v is HintResponse {
  return hasKeys(v, ['hint', 'hintsUsed']);
}
function isStart(v: unknown): v is StartResponse {
  return hasKeys(v, ['startedAt']);
}
function isComment(v: unknown): v is CommentResponse {
  return hasKeys(v, ['ok', 'commentId', 'url']);
}
function isSprings(v: unknown): v is SpringsResponse {
  return hasKeys(v, ['springs', 'sort']);
}
function isSpringDetail(v: unknown): v is SpringDetailResponse {
  return hasKeys(v, ['spring', 'puzzle']);
}
function isSubmit(v: unknown): v is SubmitSpringResponse {
  return hasKeys(v, ['spring']);
}
function isPuff(v: unknown): v is PuffResponse {
  return hasKeys(v, ['puffs', 'puffedByMe']);
}
function isSpringSolve(v: unknown): v is SpringSolveResponse {
  return hasKeys(v, ['plays', 'timeMs']);
}

function expect<T>(value: unknown, guard: (v: unknown) => v is T): T {
  if (!guard(value)) throw new ApiError(500, 'The onsen sent something unexpected.');
  return value;
}

export const api = {
  async init(): Promise<InitResponse> {
    return expect(await request('/api/init'), isInit);
  },
  async start(): Promise<StartResponse> {
    return expect(await post('/api/start'), isStart);
  },
  async hint(kind: HintKind, placement: Placement): Promise<HintResponse> {
    return expect(await post('/api/hint', { kind, placement }), isHint);
  },
  async solve(placement: Placement, moves: number, activeMs: number, hintsUsed: HintKind[]): Promise<SolveResponse> {
    return expect(await post('/api/solve', { placement, moves, activeMs, hintsUsed }), isSolve);
  },
  async migrate(placement: Placement, moves: number, activeMs: number, hintsUsed: HintKind[]): Promise<SolveResponse> {
    return expect(await post('/api/migrate', { placement, moves, activeMs, hintsUsed }), isSolve);
  },
  async comment(): Promise<CommentResponse> {
    return expect(await post('/api/comment'), isComment);
  },
  async subscribe(): Promise<void> {
    await post('/api/subscribe');
  },
  async tutorialDone(): Promise<void> {
    await post('/api/tutorial-done');
  },
  async springs(sort: SpringSort): Promise<SpringsResponse> {
    return expect(await request(`/api/springs?sort=${sort}`), isSprings);
  },
  async spring(id: string): Promise<SpringDetailResponse> {
    return expect(await request(`/api/springs/${encodeURIComponent(id)}`), isSpringDetail);
  },
  async submitSpring(puzzle: Puzzle, title: { adj: number; noun: number }): Promise<SubmitSpringResponse> {
    return expect(await post('/api/springs', { puzzle, title }), isSubmit);
  },
  async puff(id: string): Promise<PuffResponse> {
    return expect(await post(`/api/springs/${encodeURIComponent(id)}/puff`), isPuff);
  },
  async solveSpring(id: string, placement: Placement, moves: number, activeMs: number): Promise<SpringSolveResponse> {
    return expect(
      await post(`/api/springs/${encodeURIComponent(id)}/solve`, { placement, moves, activeMs }),
      isSpringSolve
    );
  },
};
