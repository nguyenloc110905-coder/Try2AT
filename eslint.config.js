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
    // REP-039: mã chạy trong trình duyệt (không phải next.config.mjs, chạy ở Node lúc build).
    // Biến công khai phải có tiền tố NEXT_PUBLIC_ (quy ước Next.js); đọc biến khác bằng tên
    // thẳng ở đây là dấu hiệu rò bí mật ra client — chặn ngay lúc lint/build, không để tới lúc
    // chạy mới phát hiện (khi đó biến chỉ lặng lẽ thành undefined hoặc throw trong trình duyệt).
    files: [
      'apps/web/app/**/*.{ts,tsx}',
      'apps/web/components/**/*.{ts,tsx}',
      'apps/web/lib/**/*.{ts,tsx}',
      'apps/web/lib.ts',
      'apps/web/middleware.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.type='MemberExpression'][object.object.name='process'][object.property.name='env'][property.name=/^(?!NEXT_PUBLIC_)(?!NODE_ENV$).+$/]",
          message:
            'Biến môi trường không có tiền tố NEXT_PUBLIC_ là biến bí mật, cấm đọc trong mã client apps/web.',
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
