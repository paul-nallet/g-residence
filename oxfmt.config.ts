import { julrPreset } from '@julr/tooling-configs/oxc/fmt'

export default julrPreset({
  printWidth: 120,
  ignorePatterns: [
    'public/**',
    'package-lock.json',
    '.wrangler/**',
    '.local-data/**',
    '**/*.md',
    '**/dist/**',
    '**/*.gen.ts',
  ],
})
