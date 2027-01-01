// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * Lint rules that make the coding standard (deepseek.md) mechanical in TypeScript:
 * one level of indentation, no else, small functions, few parameters, one type per file,
 * no abbreviations. Tests and one-shot scripts are allowed longer functions.
 */
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'dotnet/**',
      'neon.ts',
      '**/.next/**',
      '**/next-env.d.ts',
      'experiments/*/probe/**',
      'mcp-test/files/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'max-depth': ['error', 1],
      'no-else-return': ['error', { allowElseIf: false }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'IfStatement[alternate]',
          message: 'No else: return early instead (deepseek.md rule 2).',
        },
      ],
      'max-lines-per-function': ['error', { max: 20, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', 3],
      'max-classes-per-file': ['error', 1],
      'id-length': ['error', { min: 2, exceptions: ['_'] }],
      complexity: ['error', 6],
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['**/*.test.ts', 'experiments/**/*.{ts,tsx}', '**/cli/**/*.ts'],
    rules: { 'max-lines-per-function': 'off', 'max-depth': ['error', 2] },
  },
  {
    // A NestJS module is an empty class: the decorator holds everything.
    files: ['experiments/p6-frameworks/src/nestjs/*.ts'],
    rules: { '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }] },
  },
  {
    // A demo is a script told in order, which reads best in one piece.
    files: ['demo/src/demos/*.ts'],
    rules: { 'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }] },
  },
  {
    // A component is mostly markup, which reads best in one piece.
    files: ['web/**/*.tsx'],
    rules: { 'max-lines-per-function': ['error', { max: 70, skipBlankLines: true, skipComments: true }] },
  },
  {
    files: ['**/*.js', '**/*.config.ts'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
