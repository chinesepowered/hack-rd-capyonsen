// Vite config for the local harness: the same client entry points and the
// same server routes, with the Devvit platform modules swapped for shims.

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('..'),
  plugins: [react(), tailwind()],
  resolve: {
    alias: [
      { find: /^@devvit\/web\/client$/, replacement: here('./shims/devvit-client.ts') },
      { find: /^@devvit\/web\/server$/, replacement: here('./shims/devvit-server.ts') },
      { find: /^@devvit\/analytics\/server\/reddit$/, replacement: here('./shims/analytics-server.ts') },
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 7474,
  },
  appType: 'mpa',
  clearScreen: false,
  logLevel: 'info',
});
