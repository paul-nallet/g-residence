import { readFileSync, writeFileSync } from 'node:fs'

const soul = readFileSync('SOUL.md', 'utf8').trim()
const stocks = readFileSync('skills/stocks/SKILL.md', 'utf8').trim()
writeFileSync(
  'src/services/soul.gen.ts',
  `/**\n * Généré depuis SOUL.md et skills/stocks/SKILL.md par scripts/generate-soul.ts.\n */\nexport const soul = ${JSON.stringify(soul)}\nexport const stockProcedure = ${JSON.stringify(stocks)}\n`,
)
