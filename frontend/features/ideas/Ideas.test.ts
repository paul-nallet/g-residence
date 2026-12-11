import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Effect, type Scope } from 'effect'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { FeedbackCreate as CreateFeedback } from '../../api/feedback.ts'
import { IdeasMessage, IdeasNoDeps } from './Ideas.ts'

const me = {
  id: 'u1',
  name: 'Paul',
  email: 'paul@example.com',
  role: 'manager',
  residenceId: 'r1',
  residenceName: 'Résidence',
} as const
const page = {
  items: [
    { id: 'f1', kind: 'bug', message: 'Le bouton ne répond pas', author: 'Léa', created_at: '2026-12-03T10:00:00Z' },
  ],
  total: 1,
} as const

const run = (body: Effect.Effect<void, unknown, Scope.Scope>) => Effect.runPromise(Effect.scoped(body))

describe('Ideas', () => {
  test('filtre par type et revient à la première page', () => {
    return run(
      Effect.gen(function* () {
        const s = yield* Story.make(IdeasNoDeps, { me })
        s.given(model => ({ ...model, page: 3 }), { feedback: page })
        s.send(IdeasMessage.UpdatedFilter({ filter: 'bug' }))
        assert.equal(s.model.filter, 'bug')
        assert.equal(s.model.page, 1)
        s.loaded('feedback', page)
      }),
    )
  })

  test('envoie un retour et confirme', () => {
    return run(
      Effect.gen(function* () {
        const s = yield* Story.make(IdeasNoDeps, { me })
        s.given(model => model, { feedback: page })
        s.send(IdeasMessage.RequestedOpenEditor())
        s.send(IdeasMessage.UpdatedEditorMessage({ message: 'Ajouter un export' }))
        s.send(IdeasMessage.SubmittedEditor()).expectExact(CreateFeedback)
        assert.deepEqual(s.pending[0]?.command.args, { payload: { kind: 'idea', message: 'Ajouter un export' } })
        s.resolve(CreateFeedback, { ok: true })
        assert.equal(s.model.editing, false)
        assert.equal(s.model.success, 'Merci, votre retour a bien été envoyé.')
      }),
    )
  })

  test('affiche les retours et masque l’auteur à l’agent de ménage', () => {
    return run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(IdeasNoDeps, { me: { ...me, role: 'cleaner' } })
        s.loaded('feedback', page)
          .expect(HtmlLocator.role('heading', { name: 'Boîte à idées' }))
          .toExist()
          .expect(Locator.text('Le bouton ne répond pas'))
          .toExist()
          .expect(HtmlLocator.role('columnheader', { name: 'Auteur' }))
          .toBeAbsent()
      }),
    )
  })
})
