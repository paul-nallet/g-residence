import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Form, FormEvents } from 'effect/ui/kit'
import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { StockDecide } from '../../api/stock.ts'
import { SkillsDecide } from '../../api/skills.ts'
import { scenario } from '../../testing/run.ts'
import { CurrentRoute } from '../../effect/browser.ts'
import { RefreshStocks, StudioActionRun, StudioAskStream, StudioMessage, StudioNoDeps } from './Studio.ts'

const status = { available: true, provider: 'anthropic', model: 'claude-sonnet-5-5', actions: [] }
const skill = { skill: 'stocks' as const, version: 1, content: 'Procédure', pending: null }
const proposal = {
  kind: 'stock_movement',
  summary: 'Sortir 2 rouleaux',
  draft: {
    id: 'p1',
    item_id: 'i1',
    name: 'Papier',
    unit: 'rouleaux',
    quantity_before: 5,
    current_quantity: 5,
    current_name: 'Papier',
    current_unit: 'rouleaux',
    quantity_after: 3,
    expires_at: '2026-12-11T00:00:00Z',
    stale: false,
    kind: 'out',
    quantity: 2,
    occurred_on: '2026-12-10',
    comment: '',
  },
} as const

describe('AI Studio', () => {
  test(
    'envoie la conversation avec la route courante puis applique une proposition',
    scenario(function* () {
      const s = yield* Story.make(StudioNoDeps, { canManage: true })
      s.loaded('pending', [])
      s.loaded('skill', skill)
      s.loaded('status', status)
      s.send(StudioMessage.ChangedDraft({ draft: 'Quels articles manquent ?' }))
      s.send(StudioMessage.Submitted()).expectExact(CurrentRoute)
      s.resolve(CurrentRoute, '/stocks').expectExact(StudioAskStream)
      s.next(StudioAskStream, StudioMessage.Streamed({ text: 'Le ' }))
      s.next(StudioAskStream, StudioMessage.Streamed({ text: 'papier manque.' }))
      assert.equal(s.model.entries.at(-1)?._tag, 'Assistant')
      assert.equal(
        s.model.entries.at(-1)?._tag === 'Assistant' ? s.model.entries.at(-1)?.content : '',
        'Le papier manque.',
      )
      s.next(
        StudioAskStream,
        StudioMessage.Answered({ content: 'Le papier manque.', steps: [], proposals: [proposal] }),
      )
      s.end(StudioAskStream)
      s.resolve(RefreshStocks, undefined)
      assert.equal(s.model.draft, '')
      assert.equal(s.model.entries.length, 2)
      assert.equal(s.model.streaming, false)
      s.send(StudioMessage.RequestedApply({ key: '1:0', proposal })).expectExact(StockDecide)
      s.resolve(StockDecide, { movement_id: 'm1' })
      assert.equal(s.model.states['1:0'], 'applied')
      assert.deepEqual(s.model.entries.at(-1), {
        _tag: 'Notice',
        content: 'Appliqué : Sortir 2 rouleaux · Référence m1',
      })
    }),
  )

  test(
    'envoie avec Entrée et laisse Maj+Entrée pour une nouvelle ligne',
    scenario(function* () {
      const s = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
      s.loaded('pending', [])
      s.loaded('skill', skill)
      s.loaded('status', status)
      const textbox = HtmlLocator.role('textbox', { name: 'Message' })
      s.type(textbox, 'Quels articles manquent ?')
      s.keydown(textbox, 'Enter', { shift: true })
      assert.equal(s.defaultPrevented, false)
      s.expectIgnored().expect(textbox).toHaveValue('Quels articles manquent ?')
      s.keydown(textbox, 'Enter')
      assert.equal(s.defaultPrevented, true)
      s.expectExact(CurrentRoute).resolve(CurrentRoute, 'stock')
      s.expectExact(StudioAskStream)
        .next(StudioAskStream, StudioMessage.Streamed({ text: 'Le papier ' }))
        .expect(Locator.text('Le papier'))
        .toExist()
        .next(StudioAskStream, StudioMessage.Streamed({ text: 'manque.' }))
        .expect(Locator.text('Le papier manque.'))
        .toExist()
        .next(StudioAskStream, StudioMessage.Answered({ content: 'Le papier manque.', steps: [], proposals: [] }))
        .end(StudioAskStream)
        .expect(Locator.text('Le papier manque.'))
        .toExist()
    }),
  )

  test(
    'montre les sources fournies par le serveur avec un lien vers les travaux',
    scenario(function* () {
      const s = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
      const issues = {
        lot: { id: 'l1', number: '101', archived: 0 },
        total: 1,
        items: [
          {
            id: 'i1',
            title: 'Fuite au plafond',
            priority: 'urgent',
            reported_on: '2026-12-09',
            work_id: 'w1',
            work_title: 'Recherche de fuite',
          },
        ],
      } as const
      s.loaded('pending', [])
      s.loaded('skill', skill)
      s.loaded('status', status)
        .type(HtmlLocator.role('textbox', { name: 'Message' }), 'Y a-t-il déjà des travaux ?')
        .childEmit(Form, '', FormEvents.Submitted({ fields: {}, entries: [] }))
        .resolve(CurrentRoute, 'lots/l1')
        .next(StudioAskStream, StudioMessage.Streamed({ text: 'Des travaux sont associés.' }))
        .next(
          StudioAskStream,
          StudioMessage.Answered({
            content: 'Des travaux sont associés.',
            steps: [{ tool: 'signalements_lot', label: 'Signalements ouverts du lot', ok: true, issues }],
            proposals: [],
          }),
        )
        .end(StudioAskStream)
        .expect(Locator.text('Signalements ouverts · Lot 101'))
        .toExist()
        .expect(Locator.text('Fuite au plafond'))
        .toExist()
        .expect(HtmlLocator.role('link', { name: 'Voir 1 signalement ouvert' }))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Appliquer' }))
        .toBeAbsent()
    }),
  )

  test(
    'propose la recherche directe sans fournisseur',
    scenario(function* () {
      const s = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
      s.loaded('pending', [])
      s.loaded('skill', skill)
      s.loaded('status', { available: false, provider: '', model: '', actions: [] })
        .expect(HtmlLocator.role('link', { name: 'Rechercher un lot et vérifier ses signalements' }))
        .toExist()
        .expect(Locator.text('Aucun fournisseur IA'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Envoyer' }))
        .toExist()
    }),
  )
})

test(
  'le gestionnaire envoie une proposition depuis la fiche active sans remplir la saisie',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, {
      canManage: true,
      page: 'stock/c',
      label: 'Serviettes',
      today: '2026-12-10',
    })
    scene.loaded('pending', [])
    scene
      .loaded('skill', skill)
      .loaded('status', status)
      .click(HtmlLocator.role('button', { name: 'Stocks' }))
      .expect(Locator.text('Serviettes'))
      .toExist()
      .expect(HtmlLocator.role('button', { name: 'Mes mouvements à confirmer' }))
      .toExist()
      .click(HtmlLocator.role('button', { name: 'Mouvements' }))
      .expect(Locator.text('Montre les mouvements mensuels de cet article.'))
      .toExist()
      .expect(HtmlLocator.role('textbox', { name: 'Message' }))
      .toHaveValue('')
      .expect(Locator.text('Analyse en cours…'))
      .toExist()
      .resolve(CurrentRoute, 'stock/c')
      .next(StudioAskStream, StudioMessage.Streamed({ text: 'Voici les mouvements.' }))
      .next(StudioAskStream, StudioMessage.Answered({ content: 'Voici les mouvements.', steps: [], proposals: [] }))
      .end(StudioAskStream)
      .expect(Locator.text('Voici les mouvements.'))
      .toExist()
  }),
)

