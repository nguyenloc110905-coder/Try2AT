import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/.next/**', '**/dist/**', 'data/**', '**/*.db'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx,js,jsx,mjs}'],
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
    // REP-019: chuẩn bị cho topic 13 (SQL injection). Mọi truy vấn SQLite của
    // app lab phải đi qua lớp repository apps/lab-shop/tenant.ts (Tenants),
    // không mở Database() rải rác ở route hay module mới.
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
                'Mọi truy vấn SQLite phải đi qua lớp repository apps/lab-shop/tenant.ts (Tenants).',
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
  eslintConfigPrettier,
);
