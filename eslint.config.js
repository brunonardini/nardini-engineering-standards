import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import tsdoc from 'eslint-plugin-tsdoc';

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.turbo/**', '.tools/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts}'],
    languageOptions: {
      globals: { console: 'readonly', process: 'readonly', Buffer: 'readonly', URL: 'readonly' }
    }
  },
  { files: ['**/*.ts'], plugins: { tsdoc }, rules: { 'tsdoc/syntax': 'error' } }
];