test(
  'le rôle ménage ne voit pas la compétence Stocks',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: false })
    scene
      .loaded('status', status)
      .expect(HtmlLocator.role('button', { name: 'Stocks' }))
      .toBeAbsent()
  }),
)

test(
  'la reprise actualise les brouillons à l’ouverture même sans fournisseur',
  scenario(function* () {
    const s = yield* Story.make(StudioNoDeps, { canManage: true, today: '2026-12-10', page: 'stock' })
    s.loaded('pending', [])
    s.loaded('skill', skill)
    s.loaded('status', { available: false, provider: '', model: '', actions: [] })
    s.send(StudioMessage.ToggledPending()).expectExact(RefreshStocks)
    s.resolve(RefreshStocks, undefined)
    assert.equal(s.model.pendingStocks, true)
    s.send(StudioMessage.ToggledPending())
    assert.equal(s.model.pendingStocks, false)
  }),
)

test(
  'le gestionnaire publie une amélioration de compétence proposée',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: true, page: 'stock' })
    const pending = {
      id: 's1',
      version: 2,
      content: '# Stocks et mouvements · version 2\n\n## Règles apprises\n\n- Règle test.',
      summary: 'Règle test.',
      created_at: '2026-12-10T10:00:00.000Z',
    }
    scene.loaded('pending', [])
    scene.loaded('status', status)
    scene.loaded('skill', { skill: 'stocks', version: 1, content: 'Procédure', pending })
    scene
      .expect(Locator.text('Compétence Stocks · v1'))
      .toExist()
      .expect(Locator.text('Amélioration proposée · v2'))
      .toExist()
      .click(HtmlLocator.role('button', { name: 'Publier la compétence' }))
      .expectExact(SkillsDecide)
      .resolve(SkillsDecide, { skill: 'stocks', version: 2, content: pending.content, pending: null })
      .loaded('skill', { skill: 'stocks', version: 2, content: pending.content, pending: null })
      .expect(Locator.text('Compétence Stocks · v2'))
      .toExist()
  }),
)

