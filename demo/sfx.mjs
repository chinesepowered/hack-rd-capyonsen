// Renders the game's Web Audio sounds to WAV for the video, with the same
// parameters as src/client/lib/sound.ts. No samples, no music.
// Usage: node demo/sfx.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), 'work', 'sfx');
mkdirSync(out, { recursive: true });
const RATE = 44100;

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function env(t, peak, attack, decay) {
  if (t < attack) return peak * (t / attack);
  return peak * Math.exp(-((t - attack) / decay) * 5);
}

function plop(pitch = 1) {
  const n = Math.floor(RATE * 0.3);
  const s = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = t < 0.16 ? 520 * pitch * Math.pow(140 / 520, t / 0.16) : 140 * pitch;
    phase += (2 * Math.PI * f) / RATE;
    s[i] = Math.sin(phase) * env(t, 0.5, 0.008, 0.2);
  }
  return s;
}

function chime() {
  const n = Math.floor(RATE * 2.2);
  const s = new Float32Array(n);
  const notes = [0, 0.12, 0.26];
  const steps = [1, 1.25, 1.5];
  const partials = [
    [1, 0.16],
    [2.76, 0.05],
    [5.4, 0.025],
  ];
  notes.forEach((delay, k) => {
    for (const [ratio, level] of partials) {
      const f = 660 * steps[k] * ratio;
      for (let i = Math.floor(delay * RATE); i < n; i++) {
        const t = i / RATE - delay;
        s[i] += Math.sin(2 * Math.PI * f * t) * level * 2 * Math.exp(-t * 3.2) * Math.min(1, t / 0.01);
      }
    }
  });
  return s;
}

function puff() {
  const n = Math.floor(RATE * 0.4);
  const s = new Float32Array(n);
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const noise = (Math.random() * 2 - 1) * (1 - t / 0.4);
    lp += (noise - lp) * 0.18;
    hp = lp - hp * 0.6;
    s[i] = hp * env(t, 0.9, 0.04, 0.3);
  }
  return s;
}

writeFileSync(join(out, 'plop.wav'), wav(plop()));
writeFileSync(join(out, 'plop-high.wav'), wav(plop(1.18)));
writeFileSync(join(out, 'chime.wav'), wav(chime()));
writeFileSync(join(out, 'puff.wav'), wav(puff()));
console.log('Wrote', out);
