import { defineConfig } from 'eslint/config';
import globals from 'globals';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

const strictRules = {
  // The brief: TypeScript strict, no type casts.
  '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
  '@typescript-eslint/no-non-null-assertion': 'error',
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-floating-promises': 'error',
  '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
  'no-unused-vars': 'off',
};

const project = (tsconfig, files, browser) => ({
  extends: [js.configs.recommended, ...tseslint.configs.recommended],
  files,
  languageOptions: {
    ecmaVersion: 2023,
    globals: browser ? globals.browser : globals.node,
    parserOptions: {
      project: [tsconfig],
      tsconfigRootDir: import.meta.dirname,
    },
  },
  rules: strictRules,
});

export default defineConfig([
  {
    ignores: ['**/node_modules/**', '**/dist/**', 'eslint.config.js', 'scripts/**/*.mjs', 'demo/**'],
  },
  project('./tools/tsconfig.server.json', ['src/server/**/*.{ts,tsx}'], false),
  project('./tools/tsconfig.shared.json', ['src/shared/**/*.{ts,tsx}'], true),
  {
    ...project('./tools/tsconfig.client.json', ['src/client/**/*.{ts,tsx}'], true),
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...strictRules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  project('./tools/tsconfig.harness.json', ['harness/**/*.{ts,tsx}'], true),
  project('./tools/tsconfig.tests.json', ['tests/**/*.ts', 'scripts/**/*.ts'], false),
]);
