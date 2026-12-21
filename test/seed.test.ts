import test from 'node:test'
import assert from 'node:assert/strict'

import { database } from './helpers/database.ts'
import { addDays, today } from '../src/domain/rules.ts'
import { createApiHandler } from '../src/server/Http.ts'
import { SEED_ACCOUNTS, SEED_PASSWORD, seedSql } from '../scripts/seed-data.ts'

test('le jeu de démonstration respecte contraintes et triggers et reste lisible par l’API', async () => {
  const { port, sqlite } = database()
  const day = today()
  sqlite.exec(await seedSql(day))
  for (const table of ['lots', 'stays', 'notices', 'inspections', 'cleaning_tasks', 'stock_items', 'issues', 'works'])
    assert.ok((sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n > 0, table)

  const web = createApiHandler(port)
  const request = (path: string, init: RequestInit = {}) => {
    return web.handler(
      new Request('http://localhost/api' + path, {
        ...init,
        headers: { 'origin': 'http://localhost', 'content-type': 'application/json', ...init.headers },
      }),
    )
  }
  for (const account of SEED_ACCOUNTS) {
    const login = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: account.email, password: SEED_PASSWORD }),
    })
    assert.equal(login.status, 200, account.email)
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!
    if (account.role !== 'manager') continue
    for (const path of [
      '/lots',
      `/calendar?from=${addDays(day, -7)}&to=${addDays(day, 30)}`,
      `/reports/weekly?date=${day}`,
      `/meters?month=${day.slice(0, 7)}`,
      '/stock',
      `/revenue?month=${day.slice(0, 7)}`,
      `/cleaning/tasks?from=${addDays(day, -7)}&to=${addDays(day, 7)}`,
      '/cleaning/templates',
      `/cleaning/readiness?day=${day}`,
      '/technical/issues',
      '/technical/works',
      '/technical/visits',
      '/technical/visit-templates',
      '/feedback',
    ]) {
      const response = await request(path, { headers: { cookie } })
      assert.equal(response.status, 200, `${path} : ${await response.clone().text()}`)
    }
    const readiness = (await (await request(`/cleaning/readiness?day=${day}`, { headers: { cookie } })).json()) as {
      arrivals: { number: string; cleanliness: string; task: { status: string } | null }[]
      to_prepare: { number: string; task: unknown }[]
    }
    assert.deepEqual(
      readiness.arrivals.map(lot => [lot.number, lot.cleanliness, lot.task?.status]),
      [
        ['A107', 'dirty', 'planned'],
        ['B05', 'inspected', 'done'],
      ],
    )
    assert.deepEqual(
      readiness.to_prepare.map(lot => [lot.number, lot.task]),
      [
        ['A107', readiness.to_prepare[0]!.task],
        ['A305', null],
      ],
    )
    const commons = (await (
      await request(`/cleaning/tasks?from=${addDays(day, -7)}&to=${addDays(day, 14)}`, { headers: { cookie } })
    ).json()) as { type: string; place_name: string }[]
    assert.ok(commons.some(task => task.type === 'commons' && task.place_name === 'Laverie'))
  }
})

test('les fixtures d’aperçu peuvent être rejouées sans créer de doublon', async () => {
  const { sqlite } = database()
  const sql = await seedSql('2026-12-10', { idempotent: true })
  sqlite.exec(sql)
  const tables = [
    'residences',
    'users',
    'lots',
    'stays',
    'inspections',
    'notices',
    'meters',
    'meter_readings',
    'stock_items',
    'stock_movements',
    'cleaning_tasks',
    'cleaning_task_items',
    'revenue_entries',
    'issues',
    'works',
    'interventions',
    'technical_visits',
    'visit_points',
    'feedback',
  ]
  const counts = () => {
    return Object.fromEntries(
      tables.map(table => [table, (sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n]),
    )
  }
  const before = counts()
  sqlite.exec(sql)
  assert.deepEqual(counts(), before)
})
