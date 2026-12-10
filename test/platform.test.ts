import test from 'node:test'
import assert from 'node:assert/strict'
import { Layer } from 'effect'

import { Ids } from '../src/services/Ids.ts'
import { Dates } from '../src/services/Dates.ts'
import { database } from './helpers/database.ts'
import { createApiHandler } from '../src/server/Http.ts'
import { unavailableAi } from '../src/services/AiProvider.ts'

test('identifiants et heure injectés par Ids.sequence et Dates.fixed', async () => {
  const { port, sqlite } = database()
  const platform = Layer.mergeAll(Ids.sequence('test'), Dates.fixed('2026-03-01T23:30:00.000Z'))
  const web = createApiHandler(port, '', unavailableAi, platform)
  const request = (path: string, session: string, method = 'GET', body?: unknown) => {
    return web.handler(
      new Request('http://localhost/api' + path, {
        method,
        headers: {
          origin: 'http://localhost',
          ...(session ? { cookie: session } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
  }
  try {
    const setup = await request('/auth/setup', '', 'POST', {
      name: 'Gestionnaire',
      residenceName: 'Résidence test',
      email: 'admin@example.test',
      password: 'Validation-seulement-2026',
    })
    const admin = setup.headers.get('set-cookie')?.split(';')[0] ?? ''
    assert.equal((await request('/feedback', admin, 'POST', { kind: 'bug', message: 'Écran figé' })).status, 200)
    const row = sqlite.prepare('SELECT id, created_at FROM feedback').get() as { id: string; created_at: string }
    assert.match(row.id, /^test-\d+$/)
    assert.equal(row.created_at, '2026-03-01T23:30:00.000Z')
  } finally {
    await web.dispose()
  }
})
