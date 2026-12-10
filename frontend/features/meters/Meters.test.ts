import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { scenario } from '../../testing/run.ts'
import { SetCrumb, SetHashParams } from '../../effect/browser.ts'
import { MetersMessage, MetersNoDeps } from './Meters.ts'
import { MeterDetailMessage, MeterDetailNoDeps } from './MeterDetail.ts'

const meter = {
  id: 'm1',
  name: 'Compteur général',
  location: 'Local technique',
  reference: 'EL-01',
  kind: 'electricity',
  unit: 'kWh',
  latest_date: '2026-12-01',
  latest_value: 1234.5,
  month_date: null,
} as const

const months = Array.from({ length: 12 }, (_, index) => {
  const month = `2026-${String(index + 1).padStart(2, '0')}`
  return { month, value: index === 11 ? 42 : null, from: null, to: null, reset: false }
})

describe('Meters', () => {
  test(
    'lit le mois dans l’adresse et l’y réécrit',
    scenario(function* () {
      const s = yield* Story.make(MetersNoDeps, { query: 'mois=2026-10', today: '2026-12-10' })
      assert.equal(s.model.month, '2026-10')
      s.given(model => model, { meters: { items: [meter], total: 1 } })
      s.send(MetersMessage.ChangedMonth({ month: '2026-12' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.month, '2026-12')
      s.loaded('meters', { items: [meter], total: 1 })
    }),
  )

  test(
    'signale les compteurs à relever',
    scenario(function* () {
      const s = yield* HtmlScene.make(MetersNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('meters', { items: [meter], total: 1 })
        .expect(Locator.text('À relever'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Relever Compteur général' }))
        .toExist()
    }),
  )

  test(
    'affiche la fiche et publie le fil d’Ariane',
    scenario(function* () {
      const s = yield* Story.make(MeterDetailNoDeps, { id: 'm1', today: '2026-12-10' })
      assert.equal(s.model.year, 2026)
      s.loaded('meter', meter).expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined)
      s.loaded('consumption', { year: 2026, total: 42, months })
      s.loaded('readings', { items: [], total: 0 })
      s.send(MeterDetailMessage.ChangedYear({ year: 2025 }))
      s.loaded('consumption', { year: 2025, total: 0, months })
    }),
  )
})
