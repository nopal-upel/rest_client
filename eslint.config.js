import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // @eslint/js v9.36+ false-positives: JSX member expressions (motion.p)
      // counted as unused. https://github.com/eslint/eslint/issues (regression)
      'no-unused-vars': ['off'],
    },
  },
  {
    files: ['server.js', 'vite.config.js', 'server/**/*.js'],
    languageOptions: { globals: globals.node },
  },
])
