// Every sound is synthesized with Web Audio. Off by default; one toggle.

import { readLocal, writeLocal, storageKeys } from './storage';

let ctx: AudioContext | null = null;
let enabled = readLocal(storageKeys.sound) === 'on';
const listeners = new Set<(on: boolean) => void>();

function audio(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend();
  else if (enabled) void ctx.resume();
});

export function soundOn(): boolean {
  return enabled;
}

export function setSound(on: boolean): void {
  enabled = on;
  writeLocal(storageKeys.sound, on ? 'on' : 'off');
  if (!on && ctx) void ctx.suspend();
  if (on) audio();
  for (const fn of listeners) fn(on);
}

export function onSoundChange(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function envelope(ac: AudioContext, gain: GainNode, peak: number, attack: number, decay: number): void {
  const t = ac.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

/** A soft water plop: a sine that drops in pitch. */
export function plop(pitch = 1): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  const t = ac.currentTime;
  osc.frequency.setValueAtTime(520 * pitch, t);
  osc.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.16);
  envelope(ac, gain, 0.22, 0.008, 0.2);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.25);
}

/** A tiny wooden tick for picking a guest up. */
export function tick(): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  const t = ac.currentTime;
  osc.frequency.setValueAtTime(880, t);
  envelope(ac, gain, 0.06, 0.003, 0.05);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.08);
}

/** Bell-like chime: a few inharmonic partials with long decays. */
export function chime(): void {
  const ac = audio();
  if (!ac) return;
  const base = 660;
  const notes = [0, 0.12, 0.26];
  const steps = [1, 1.25, 1.5];
  notes.forEach((delay, i) => {
    const step = steps[i] ?? 1;
    for (const [ratio, level] of [
      [1, 0.16],
      [2.76, 0.05],
      [5.4, 0.025],
    ]) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      const t = ac.currentTime + delay;
      osc.frequency.setValueAtTime(base * step * (ratio ?? 1), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level ?? 0.1, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 1.7);
    }
  });
}

/** A breathy puff of steam: filtered noise. */
export function puff(): void {
  const ac = audio();
  if (!ac) return;
  const length = Math.floor(ac.sampleRate * 0.35);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.7;
  const gain = ac.createGain();
  envelope(ac, gain, 0.18, 0.04, 0.3);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}
