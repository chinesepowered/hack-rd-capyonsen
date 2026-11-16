import { describe, expect, it } from 'vitest';
import { applySeatHint, computeHint } from '../../src/shared/hints';
import { generateDaily } from '../../src/shared/generator';
import { compile, isValidFull, placementToSeats, seatsToPlacement } from '../../src/shared/solver';
import {
  applyDailySolve,
  difficultyFor,
  EMPTY_STREAK,
  flairText,
  formatDuration,
  isOwnFlair,
  rankKey,
  scoreFor,
  shareLine,
  topPercent,
  visibleStreak,
} from '../../src/shared/scoring';
import { dateKeyFromMs, dayIndexFromKey, nextResetAt, weekdayName } from '../../src/shared/dates';
import { parsePlacement, parsePuzzle, COMMUNITY_RULES } from '../../src/shared/validate';
import { TUTORIAL_PUZZLE } from '../../src/shared/tutorial';
import type { Placement } from '../../src/shared/wishes';

describe('hints', () => {
  const { puzzle, solution } = generateDaily('2026-12-03');
  const c = compile(puzzle);

  it('seats every guest correctly when used again and again', () => {
    let placement: Placement = {};
    for (let i = 0; i < puzzle.guests.length; i++) {
      const hint = computeHint(puzzle, solution, placement, 'seat');
      expect(hint.kind).toBe('seat');
      if (hint.kind === 'seat') placement = applySeatHint(placement, hint.guest, hint.seat);
    }
    const seats = placementToSeats(puzzle, placement);
    expect(seats && isValidFull(c, seats)).toBe(true);
    expect(computeHint(puzzle, solution, placement, 'seat').kind).toBe('allGood');
  });

  it('points at a broken wish, then at a misplaced guest', () => {
    const solved = seatsToPlacement(puzzle, solution);
    expect(computeHint(puzzle, solution, solved, 'wish').kind).toBe('allGood');
    // Swap two guests from different pools to break something.
    const [a, b] = puzzle.guests;
    if (!a || !b) throw new Error('need guests');
    const sa = solved[a];
    const sb = solved[b];
    if (sa === undefined || sb === undefined) throw new Error('need seats');
    const swapped: Placement = { ...solved, [a]: sb, [b]: sa };
    const hint = computeHint(puzzle, solution, swapped, 'wish');
    expect(['wish', 'misplaced']).toContain(hint.kind);
  });

  it('names the right pool for a waiting guest', () => {
    const hint = computeHint(puzzle, solution, {}, 'pool');
    expect(hint.kind).toBe('pool');
    if (hint.kind === 'pool') {
      const g = puzzle.guests.indexOf(hint.guest);
      const seat = solution[g] ?? -1;
      expect(c.board.seats[seat]?.pool).toBe(hint.pool);
    }
  });

  it('accepts a mirrored solution as solved', () => {
    const tutorial = compile(TUTORIAL_PUZZLE);
    // pip in the other hot seat, momo and kiwi swapped in the little pool
    expect(isValidFull(tutorial, [1, 3, 2])).toBe(true);
    expect(isValidFull(tutorial, [0, 2, 3])).toBe(true);
    expect(isValidFull(tutorial, [2, 0, 1])).toBe(false);
  });
});

describe('scoring', () => {
  it('ranks fewer hints first, then time', () => {
    expect(rankKey(90_000, 0)).toBeLessThan(rankKey(30_000, 1));
    expect(rankKey(30_000, 1)).toBeLessThan(rankKey(31_000, 1));
  });

  it('scores time and hints, never below 100', () => {
    expect(scoreFor(0, 0)).toBe(1000);
    expect(scoreFor(120_000, 0)).toBe(940);
    expect(scoreFor(60_000, 2)).toBe(670);
    expect(scoreFor(99_000_000, 3)).toBe(100);
  });

  it('formats times and percentiles', () => {
    expect(formatDuration(102_000)).toBe('1:42');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
    expect(topPercent(1, 1)).toBe(100);
    expect(topPercent(3, 57)).toBe(6);
  });

  it('writes the share line from the brief', () => {
    expect(shareLine({ label: 'Capybara Onsen #12', timeMs: 102_000, hints: 0, streak: 5 })).toBe(
      '♨️ Capybara Onsen #12 · 1:42 · no hints · 🔥 5'
    );
    expect(shareLine({ label: 'The Misty Moon Spring', timeMs: 61_000, hints: 1, streak: 0 })).toBe(
      '♨️ The Misty Moon Spring · 1:01 · 1 hint'
    );
  });

  it('labels difficulty', () => {
    expect(difficultyFor({ score: 5 }).label).toBe('Gentle');
    expect(difficultyFor({ score: 14 }).label).toBe('Easy');
    expect(difficultyFor({ score: 20 }).label).toBe('Medium');
    expect(difficultyFor({ score: 30 }).label).toBe('Tricky');
    expect(difficultyFor({ score: 45 }).label).toBe('Hard');
    expect(difficultyFor({ score: 60 }).label).toBe('Fiendish');
  });
});