test(
  'le gestionnaire applique une action proposée après confirmation',
  scenario(function* () {
    const s = yield* Story.make(StudioNoDeps, { canManage: true })
    s.loaded('pending', [])
    s.loaded('skill', skill)
    s.loaded('status', status)
    const action = {
      kind: 'action',
      summary: 'Créer · Bâtiments',
      group: 'buildings',
      endpoint: 'create',
      request: { payload: { name: 'Bâtiment C' } },
    } as const
    s.send(StudioMessage.Answered({ content: 'Je peux créer le bâtiment.', steps: [], proposals: [action] }))
    s.send(StudioMessage.RequestedApply({ key: '0:0', proposal: action })).expectExact(StudioActionRun)
    s.resolve(StudioActionRun, { ok: true, error: '', value: { ok: true } })
    assert.deepEqual(s.model.entries.at(-1), {
      _tag: 'Notice',
      content: 'Appliqué : Créer · Bâtiments',
    })
  }),
)

test(
  'le gestionnaire manipule les données depuis le panneau du Studio',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
    scene.loaded('pending', [])
    scene.loaded('skill', skill)
    scene.loaded('status', {
      ...status,
      actions: [
        {
          group: 'buildings',
          endpoint: 'create',
          label: 'Créer · Bâtiments',
          method: 'POST',
          path: '/api/buildings',
          fields: ['payload'],
        },
      ],
    })
    scene
      .click(HtmlLocator.role('button', { name: 'Données' }))
      .expect(Locator.text('Données de la résidence'))
      .toExist()
      .change(HtmlLocator.role('combobox', { name: 'Action' }), 'buildings/create')
      .type(HtmlLocator.role('textbox', { name: 'Requête JSON' }), '{"payload":{"name":"Bâtiment C"}}')
      .click(HtmlLocator.role('button', { name: 'Exécuter l’action' }))
      .expectExact(StudioActionRun)
      .resolve(StudioActionRun, { ok: true, error: '', value: null })
      .expect(Locator.text('Action exécutée.'))
      .toExist()
  }),
)

test(
  'le gestionnaire consulte une lecture depuis le panneau Données',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
    scene.loaded('pending', [])
    scene.loaded('skill', skill)
    scene.loaded('status', {
      ...status,
      actions: [
        {
          group: 'buildings',
          endpoint: 'list',
          label: 'Lister · Bâtiments',
          method: 'GET',
          path: '/api/buildings',
          fields: [],
        },
      ],
    })
    scene
      .click(HtmlLocator.role('button', { name: 'Données' }))
      .change(HtmlLocator.role('combobox', { name: 'Action' }), 'buildings/list')
      .click(HtmlLocator.role('button', { name: 'Exécuter l’action' }))
      .expectExact(StudioActionRun)
      .resolve(StudioActionRun, { ok: true, error: '', value: [{ id: 'b1', name: 'Bâtiment A' }] })
      .expect(Locator.text('Bâtiment A'))
      .toExist()
  }),
)

test(
  'la requête exacte d’une action générique reste visible avant confirmation',
  scenario(function* () {
    const action = {
      kind: 'action',
      summary: 'Créer · Bâtiments',
      group: 'buildings',
      endpoint: 'create',
      request: { payload: { name: 'Bâtiment C' } },
    } as const
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: true })
    scene.loaded('pending', [])
    scene.loaded('skill', skill)
    scene.loaded('status', status)
    scene
      .type(HtmlLocator.role('textbox', { name: 'Message' }), 'Ajoute le bâtiment C.')
      .childEmit(Form, '', FormEvents.Submitted({ fields: {}, entries: [] }))
      .resolve(CurrentRoute, 'overview')
      .next(StudioAskStream, StudioMessage.Answered({ content: 'Proposition prête.', steps: [], proposals: [action] }))
      .end(StudioAskStream)
      .expect(Locator.text('{"payload":{"name":"Bâtiment C"}}'))
      .toExist()
  }),
)

test(
  'les interventions en attente restent visibles depuis Stocks',
  scenario(function* () {
    const scene = yield* HtmlScene.make(StudioNoDeps, { canManage: true, page: 'stock' })
    scene.loaded('pending', [
      { id: 'p1', work_id: 'w1', work_title: 'Chaudière', starts_at: '2026-12-11T09:00:00.000Z' },
    ])
    scene.loaded('skill', skill)
    scene.loaded('status', status)
    scene.expect(Locator.text('Interventions à reprendre')).toExist()
  }),
)
