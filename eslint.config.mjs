// @ts-check
import js from '@eslint/js';
import angular from 'angular-eslint';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import tseslint from 'typescript-eslint';

const noUnusedVarsRules = {
  '@typescript-eslint/no-unused-vars': [
    'error',
    {
      args: 'after-used',
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
    },
  ],
};

const noEmptyRules = {
  'no-empty': ['error', { allowEmptyCatch: true }],
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-electron/**',
      '**/out/**',
      '**/coverage/**',
      '**/.release/**',
      '**/*.min.js',
    ],
  },
  {
    files: ['packages/app/src/**/*.ts'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      ...angular.configs.tsRecommended,
      eslintPluginPrettierRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      ...noUnusedVarsRules,
      ...noEmptyRules,
    },
  },
  {
    files: ['packages/app/src/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['packages/app/src/**/*.html'],
    extends: [...angular.configs.templateRecommended, eslintPluginPrettierRecommended],
  },
  {
    files: ['packages/electron/src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      eslintPluginPrettierRecommended,
    ],
    rules: {
      ...noUnusedVarsRules,
      ...noEmptyRules,
    },
  },
  {
    files: ['packages/electron/src/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['packages/shared/src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      eslintPluginPrettierRecommended,
    ],
    rules: {
      ...noUnusedVarsRules,
      ...noEmptyRules,
    },
  },
  {
    files: ['packages/shared/src/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['packages/core/src/**/*.ts', 'packages/mobile/src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      eslintPluginPrettierRecommended,
    ],
    rules: {
      ...noUnusedVarsRules,
      ...noEmptyRules,
    },
  },
  {
    // The core and the mobile layer run without Electron and Node.
    files: ['packages/core/src/**/*.ts', 'packages/mobile/src/**/*.ts'],
    ignores: ['packages/core/src/**/*.spec.ts', 'packages/mobile/src/**/*.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['electron', 'node:*'] }],
      'no-restricted-globals': ['error', 'Buffer', 'process', '__dirname', 'require'],
    },
  },
  {
    files: ['packages/core/src/**/*.spec.ts', 'packages/mobile/src/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
