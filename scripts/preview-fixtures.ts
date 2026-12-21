import { mkdirSync, writeFileSync } from 'node:fs'

import { seedSql } from './seed-data.ts'
import { today } from '../src/domain/rules.ts'

export const previewFixturesPath = '.alchemy/preview-fixtures.sql'

export const writePreviewFixtures = async () => {
  mkdirSync('.alchemy', { recursive: true })
  writeFileSync(previewFixturesPath, await seedSql(today(), { idempotent: true }))
}
