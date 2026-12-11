import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { scenario } from '../../testing/run.ts'
import { SetCrumb, SetHashParams } from '../../effect/browser.ts'
import { StockMessage, StockNoDeps } from './Stock.ts'

const item = {
  id: 'i1',
  name: 'Couette',
  categories: ['Linge'],
  unit: 'pièces',
  threshold: 5,
  quantity: 0,
  level: 'out',
} as const
const page = { items: [item], total: 1, low: 1, categories: [{ id: 'c1', name: 'Linge' }], views: [] }

describe('Stock', () => {
  test(
    'filtre les articles à réapprovisionner',
    scenario(function* () {
      const s = yield* Story.make(StockNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('stock', page).expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined)
      s.send(StockMessage.ChangedLevel({ level: 'alert' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.level, 'alert')
      s.loaded('stock', page).expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined)
    }),
  )

  test(
    'signale la rupture et bloque la sortie',
    scenario(function* () {
      const s = yield* HtmlScene.make(StockNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('stock', page)
        .resolve(SetCrumb, undefined)
        .expect(Locator.text('Rupture'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Sortie de Couette' }))
        .toBeDisabled()
    }),
  )
})
