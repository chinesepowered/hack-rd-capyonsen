import { describe, expect, it } from 'vitest';
import { DAY_MS, dateKeyFromMs, msFromDateKey, weekdayFromKey } from '../../src/shared/dates';
import { DAY_PLANS, generateDaily, trueWishes } from '../../src/shared/generator';
import { buildBoard, LAYOUT_PRESETS, seatCount } from '../../src/shared/layout';
import { difficultyFor } from '../../src/shared/scoring';
import { compile, countSolutions, isValidFull, rate, seatsToPlacement } from '../../src/shared/solver';
import { wishStatus } from '../../src/shared/wishes';

const START = '2026-11-30'; // a Monday

const days = Array.from({ length: 14 }, (_, i) => dateKeyFromMs(msFromDateKey(START) + i * DAY_MS));
const generated = days.map((key) => ({ key, g: generateDaily(key) }));

describe('daily generator', () => {
  it('is deterministic for a date', () => {
    const a = generateDaily('2026-12-08');
    const b = generateDaily('2026-12-08');
    expect(JSON.stringify(a.puzzle)).toBe(JSON.stringify(b.puzzle));
    expect(a.solution).toEqual(b.solution);
  });

  it('gives a different spring each day', () => {
    const shapes = new Set(generated.map(({ g }) => JSON.stringify(g.puzzle)));
    expect(shapes.size).toBe(generated.length);
  });

  it.each(generated)('$key has exactly one solution and needs no guessing', ({ g }) => {
    const c = compile(g.puzzle);
    const res = countSolutions(c, 3);
    expect(res.aborted).toBe(false);
    expect(res.classes).toBe(1);
    expect(isValidFull(c, g.solution)).toBe(true);
    const r = rate(c);
    expect(r.deducible).toBe(true);
    expect(g.puzzle.wishes.length).toBeLessThanOrEqual(9);
    expect(g.puzzle.guests.length).toBeLessThanOrEqual(seatCount(g.puzzle.layout));
  });

  it('follows the weekly guest counts', () => {
    for (const { key, g } of generated) {
      const wd = weekdayFromKey(key);
      const plan = DAY_PLANS[wd];
      expect(plan?.guests).toContain(g.puzzle.guests.length);
      if (wd === 1) expect(g.puzzle.guests.length).toBe(5);
      if (wd === 6) expect(g.puzzle.guests.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('gets harder every day from Monday to Saturday and mostly earns the day label', () => {
    const many = Array.from({ length: 42 }, (_, i) => dateKeyFromMs(msFromDateKey(START) + i * DAY_MS));
    const averages: number[] = [];
    let labelled = 0;
    let total = 0;
    for (let wd = 1; wd <= 6; wd++) {
      const runs = many.filter((k) => weekdayFromKey(k) === wd).map((k) => generateDaily(k));
      averages.push(runs.reduce((sum, g) => sum + g.rating.score, 0) / runs.length);
      for (const g of runs) {
        total++;
        if (difficultyFor(g.rating).label === DAY_PLANS[wd]?.label) labelled++;
      }
    }
    for (let i = 1; i < averages.length; i++) expect(averages[i]).toBeGreaterThan(averages[i - 1] ?? 0);
    expect(labelled / total).toBeGreaterThan(0.85);
  });

  it('only uses layouts with five to nine seats', () => {
    for (const layout of LAYOUT_PRESETS) {
      expect(seatCount(layout)).toBeGreaterThanOrEqual(5);
      expect(seatCount(layout)).toBeLessThanOrEqual(9);
    }
  });

  it('only lists wishes that are true for the seating', () => {
    const { g } = generated[3] ?? generated[0] ?? { g: generateDaily(START) };
    const placement = seatsToPlacement(g.puzzle, g.solution);
    const board = buildBoard(g.puzzle.layout);
    const wishes = trueWishes(g.puzzle.layout, g.puzzle.guests, placement);
    expect(wishes.length).toBeGreaterThan(20);
    for (const w of wishes) {
      expect(wishStatus(w, { board, guests: g.puzzle.guests, placement })).toBe('ok');
    }
  });
});
