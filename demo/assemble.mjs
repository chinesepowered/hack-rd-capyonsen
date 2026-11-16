// Builds demo/video.mp4 from the recorded frames and timeline:
// 30 fps H.264 1920x1080, narration placed at each scene start, and the
// game's own synthesized sounds mixed underneath. No music.
// Usage: node demo/assemble.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const work = join(here, 'work');
const timeline = JSON.parse(readFileSync(join(work, 'timeline.json'), 'utf8'));
const t0 = timeline.frames[0].t;
const duration = timeline.end - t0;
if (duration > 105) throw new Error(`Video would be ${duration.toFixed(1)}s, over 1:45`);

// Frames with their real display times.
const lines = ['ffconcat version 1.0'];
timeline.frames.forEach((f, i) => {
  const next = timeline.frames[i + 1];
  const d = Math.max(0.001, (next ? next.t : timeline.end) - f.t);
  lines.push(`file 'frames/${f.name}'`, `duration ${d.toFixed(4)}`);
});
const last = timeline.frames[timeline.frames.length - 1];
lines.push(`file 'frames/${last.name}'`);
writeFileSync(join(work, 'frames.ffconcat'), lines.join('\n') + '\n');

const run = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

run([
  '-f', 'concat', '-safe', '0', '-i', join(work, 'frames.ffconcat'),
  '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30',
  join(work, 'video-noaudio.mp4'),
]);

// Audio: narration at scene starts (after the caption fade), effects quieter.
const inputs = [];
const filters = [];
const labels = [];
const add = (file, at, volume) => {
  const i = inputs.length / 2;
  inputs.push('-i', file);
  const ms = Math.max(0, Math.round(at * 1000));
  filters.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${volume},adelay=${ms}|${ms}[a${i}]`);
  labels.push(`[a${i}]`);
};
for (const s of timeline.scenes) add(s.clip, s.start - t0 + 0.3, 1.0);
for (const e of timeline.sfx) add(join(work, 'sfx', `${e.sound}.wav`), e.t - t0, e.sound === 'chime' ? 0.5 : 0.32);
filters.push(
  `${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest,apad,atrim=0:${duration.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[aout]`
);
run([...inputs, '-filter_complex', filters.join(';'), '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', join(work, 'audio.m4a')]);

run([
  '-i', join(work, 'video-noaudio.mp4'),
  '-i', join(work, 'audio.m4a'),
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'copy', '-shortest',
  '-movflags', '+faststart',
  join(here, 'video.mp4'),
]);

const probe = execFileSync('ffprobe', [
  '-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration,size',
  '-of', 'json', join(here, 'video.mp4'),
]).toString();
console.log(probe);
