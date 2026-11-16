// Generates a few weeks of daily springs and prints size, difficulty and timing.
// Usage: pnpm tsx scripts/calibrate.ts [days] [startDate]

import { dateKeyFromMs, msFromDateKey, DAY_MS, weekdayName } from '../src/shared/dates';
import { generateDaily } from '../src/shared/generator';
import { compile, countSolutions } from '../src/shared/solver';
import { wishText } from '../src/shared/wishes';

const days = Number.parseInt(process.argv[2] ?? '14', 10);
const start = process.argv[3] ?? '2026-11-30';
const verbose = process.argv.includes('--verbose');

const rows: string[] = [];
const totals = new Map<string, { n: number; ms: number; score: number; wishes: number }>();
for (let i = 0; i < days; i++) {
  const key = dateKeyFromMs(msFromDateKey(start) + i * DAY_MS);
  const t0 = performance.now();
  const g = generateDaily(key);
  const ms = performance.now() - t0;
  const check = countSolutions(compile(g.puzzle), 3);
  const seats = g.puzzle.layout.reduce((s, p) => s + p.size, 0);
  rows.push(
    `${key} ${weekdayName(key).padEnd(9)} guests=${g.puzzle.guests.length} seats=${seats} wishes=${g.puzzle.wishes.length} ` +
      `score=${g.rating.score} level=${g.rating.maxLevel} passes=${g.rating.passes.join('/')} mirrors=${g.rating.mirrors} ` +
      `classes=${check.classes} attempts=${g.attempts} ${ms.toFixed(0)}ms`
  );
  if (verbose) for (const w of g.puzzle.wishes) rows.push(`    - ${wishText(w)}`);
  const t = totals.get(g.plan) ?? { n: 0, ms: 0, score: 0, wishes: 0 };
  t.n++;
  t.ms += ms;
  t.score += g.rating.score;
  t.wishes += g.puzzle.wishes.length;
  totals.set(g.plan, t);
}
console.log(rows.join('\n'));
for (const [plan, t] of totals) {
  console.log(
    `${plan.padEnd(10)} avg score ${(t.score / t.n).toFixed(1)} avg wishes ${(t.wishes / t.n).toFixed(1)} avg ${(t.ms / t.n).toFixed(0)}ms`
  );
}
