import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { LotsDecide } from '../../api/lots.ts'
import { LotDraftsNoDeps } from './LotDrafts.ts'
import { me, scenario } from '../../testing/run.ts'
import { LotsMessage, LotsNoDeps } from './Lots.ts'
import { Navigate, SetCrumb, SetHashParams } from '../../effect/browser.ts'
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
    'affiche les signalements du lot même sans fournisseur IA',
    scenario(function* () {
      const s = yield* HtmlScene.make(LotDetailNoDeps, { id: lot.id, me, query: '', today: '2026-12-10' })
      s.loaded('detail', detail)
        .resolve(SetCrumb, undefined)
        .loaded('issues', { lot: { id: lot.id, number: lot.number, archived: 0 }, items: [], total: 0, open: 7 })
        .expect(Locator.text('Aucun signalement ouvert pour ce lot.'))
        .toExist()
        .expect(HtmlLocator.role('link', { name: 'Accéder aux signalements du lot' }))
        .toExist()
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
        .expect(Locator.text('Lecture des signalements…'))
        .toBeAbsent()
        .expect(HtmlLocator.role('button', { name: 'Occupations' }))
        .toBeAbsent()
        .expect(HtmlLocator.role('button', { name: 'Modifier le lot' }))
        .toBeAbsent()
    }),
  )
})

describe('Brouillons de lots', () => {
  const draft = {
    id: 'd1',
    number: 'A205',
    building_id: 'b1',
    building_name: 'Bâtiment A',
    floor: '2',
    type: 'Studio',
    blocked: null,
    expires_at: '2026-12-11T10:00:00.000Z',
  }
  const approve = HtmlLocator.role('button', { name: 'Créer le lot A205' })
  test(
    'montre le bâtiment, le type et l’étage, puis désactive la confirmation pendant la requête',
    scenario(function* () {
      const s = yield* HtmlScene.make(LotDraftsNoDeps, { focus: draft.id })
      s.loaded('drafts', { items: [draft], total: 1 })
        .expect(Locator.text('Lot A205 · Bâtiment A'))
        .toExist()
        .expect(Locator.text('Étage 2 · Type Studio'))
        .toExist()
        .click(approve)
        .expectExact(LotsDecide)
        .expect(approve)
        .toBeDisabled()
        .resolve(LotsDecide, { lot_id: 'l2' })
        .expectExact(Navigate)
        .resolve(Navigate, undefined)
    }),
  )
  test(
    'permet de refuser un brouillon expiré sans pouvoir le confirmer',
    scenario(function* () {
      const s = yield* HtmlScene.make(LotDraftsNoDeps, { focus: '' })
      s.loaded('drafts', { items: [{ ...draft, blocked: 'expired' }], total: 1 })
        .expect(approve)
        .toBeAbsent()
        .click(HtmlLocator.role('button', { name: 'Refuser le lot A205' }))
        .resolve(LotsDecide, { lot_id: null })
        .expect(Locator.text('Brouillon refusé. Aucun lot créé.'))
        .toExist()
    }),
  )
})