describe('streaks', () => {
  it('counts consecutive days and resets after a gap', () => {
    let s = applyDailySolve(EMPTY_STREAK, 100);
    s = applyDailySolve(s, 101);
    s = applyDailySolve(s, 101);
    expect(s.streak).toBe(2);
    expect(s.total).toBe(2);
    s = applyDailySolve(s, 104);
    expect(s.streak).toBe(1);
    expect(s.best).toBe(2);
  });

  it('keeps the streak visible until the day after next', () => {
    const s = applyDailySolve(applyDailySolve(EMPTY_STREAK, 10), 11);
    expect(visibleStreak(s, 11)).toBe(2);
    expect(visibleStreak(s, 12)).toBe(2);
    expect(visibleStreak(s, 13)).toBe(0);
  });

  it('never rewinds for an older day', () => {
    const s = applyDailySolve(EMPTY_STREAK, 50);
    expect(applyDailySolve(s, 49)).toEqual(s);
  });

  it('crosses the new year like any other day', () => {
    const dec31 = dayIndexFromKey('2026-12-31');
    const jan1 = dayIndexFromKey('2027-01-01');
    expect(jan1 - dec31).toBe(1);
    expect(applyDailySolve(applyDailySolve(EMPTY_STREAK, dec31), jan1).streak).toBe(2);
  });

  it('writes a soak flair and only replaces its own', () => {
    expect(flairText(1)).toBeUndefined();
    expect(flairText(12)).toBe('♨️ 12-day soak');
    expect(isOwnFlair(undefined)).toBe(true);
    expect(isOwnFlair('♨️ 3-day soak')).toBe(true);
    expect(isOwnFlair('Moderator')).toBe(false);
  });
});

describe('dates', () => {
  it('rolls over at midnight UTC', () => {
    const ms = Date.UTC(2026, 11, 8, 23, 59, 30);
    expect(dateKeyFromMs(ms)).toBe('2026-12-08');
    expect(weekdayName('2026-12-08')).toBe('Tuesday');
    expect(nextResetAt(ms)).toBe(Date.UTC(2026, 11, 9));
  });
});

describe('validation', () => {
  it('accepts a generated spring as community input only when it fits the rules', () => {
    const { puzzle } = generateDaily('2026-12-05');
    const parsed = parsePuzzle(JSON.parse(JSON.stringify(puzzle)), COMMUNITY_RULES);
    expect(parsed).toEqual(puzzle);
    expect(parsePuzzle({ ...puzzle, guests: [...puzzle.guests, puzzle.guests[0]] }, COMMUNITY_RULES)).toBeUndefined();
    expect(parsePuzzle({ ...puzzle, layout: [{ id: 'hot', size: 4 }, { id: 'hot', size: 4 }] })).toBeUndefined();
    expect(parsePuzzle({ ...puzzle, wishes: [] })).toBeUndefined();
  });

  it('rejects boards with clashing seats', () => {
    expect(parsePlacement({ pip: 0, momo: 0 }, TUTORIAL_PUZZLE)).toBeUndefined();
    expect(parsePlacement({ pip: 0, momo: null }, TUTORIAL_PUZZLE)).toEqual({ pip: 0 });
    expect(parsePlacement({ snoo: 1 }, TUTORIAL_PUZZLE)).toBeUndefined();
  });
});
