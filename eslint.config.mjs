import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', 'data/**', '**/coverage/**', '.superpowers/**'] },
  ...tseslint.configs.recommended,
  prettier,
];
