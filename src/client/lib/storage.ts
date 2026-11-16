// localStorage with every access guarded (private windows, blocked storage).
// Only conveniences live here; anything that matters is stored on the server.

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

export function removeLocal(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function readJson(key: string): unknown {
  const raw = readLocal(key);
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): void {
  writeLocal(key, JSON.stringify(value));
}

export const storageKeys = {
  sound: 'onsen:sound',
  tutorial: 'onsen:tutorial-done',
  board: (postId: string, userId: string | null) => `onsen:board:${postId}:${userId ?? 'anon'}`,
  pendingResult: (postId: string) => `onsen:pending:${postId}`,
  springBoard: (springId: string) => `onsen:spring:${springId}`,
  draft: 'onsen:builder-draft',
};
