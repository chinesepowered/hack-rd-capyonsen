// Repo text check, run by `pnpm lint`:
//  - no em dashes in any authored file (app text, docs, README, Devpost copy)
//  - nothing that looks like an API key
// Lockfiles are skipped: their text is copied from package registries.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const EM_DASH = String.fromCharCode(0x2014);
const EM_ENTITY = '&' + 'mdash;';
const EM_ESCAPE = '\\' + 'u2014';
const KEY_PATTERN = new RegExp('sk' + '_[0-9a-f]{32,}');
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|mp3|mp4|m4a|wav|webm|pdf|zip)$/i;
const SKIP = new Set(['pnpm-lock.yaml', 'package-lock.json']);

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);

const problems = [];
for (const file of files) {
  if (BINARY.test(file) || SKIP.has(file)) continue;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  text.split('\n').forEach((line, i) => {
    if (line.includes(EM_DASH) || line.includes(EM_ENTITY) || line.includes(EM_ESCAPE)) {
      problems.push(`${file}:${i + 1}: em dash`);
    }
    if (KEY_PATTERN.test(line)) {
      problems.push(`${file}:${i + 1}: looks like an API key`);
    }
  });
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} text problem(s) found.`);
  process.exit(1);
}
console.log(`Text check passed (${files.length} files).`);
