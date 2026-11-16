import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { onSoundChange, setSound, soundOn } from './sound';

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const fn = (e: MediaQueryListEvent): void => setReduced(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return reduced;
}

export function useSound(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(soundOn());
  useEffect(() => onSoundChange(setOn), []);
  return [on, setSound];
}

/** Milliseconds of visible time while `running`. Pauses when the tab is hidden. */
export function useActiveTimer(running: boolean, initialMs = 0): number {
  const [ms, setMs] = useState(initialMs);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!running) {
      last.current = null;
      return;
    }
    last.current = document.hidden ? null : performance.now();
    const tickTimer = window.setInterval(() => {
      if (document.hidden) {
        last.current = null;
        return;
      }
      const now = performance.now();
      if (last.current !== null) {
        const delta = now - last.current;
        setMs((m) => m + delta);
      }
      last.current = now;
    }, 250);
    return () => window.clearInterval(tickTimer);
  }, [running]);
  return ms;
}

function subscribeSeconds(onTick: () => void): () => void {
  const t = window.setInterval(onTick, 1000);
  return () => window.clearInterval(t);
}

function currentSecond(): number {
  return Math.floor(Date.now() / 1000) * 1000;
}

/** The local clock, updated once a second. */
export function useNow(): number {
  return useSyncExternalStore(subscribeSeconds, currentSecond, currentSecond);
}

/** Countdown to a server timestamp; `skewMs` is server time minus local time. */
export function useCountdown(targetServerMs: number, skewMs: number): number {
  const now = useNow();
  return Math.max(0, targetServerMs - (now + skewMs));
}

export function useElementSize<T extends HTMLElement>(): [RefObject<T | null>, { width: number; height: number }] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (): void => {
      const rect = el.getBoundingClientRect();
      setSize((s) =>
        Math.abs(s.width - rect.width) < 0.5 && Math.abs(s.height - rect.height) < 0.5
          ? s
          : { width: rect.width, height: rect.height }
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n: number): string => (n < 10 ? `0${n}` : String(n));
  return `${p(h)}:${p(m)}:${p(s)}`;
}
