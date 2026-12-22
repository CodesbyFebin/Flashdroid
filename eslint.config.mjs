/* Lint the JavaScript that runs on the host — the backend, the scripts, the tests and
   the desktop shell. The React UI is TypeScript and is checked by `tsc --noEmit`
   (see `npm run typecheck`), which catches far more than ESLint would there. */
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/node_modules/**',
      'web-app/dist/**',
      'web/dist/**',
      'dist-desktop/**',
      'desktop/dist-native/**',
      'desktop/app/**',
      'data/**',
      'coverage/**',
      'docs/demo.html',
      // Imported, dependency-free ESM workbench has its own syntax checks and 60 tests.
      'flashforge/**',
      'docs/firmware-lab/**',
      /* web/parts/*.js are fragments of one concatenated script, not modules —
         they reference each other's globals by design. The built file is what
         ships; scripts/build-web.mjs syntax-checks the concatenation. */
      'web/parts/**',
    ],
  },
  js.configs.recommended,
  {
    files: [
      'server/**/*.js',
      'scripts/**/*.mjs',
      'tests/**/*.mjs',
      'examples/**/*.{mjs,js}',
      'desktop/electron/*.js',
      'eslint.config.mjs',
    ],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node, fetch: 'readonly', structuredClone: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-control-regex': 'off',
      'no-useless-escape': 'warn',
      eqeqeq: ['warn', 'smart'],
      'prefer-const': 'warn',
      'no-var': 'error',
      'no-throw-literal': 'error',
      'no-async-promise-executor': 'error',
    },
  },
  {
    /* the browser-driving tests evaluate callbacks inside the page */
    files: ['tests/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    /* the server is CommonJS */
    files: ['server/**/*.js', 'desktop/electron/*.js'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { 'no-undef': 'error' },
  },
];
