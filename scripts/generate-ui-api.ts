import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const source = readFileSync('src/api/Api.ts', 'utf8')
const groups = [...source.matchAll(/HttpApiGroup\.make\('(\w+)'\)([\s\S]*?)\{\}/g)]
const pascal = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)
const clientImport = (withKeys: boolean) => {
  return withKeys
    ? "import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'"
    : "import { ApiClient } from '../effect/ApiClient.ts'"
}
const skipped = new Set(['system', 'sync', 'studioEvents'])
mkdirSync('frontend/api', { recursive: true })
for (const [, group, body] of groups) {
  if (!group || !body || skipped.has(group)) continue
  const endpoints = [...body.matchAll(/HttpApiEndpoint\.(get|post|patch|put|delete)\('(\w+)'/g)]
  const queries = endpoints.filter(([, method]) => method === 'get').map(([, , name]) => name ?? '')
  const commands = endpoints.filter(([, method]) => method !== 'get').map(([, , name]) => name ?? '')
  const prefix = pascal(group)
  const lines = [
    '// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.',
    "import { UiHttpApi } from 'effect/ui'",
    '',
    "import { Api } from '../../src/api/Api.ts'",
    clientImport(queries.length > 0),
    '',
    `const target = { api: Api, client: ApiClient, group: '${group}' } as const`,
  ]
  for (const name of queries) {
    const id = prefix + pascal(name)
    lines.push(
      '',
      `export class ${id} extends UiHttpApi.QueryService<${id}>()('${group}/${name}', {`,
      '  ...target,',
      `  endpoint: '${name}',`,
      "  staleTime: '30 seconds',",
      '  reactivityKeys: () => residenceKeys,',
      '}) {}',
    )
  }
  const invalidates = queries.map(name => prefix + pascal(name)).join(', ')
  for (const name of commands) {
    const id = prefix + pascal(name)
    lines.push(
      '',
      `export class ${id} extends UiHttpApi.CommandService<${id}>()('${group}/${name}', {`,
      '  ...target,',
      `  endpoint: '${name}',`,
      ...(queries.length ? [`  invalidates: () => [${invalidates}],`] : []),
      '}) {}',
    )
  }
  writeFileSync(`frontend/api/${group}.ts`, lines.join('\n') + '\n')
}
