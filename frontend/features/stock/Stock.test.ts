import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { StockDraftsNoDeps } from './StockDrafts.ts'
import { StockDetailNoDeps } from './StockDetail.ts'
import { StockDecide } from '../../api/stock.ts'
import { NotificationsRead } from '../../api/notifications.ts'
import { movementYear } from '../../../src/domain/stock.ts'
import { DrawStock } from './StockCharts.ts'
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
const page = {
  levels: { ok: 0, out: 1, low: 0 },
  items: [item],
  total: 1,
  low: 1,
  categories: [{ id: 'c1', name: 'Linge' }],
  views: [],
}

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
        .expectMount(DrawStock({ plot: { _tag: 'Levels', levels: page.levels } }))
        .expect(Locator.text('1 en rupture'))
        .toExist()
        .expect(Locator.text('Rupture'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Sortie de Couette' }))
        .toBeDisabled()
    }),
  )

  test(
    'affiche une notification de mouvement refusé et permet de la lire',
    scenario(function* () {
      const notification = {
        id: 'n1',
        proposal_id: 'p1',
        item_id: item.id,
        item_name: item.name,
        unit: item.unit,
        kind: 'out',
        quantity: 1,
        occurred_on: '2026-12-10',
        comment: 'Ménage',
        day: '2026-12-10',
        created_at: '2026-12-11T05:00:00.000Z',
      } as const
      const s = yield* HtmlScene.make(StockNoDeps, { query: '', today: '2026-12-10', canManage: true })
      s.loaded('stock', page)
        .resolve(SetCrumb, undefined)
        .expectMount(DrawStock({ plot: { _tag: 'Levels', levels: page.levels } }))
        .loaded('notifications', { items: [notification], total: 1 })
        .expect(Locator.text('Mouvements de stock refusés'))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Marquer comme lue la notification Couette' }))
        .expectExact(NotificationsRead)
        .resolve(NotificationsRead, { ok: true })
        .loaded('notifications', { items: [], total: 0 })
        .expect(Locator.text('Notification marquée comme lue.'))
        .toExist()
    }),
  )
})

describe('Reprise des stocks', () => {
  const draft = {
    id: 'd1',
    item_id: 'i1',
    name: 'Couette',
    unit: 'pièces',
    kind: 'in',
    quantity: 6,
    quantity_before: 0,
    quantity_after: 6,
    current_quantity: 0,
    current_name: 'Couette',
    current_unit: 'pièces',
    occurred_on: '2026-12-10',
    expires_at: '2026-12-11T12:00:00Z',
    comment: 'Linge',
    stale: false,
  } as const
  const confirm = HtmlLocator.role('button', { name: 'Confirmer le mouvement de Couette' })
  test(
    'affiche la variation et la référence reçue après confirmation',
    scenario(function* () {
      const s = yield* HtmlScene.make(StockDraftsNoDeps, { itemId: item.id, today: '2026-12-10' })
      s.loaded('pending', { items: [draft], total: 1 })
        .expect(Locator.text('Stock 0 pièces → 6 pièces'))
        .toExist()
        .click(confirm)
        .expectExact(StockDecide)
        .expect(confirm)
        .toBeDisabled()
        .resolve(StockDecide, { movement_id: 'm1' })
        .emitted({ _tag: 'Changed', id: draft.id, state: 'applied' })
        .expect(Locator.text('Mouvement enregistré · Référence m1'))
        .toExist()
    }),
  )
  test(
    'une proposition périmée reste modifiable ou refusable',
    scenario(function* () {
      const s = yield* HtmlScene.make(StockDraftsNoDeps, { itemId: '', today: '2026-12-10' })
      s.loaded('pending', { items: [{ ...draft, stale: true }], total: 1 })
        .expect(confirm)
        .toBeAbsent()
        .expect(HtmlLocator.role('button', { name: 'Modifier le mouvement de Couette' }))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Refuser le mouvement de Couette' }))
        .resolve(StockDecide, { movement_id: null })
        .emitted({ _tag: 'Changed', id: draft.id, state: 'dismissed' })
        .expect(Locator.text('Proposition refusée. Stock inchangé.'))
        .toExist()
    }),
  )
  test(
    'un lien du Studio rétablit l’année, le graphique et son tableau',
    scenario(function* () {
      const s = yield* HtmlScene.make(StockDetailNoDeps, {
        id: item.id,
        today: '2026-12-10',
        query: 'annee=2025&graphique=mouvements',
      })
      const trend = movementYear(2025, 0, [{ month: '2025-02', kind: 'in', delta: 5 }], '2026-12-10')
      s.loaded('item', item)
        .resolve(SetCrumb, undefined)
        .loaded('categories', page)
        .loaded('movements', { items: [], total: 0 })
        .loaded('trend', trend)
        .expectMount(DrawStock({ plot: { _tag: 'Months', months: trend.months, threshold: 5, flows: true } }))
        .expect(Locator.text('Entrées +5'))
        .toExist()
        .expect(Locator.text('Consulter les chiffres par mois'))
        .toExist()
    }),
  )
})
