// Scores, ranks, streaks and the share line.

import type { Rating } from './solver';

export const MAX_HINTS = 3;

/** Points for the Journeys "game.score" and the result card. */
export function scoreFor(activeMs: number, hints: number): number {
  const seconds = Math.floor(Math.max(0, activeMs) / 1000);
  return Math.max(100, 1000 - hints * 150 - Math.floor(seconds / 2));
}

/** Leaderboard key: fewer hints first, then faster. Lower is better. */
export function rankKey(activeMs: number, hints: number): number {
  return hints * 100_000_000 + Math.min(Math.max(0, Math.round(activeMs)), 99_999_999);
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s < 10 ? `0${s}` : String(s);
  if (h > 0) {
    const mm = m < 10 ? `0${m}` : String(m);
    return `${h}:${mm}:${ss}`;
  }
  return `${m}:${ss}`;
}

export function hintsPhrase(hints: number): string {
  if (hints <= 0) return 'no hints';
  return hints === 1 ? '1 hint' : `${hints} hints`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** "Top 12%" style percentile: share of solvers at or above this position. */
export function topPercent(position: number, solvers: number): number {
  if (solvers <= 0) return 100;
  return Math.max(1, Math.min(100, Math.ceil((position / solvers) * 100)));
}

export type ShareInput = {
  label: string;
  timeMs: number;
  hints: number;
  streak: number;
};

/** "♨️ Capybara Onsen #12 · 1:42 · no hints · 🔥 5" */
export function shareLine(input: ShareInput): string {
  const parts = [`♨️ ${input.label}`, formatDuration(input.timeMs), hintsPhrase(input.hints)];
  if (input.streak > 0) parts.push(`🔥 ${input.streak}`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Difficulty labels

export type DifficultyLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type Difficulty = { level: DifficultyLevel; label: string };

/** One label per weekday plan, Monday to Saturday; the thresholds match the generator's bands. */
const LABELS = ['Gentle', 'Easy', 'Medium', 'Tricky', 'Hard', 'Fiendish'];

export function difficultyFor(rating: Pick<Rating, 'score'>): Difficulty {
  const s = rating.score;
  const level: DifficultyLevel = s < 12 ? 1 : s < 18 ? 2 : s < 24 ? 3 : s < 36 ? 4 : s < 56 ? 5 : 6;
  return { level, label: LABELS[level - 1] ?? 'Medium' };
}

// ---------------------------------------------------------------------------
// Streaks: consecutive UTC days on which the day's own post was solved.

export type StreakState = {
  streak: number;
  best: number;
  /** Day index (days since 1970-01-01) of the last counted solve, or -1. */
  lastDay: number;
  total: number;
};

export const EMPTY_STREAK: StreakState = { streak: 0, best: 0, lastDay: -1, total: 0 };

export function applyDailySolve(state: StreakState, day: number): StreakState {
  if (state.lastDay === day) return state;
  if (state.lastDay > day) {
    // A late solve of an older day never rewinds the streak.
    return state;
  }
  const streak = state.lastDay === day - 1 ? state.streak + 1 : 1;
  return {
    streak,
    best: Math.max(state.best, streak),
    lastDay: day,
    total: state.total + 1,
  };
}

/** The streak still alive today: solved today or yesterday. */
export function visibleStreak(state: StreakState, today: number): number {
  return state.lastDay >= today - 1 ? state.streak : 0;
}

export const FLAIR_MIN_STREAK = 2;
const FLAIR_PATTERN = /^♨️? ?\d+-day soak$/;

export function flairText(streak: number): string | undefined {
  if (streak < FLAIR_MIN_STREAK) return undefined;
  return `♨️ ${streak}-day soak`;
}

/** True when a flair is empty or one this app set, so it is safe to replace. */
export function isOwnFlair(text: string | undefined | null): boolean {
  if (!text) return true;
  return FLAIR_PATTERN.test(text.trim());
}
