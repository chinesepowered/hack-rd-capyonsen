// Generates the narration with ElevenLabs (voice Jessica, eleven_multilingual_v2).
// - Reads ELEVENLABS_API_KEY from ../.env and never prints it.
// - Checks the voice labels before rendering.
// - Caches clips by text hash in demo/work/tts and keeps a character ledger;
//   refuses to go past 6,000 characters in total.
// Usage: node demo/tts.mjs [--dry-run]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const work = join(here, 'work', 'tts');
const ledgerPath = join(here, 'work', 'tts-ledger.json');
const LIMIT = 6000;
const dryRun = process.argv.includes('--dry-run');

function readKey() {
  const env = readFileSync(join(root, '.env'), 'utf8');
  const line = env.split('\n').find((l) => l.startsWith('ELEVENLABS_API_KEY='));
  const key = line ? line.slice('ELEVENLABS_API_KEY='.length).trim() : '';
  if (!key) throw new Error('ELEVENLABS_API_KEY missing from .env');
  return key;
}

const narration = JSON.parse(readFileSync(join(here, 'narration.json'), 'utf8'));
mkdirSync(work, { recursive: true });
const ledger = existsSync(ledgerPath)
  ? JSON.parse(readFileSync(ledgerPath, 'utf8'))
  : { total: 0, calls: [] };

const todo = [];
for (const scene of narration.scenes) {
  const hash = createHash('sha256').update(`${narration.voiceId}|${narration.model}|${scene.text}`).digest('hex').slice(0, 16);
  const file = join(work, `${scene.id}.${hash}.mp3`);
  if (!existsSync(file)) todo.push({ scene, file, hash });
}
const needed = todo.reduce((n, t) => n + t.scene.text.length, 0);
const scriptChars = narration.scenes.reduce((n, s) => n + s.text.length, 0);
console.log(`Script: ${scriptChars} characters in ${narration.scenes.length} scenes.`);
console.log(`Already spent: ${ledger.total}. To generate now: ${needed} (${todo.length} clips).`);
if (ledger.total + needed > LIMIT) {
  throw new Error(`Refusing: ${ledger.total + needed} would pass the ${LIMIT} character budget.`);
}
if (dryRun || todo.length === 0) process.exit(0);

const key = readKey();
const headers = { 'xi-api-key': key, 'content-type': 'application/json' };

const voiceRes = await fetch(`https://api.elevenlabs.io/v1/voices/${narration.voiceId}`, { headers });
if (!voiceRes.ok) throw new Error(`Voice lookup failed: ${voiceRes.status}`);
const voice = await voiceRes.json();
const labels = voice.labels ?? {};
console.log(`Voice: ${voice.name} (${JSON.stringify(labels)})`);
if (labels.gender !== 'female' || labels.age !== 'young') {
  throw new Error('Voice labels are not young female; stopping.');
}

for (const { scene, file } of todo) {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${narration.voiceId}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text: scene.text,
        model_id: narration.model,
        voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true },
      }),
    }
  );
  if (!res.ok) throw new Error(`TTS failed for ${scene.id}: ${res.status} ${await res.text()}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  ledger.total += scene.text.length;
  ledger.calls.push({ id: scene.id, chars: scene.text.length, at: new Date().toISOString() });
  writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
  console.log(`  ${scene.id}: ${scene.text.length} characters`);
}
console.log(`Total characters spent so far: ${ledger.total} of ${LIMIT}.`);
