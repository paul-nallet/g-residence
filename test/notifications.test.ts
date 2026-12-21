import test from 'node:test'
import assert from 'node:assert/strict'

import { Effect, Layer, Schema } from 'effect'

import { database } from './helpers/database.ts'
import { createApiHandler } from '../src/server/Http.ts'
import { runScheduled } from '../src/server/Scheduled.ts'
import { Notifications } from '../src/services/Notifications.ts'
import { Dates } from '../src/services/Dates.ts'
import { Ids } from '../src/services/Ids.ts'
import { Database, Sql } from '../src/services/Database.ts'
import { NotificationPage, StockNotification } from '../src/domain/notifications.ts'
import { StockProposal } from '../src/domain/stock.ts'

const setup = async () => {
  const { port, sqlite } = database()
  const web = createApiHandler(
    port,
    '',
    undefined,
    Layer.mergeAll(Ids.sequence(), Dates.fixed('2026-12-10T10:00:00.000Z')),
  )
  let cookie = ''
  const request = (path: string, method = 'GET', body?: unknown) => {
    return web.handler(
      new Request('http://localhost/api' + path, {
        method,
        headers: {
          origin: 'http://localhost',
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
  }
  const response = await request('/auth/setup', 'POST', {
    name: 'Gestionnaire',
    residenceName: 'Résidence test',
    email: 'admin@example.test',
    password: 'Validation-seulement-2026',
  })
  assert.equal(response.status, 200, await response.clone().text())
  cookie = response.headers.get('set-cookie')!.split(';')[0]!
  return { request, sqlite, web, port, cookie: () => cookie }
}

const runAt = async (db: ReturnType<typeof database>['port'], instant: string, scheduledAt = instant) => {
  const sql = Sql.layer.pipe(Layer.provide(Layer.succeed(Database, db)))
  const layer = Layer.mergeAll(
    Notifications.layer.pipe(Layer.provide([sql, Ids.sequence(), Dates.fixed(instant)])),
    Ids.sequence(),
    Dates.fixed(instant),
    sql,
  )
  return Effect.runPromise(runScheduled(scheduledAt).pipe(Effect.provide(layer)))
}

test('la cron notifie les gestionnaires une fois par proposition refusée et permet de la lire', async () => {
  const { request, sqlite, web, port } = await setup()
  const created = await request('/stock', 'POST', {
    name: 'Draps',
    categories: ['Linge'],
    unit: 'jeu',
    threshold: 2,
    initial: 10,
  })
  assert.equal(created.status, 200, await created.clone().text())
  const item = sqlite.prepare('SELECT id FROM stock_items LIMIT 1').get() as { id: string }
  const prepared = await request(`/stock/${item.id}/proposals`, 'POST', {
    kind: 'out',
    quantity: 1,
    occurred_on: '2026-12-10',
    comment: 'Ménage',
  })
  assert.equal(prepared.status, 200, await prepared.clone().text())
  const draft = Schema.decodeUnknownSync(StockProposal)(await prepared.json())
  const rejected = await request(`/stock-proposals/${draft.id}/decision`, 'POST', { decision: 'reject' })
  assert.equal(rejected.status, 200, await rejected.clone().text())

  const wrongHour = await runAt(port, '2026-12-11T04:00:00.000Z')
  assert.equal(wrongHour.run, false)
  assert.equal((sqlite.prepare('SELECT COUNT(*) AS n FROM stock_notifications').get() as { n: number }).n, 0)

  const scheduled = await runAt(port, '2026-12-11T05:01:00.000Z', '2026-12-11T05:00:30.000Z')
  assert.equal(scheduled.run, true)
  assert.equal(scheduled.day, '2026-12-10')
  assert.equal(scheduled.proposals, 1)
  await runAt(port, '2026-12-11T05:01:00.000Z', '2026-12-11T05:00:30.000Z')
  assert.equal((sqlite.prepare('SELECT COUNT(*) AS n FROM stock_notifications').get() as { n: number }).n, 1)

  const listed = await request('/notifications')
  assert.equal(listed.status, 200, await listed.clone().text())
  const page = Schema.decodeUnknownSync(NotificationPage)(await listed.json())
  assert.equal(page.total, 1)
  const notification = Schema.decodeUnknownSync(StockNotification)(page.items[0])
  assert.equal(notification.item_name, 'Draps')
  assert.equal(notification.kind, 'out')
  assert.equal(notification.day, '2026-12-10')

  const read = await request(`/notifications/${notification.id}/read`, 'POST')
  assert.equal(read.status, 200, await read.clone().text())
  const empty = await request('/notifications')
  assert.equal(Schema.decodeUnknownSync(NotificationPage)(await empty.json()).total, 0)
  await web.dispose()
  sqlite.close()
})

test('la suppression d’un article supprime aussi ses notifications lues et non lues', async () => {
  const { request, sqlite, port, web } = await setup()
  const created = await request('/stock', 'POST', {
    name: 'Draps',
    categories: ['Linge'],
    unit: 'jeu',
    threshold: 2,
    initial: 10,
  })
  assert.equal(created.status, 200, await created.clone().text())
  const item = sqlite.prepare('SELECT id FROM stock_items LIMIT 1').get() as { id: string }
  for (const comment of ['Premier', 'Second']) {
    const prepared = await request(`/stock/${item.id}/proposals`, 'POST', {
      kind: 'out',
      quantity: 1,
      occurred_on: '2026-12-10',
      comment,
    })
    assert.equal(prepared.status, 200, await prepared.clone().text())
    const draft = Schema.decodeUnknownSync(StockProposal)(await prepared.json())
    const rejected = await request(`/stock-proposals/${draft.id}/decision`, 'POST', { decision: 'reject' })
    assert.equal(rejected.status, 200, await rejected.clone().text())
  }
  await runAt(port, '2026-12-11T05:00:00.000Z')
  assert.equal((sqlite.prepare('SELECT COUNT(*) AS n FROM stock_notifications').get() as { n: number }).n, 2)
  const listed = await request('/notifications')
  const page = Schema.decodeUnknownSync(NotificationPage)(await listed.json())
  const first = page.items[0]
  assert.ok(first)
  const read = await request(`/notifications/${first.id}/read`, 'POST')
  assert.equal(read.status, 200, await read.clone().text())
  const removed = await request(`/stock/${item.id}`, 'DELETE')
  assert.equal(removed.status, 200, await removed.clone().text())
  assert.equal((sqlite.prepare('SELECT COUNT(*) AS n FROM stock_notifications').get() as { n: number }).n, 0)
  assert.equal((sqlite.prepare('SELECT COUNT(*) AS n FROM stock_items').get() as { n: number }).n, 0)
  await web.dispose()
  sqlite.close()
})
