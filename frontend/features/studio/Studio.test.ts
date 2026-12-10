import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { StockMove } from '../../api/stock.ts'
import { StudioAsk } from '../../api/studio.ts'
import { scenario } from '../../testing/run.ts'
import { CurrentRoute } from '../../effect/browser.ts'
import { StudioMessage, StudioNoDeps } from './Studio.ts'

const status = { available: true, provider: 'anthropic', model: 'claude-sonnet-5-5' }
const proposal = {
  kind: 'stock_movement',
  summary: 'Sortir 2 rouleaux',
  itemId: 'i1',
  movement: { kind: 'out', quantity: 2, occurred_on: '2026-12-10', comment: '' },
} as const

describe('AI Studio', () => {
  test(
    'envoie la conversation avec la route courante puis applique une proposition',
    scenario(function* () {
      const s = yield* Story.make(StudioNoDeps, {})
      s.loaded('status', status)
      s.send(StudioMessage.ChangedDraft({ draft: 'Quels articles manquent ?' }))
      s.send(StudioMessage.Submitted()).expectExact(CurrentRoute)
      s.resolve(CurrentRoute, '/stocks').expectExact(StudioAsk)
      s.resolve(StudioAsk, { text: 'Le papier manque.', steps: [], proposals: [proposal] })
      assert.equal(s.model.draft, '')
      assert.equal(s.model.entries.length, 2)
      s.send(StudioMessage.RequestedApply({ key: '1:0', proposal })).expectExact(StockMove)
      s.resolve(StockMove, { ok: true })
      assert.equal(s.model.states['1:0'], 'applied')
      assert.deepEqual(s.model.entries.at(-1), { _tag: 'Notice', content: 'Appliqué : Sortir 2 rouleaux' })
    }),
  )

  test(
    'explique comment activer le studio sans fournisseur',
    scenario(function* () {
      const s = yield* HtmlScene.make(StudioNoDeps, {})
      s.loaded('status', { available: false, provider: '', model: '' })
        .expect(Locator.text('Aucun fournisseur IA'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Envoyer' }))
        .toExist()
    }),
  )
})
