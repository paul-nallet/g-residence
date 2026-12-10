import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { me, scenario } from '../../testing/run.ts'
import { LotsMessage, LotsNoDeps } from './Lots.ts'
import { SetCrumb, SetHashParams } from '../../effect/browser.ts'
import { LotDetailMessage, LotDetailNoDeps } from './LotDetail.ts'

const lot = {
  building_id: 'b1',
  building_name: 'Bâtiment A',
  id: 'l1',
  number: 'A101',
  floor: '1',
  type: 'Studio',
  archived: 0,
  occupancy: 'planned',
  cleanliness: 'dirty',
  cleanliness_at: null,
} as const
const row = { ...lot, resident: 'Léa Martin', stay_start: '2026-12-01', stay_end: null, notice: 0 }
const stay = {
  id: 's1',
  lot_id: 'l1',
  first_name: 'Léa',
  last_name: 'Martin',
  planned_start: '2026-12-01',
  planned_end: null,
  actual_start: null,
  actual_end: null,
  cancelled: 0,
}
const detail = { lot, stays: [stay], notices: [], inspections: [], history: [], events: [] }
const cleaner = { ...me, role: 'cleaner' } as const

describe('Lots', () => {
  test(
    'écrit les filtres dans l’adresse et revient à la première page',
    scenario(function* () {
      const s = yield* Story.make(LotsNoDeps, { me, query: 'occupation=occupied&page=2', today: '2026-12-10' })
      assert.equal(s.model.filters.state, 'occupied')
      assert.equal(s.model.page, 2)
      s.loaded('buildings', [{ id: 'b1', name: 'Bâtiment A' }])
      s.loaded('lots', { items: [row], total: 1, page: 2, pageSize: 20 })
      s.send(LotsMessage.ChangedFilter({ field: 'state', value: 'all' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.filters.state, 'all')
      assert.equal(s.model.page, 1)
      s.loaded('lots', { items: [row], total: 1, page: 1, pageSize: 20 })
    }),
  )

  test(
    'signale une entrée à confirmer',
    scenario(function* () {
      const s = yield* HtmlScene.make(LotsNoDeps, { me, query: '', today: '2026-12-10' })
      s.loaded('buildings', [{ id: 'b1', name: 'Bâtiment A' }])
        .loaded('lots', { items: [row], total: 1, page: 1, pageSize: 20 })
        .expect(Locator.text('Entrée à confirmer'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Ajouter un lot' }))
        .toExist()
    }),
  )

  test(
    'déplie un séjour dans l’onglet des occupations',
    scenario(function* () {
      const s = yield* Story.make(LotDetailNoDeps, { id: 'l1', me, query: 'onglet=stays', today: '2026-12-10' })
      assert.equal(s.model.tab, 'stays')
      s.loaded('detail', detail).expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined)
      s.send(LotDetailMessage.ToggledStay({ id: 's1' }))
      assert.deepEqual(s.model.expanded, ['s1'])
    }),
  )

  test(
    'réserve les onglets à la gestion',
    scenario(function* () {
      const s = yield* HtmlScene.make(LotDetailNoDeps, {
        id: 'l1',
        me: cleaner,
        query: 'onglet=stays',
        today: '2026-12-10',
      })
      s.loaded('detail', detail)
        .resolve(SetCrumb, undefined)
        .expect(HtmlLocator.role('button', { name: 'Occupations' }))
        .toBeAbsent()
        .expect(HtmlLocator.role('button', { name: 'Modifier le lot' }))
        .toBeAbsent()
    }),
  )
})
