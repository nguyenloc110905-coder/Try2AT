import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/.next-admin/**',
      '**/dist/**',
      'data/**',
      '**/*.db',
      'apps/web/next-env.d.ts',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        Buffer: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
      },
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx,js,jsx,mjs}'],
    ignores: ['apps/web/**/*.test.ts'],
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
      '@next/next': nextPlugin,
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      'react/jsx-key': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@next/next/no-html-link-for-pages': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/core/**',
                '**/apps/portal/**',
                '**/apps/lab-shop/**',
                '**/apps/orchestrator/**',
                '**/cli/**',
                '@core/*',
              ],
              message:
                'Cấm import module chỉ-server (core/portal/lab-shop/orchestrator/cli) vào client apps/web (bảo vệ MASTER_SECRET và Admin SDK).',
            },
          ],
          paths: [
            {
              name: 'firebase-admin',
              message: 'Cấm import firebase-admin vào client apps/web.',
            },
            {
              name: 'better-sqlite3',
              message: 'Cấm import better-sqlite3 vào client apps/web.',
            },
            {
              name: 'express',
              message: 'Cấm import express vào client apps/web.',
            },
            {
              name: 'node:crypto',
              message: 'Cấm import module Node server-only vào client apps/web.',
            },
            {
              name: 'node:fs',
              message: 'Cấm import module Node server-only vào client apps/web.',
            },
            {
              name: 'node:child_process',
              message: 'Cấm import module Node server-only vào client apps/web.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/portal/**/*.ts', 'core/**/*.ts'],
    ignores: ['core/store.ts', 'core/firebase.ts', 'core/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'firebase-admin/firestore',
              message:
                'Mọi truy vấn Firestore phải đi qua lớp repository core/store.ts (PortalStore).',
            },
            {
              name: 'better-sqlite3',
              message:
                'Không truy vấn SQLite trực tiếp trong portal/core; chỉ dùng trong lớp lưu trữ chuyên biệt.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/lab-shop/**/*.ts'],
    ignores: ['apps/lab-shop/tenant.ts', 'apps/lab-shop/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'better-sqlite3',
              message:
                'TEN-005/TEN-006: Không import client SQLite thô trực tiếp trong lab-shop; mọi truy vấn phải đi qua lớp tenant.ts / tenant-repo.ts.',
            },
          ],
        },
      ],
    },
  },
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  eslintConfigPrettier,
);
