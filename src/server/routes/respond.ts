import type { Context } from 'hono';
import { HttpError } from '../core/game';

/** Runs a handler and turns thrown HttpErrors into JSON error responses. */
export async function respond<T>(c: Context, handler: () => Promise<T>): Promise<Response> {
  try {
    const data = await handler();
    return c.json(data ?? { ok: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return c.json({ error: error.message }, error.status);
    }
    console.error('Unhandled error', error);
    return c.json({ error: 'Something went wrong in the onsen. Please try again.' }, 500);
  }
}

export async function readBody(c: Context): Promise<unknown> {
  try {
    const body: unknown = await c.req.json();
    return body;
  } catch {
    return undefined;
  }
}
