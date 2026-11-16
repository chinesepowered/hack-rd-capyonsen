# Credits

Everything you see and hear in Capybara Onsen was made for this project in code: the
capybaras, pools, stones, steam, icons and the app icon are SVG and CSS, and every sound is
synthesized with the Web Audio API at runtime. There are no stock images, no AI images and no
recorded audio in the app.

## Font

| Asset | Author | License | Source |
| --- | --- | --- | --- |
| Fredoka (variable, latin subset, weights 300 to 700) | The Fredoka Project Authors | SIL Open Font License 1.1 ([copy](licenses/Fredoka-OFL.txt)) | `@fontsource-variable/fredoka` 5.3.0, self-hosted as `src/client/fonts/fredoka-latin-wght.woff2` |

## Code we started from

| Project | License | Notes |
| --- | --- | --- |
| [reddit/devvit-template-react](https://github.com/reddit/devvit-template-react) | BSD-3-Clause, Copyright 2025 Reddit Inc. | Project scaffolding (Vite, TypeScript and ESLint config, the two entry point layout). The notice is kept in `LICENSE`. |

## Libraries

| Package | License |
| --- | --- |
| `devvit`, `@devvit/web`, `@devvit/start`, `@devvit/analytics` 0.15.3 | BSD-3-Clause |
| React and React DOM 19.3 | MIT |
| Hono 4.13 and `@hono/node-server` 2.1 | MIT |
| Tailwind CSS 4.3 | MIT |
| Vite 8.3 and `@vitejs/plugin-react` 6.3 | MIT |
| TypeScript 6.0 | Apache-2.0 |
| ESLint 10, typescript-eslint 8 | MIT |
| Vitest 5.1 | MIT |
| Playwright 1.63 | Apache-2.0 |
| `@sinonjs/fake-timers` 15.5 (local harness clock only) | BSD-3-Clause |
| tsx 4.22 (scripts only) | MIT |
| Prettier 3.9 | MIT |

## Demo video

- Narration: ElevenLabs premade voice "Jessica" (`cgSgspJ2msm6clMCkdW9`), model
  `eleven_multilingual_v2`, generated under the project owner's ElevenLabs plan. The script was
  written for this project.
- Footage: recorded from the local harness with Playwright and Chromium, encoded with FFmpeg.
- Sound effects in the video are the game's own Web Audio sounds, rendered in code. There is no
  music.
