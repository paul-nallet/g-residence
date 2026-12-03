import { defineConfig } from 'oxlint'
import { julrPreset } from '@julr/tooling-configs/oxc/lint'

export default defineConfig({
  extends: [julrPreset({ antiSlop: true, perfectionist: true })],
  plugins: ['typescript', 'node', 'eslint', 'oxc', 'react', 'react-perf', 'import', 'unicorn'],
  categories: {
    correctness: 'error',
    suspicious: 'warn',
  },
  env: {
    browser: true,
    node: true,
    es2024: true,
  },
  ignorePatterns: ['public/**', '.wrangler/**', 'worker-configuration.d.ts'],
  rules: {
    'react/react-in-jsx-scope': 'off',
    'unicorn/no-array-sort': 'off',
    'import/no-unassigned-import': ['warn', { allow: ['**/*.css'] }],
    'anti-slop/no-em-dash': 'off',
    'no-underscore-dangle': ['warn', { allow: ['_tag'] }],
    'no-nested-ternary': 'warn',
    'anti-slop/no-multiline-inline-params': 'warn',
    'anti-slop/expression-complexity': 'warn',
  },
})
