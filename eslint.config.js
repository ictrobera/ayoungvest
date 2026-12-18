// ESLint flat config (MNT-01). React rules and the i18n literal-string rule are scoped to apps/web.
import js from '@eslint/js';
import eslintReact from '@eslint-react/eslint-plugin';
import prettier from 'eslint-config-prettier';
import i18next from 'eslint-plugin-i18next';
import importX from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'tools/*-fixtures/**',
      'docs/**',
      '**/src/generated/**', // Prisma client (PM0.2-S05)
      '.release/**', // Yegara releases (PP1.14-Y6)
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    plugins: { 'import-x': importX },
    rules: {
      // Unused function arguments may be kept when prefixed with _ (e.g. ports implemented later).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    ...eslintReact.configs['recommended-typescript'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    ...eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'],
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: { i18next },
    rules: {
      // PM0.3-S03 (C-7): JSX text and text attributes (aria-label, placeholder, alt, title…) must
      // come from translations; non-text attributes are excluded.
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          'jsx-attributes': {
            exclude: [
              'className',
              'styleName',
              'style',
              'type',
              'key',
              'id',
              'width',
              'height',
              'to',
              'href',
              'src',
              'variant',
              'size',
              'name',
              'role',
              'rel',
              'target',
              'as',
              'lang',
              'dir',
              'side',
              'align',
              'orientation',
              'htmlFor',
              'autoComplete',
              'aria-haspopup',
              'inputMode',
              'data-.*',
            ],
          },
        },
      ],
    },
  },
  {
    // The dev-only component gallery (PM0.3-S11, D-209): developer tooling that never ships (its
    // route exists only in dev/test builds; the prod bundle scan checks), so no translated labels.
    files: ['apps/web/src/dev/**/*.{ts,tsx}'],
    rules: { 'i18next/no-literal-string': 'off' },
  },
  {
    // CommonJS on purpose: Passenger's startup file on Yegara (PP1.14-Y6, D-670).
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
