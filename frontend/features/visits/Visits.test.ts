import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { raisePoint } from './points.ts'
import { scenario } from '../../testing/run.ts'
import { VisitDetailNoDeps } from './VisitDetail.ts'
import { VisitsMessage, VisitsNoDeps } from './Visits.ts'
import { SetCrumb, SetHashParams } from '../../effect/browser.ts'

const summary = {
  id: 'v1',
  template_id: 't1',
  name: 'Tournée mensuelle',
  building_id: 'b1',
  building: 'Bâtiment A',
  frequency: 'monthly',
  scheduled_on: '2026-12-01',
  status: 'planned',
  completed_on: null,
  actor: '',
  report: '',
  total: 2,
  handled: 1,
  anomalies: 1,
} as const
const point = (id: string, state: 'pending' | 'issue') => {
  return {
    id,
    zone: 'Hall et accès',
    label: 'Point ' + id,
    location: null,
    state,
    note: state === 'issue' ? 'Porte abîmée' : '',
    issue_id: null,
    actor: '',
    checked_at: null,
  }
}

describe('Visites techniques', () => {
  test(
    'passe aux échéances et filtre par statut',
    scenario(function* () {
      const s = yield* Story.make(VisitsNoDeps, { query: 'statut=done', today: '2026-12-10' })
      assert.equal(s.model.status, 'done')
      s.keepPending('visits').keepPending('due').keepPending('buildings')
      s.send(VisitsMessage.ChangedView({ view: 'echeances' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.view, 'echeances')
      s.send(VisitsMessage.ChangedStatus({ status: 'all' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.status, 'all')
      s.keepPending('visits')
    }),
  )

  test(
    'signale le retard d’une visite prévue',
    scenario(function* () {
      const s = yield* HtmlScene.make(VisitsNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('visits', { items: [summary], total: 1 })
        .loaded('due', { items: [], total: 0 })
        .loaded('buildings', [])
        .expect(Locator.text('En retard'))
        .toExist()
        .expect(HtmlLocator.role('link', { name: 'Tournée mensuelle' }))
        .toExist()
    }),
  )

  test(
    'bloque la fin de visite tant qu’un point reste à vérifier',
    scenario(function* () {
      const s = yield* HtmlScene.make(VisitDetailNoDeps, { id: 'v1', today: '2026-12-10' })
      s.loaded('visit', { ...summary, points: [point('p1', 'issue'), point('p2', 'pending')] })
        .resolve(SetCrumb, undefined)
        .expect(HtmlLocator.role('button', { name: 'Terminer la visite' }))
        .toBeDisabled()
        .expect(Locator.text('Porte abîmée'))
        .toExist()
    }),
  )

  test('remonte un point dans la tournée', () => {
    const points = [
      { zone: 'A', label: 'Un', location: null },
      { zone: 'B', label: 'Deux', location: null },
    ]
    assert.deepEqual(
      raisePoint(points, 1).map(item => item.label),
      ['Deux', 'Un'],
    )
    assert.equal(raisePoint(points, 0), points)
  })
})
