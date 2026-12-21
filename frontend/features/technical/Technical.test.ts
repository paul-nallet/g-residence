import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { scenario } from '../../testing/run.ts'
import { WorkDetailNoDeps } from './WorkDetail.ts'
import { TechnicalDecideIntervention } from '../../api/technical.ts'
import { SetCrumb, SetHashParams } from '../../effect/browser.ts'
import { IssuesMessage, IssuesNoDeps } from './Issues.ts'
import { workDestinations } from './shared.ts'
import { WorksMessage, WorksNoDeps } from './Works.ts'

const work = {
  priority: 'normal',
  id: 'w1',
  title: 'Passage en LED',
  status: 'planned',
  planned_start: '2026-12-22',
  planned_end: '2026-12-26',
  actual_start: null,
  actual_end: null,
  locations: ['Hall A'],
  suppliers: [],
  next_intervention: null,
} as const
const empty = { items: [], total: 0, active: 1 }
const columns = ['to_plan', 'planned', 'in_progress', 'done', 'cancelled'] as const

describe('Technique', () => {
  test('propose les déplacements permis par le statut', () => {
    assert.deepEqual(workDestinations(work), ['to_plan', 'in_progress', 'done', 'cancelled'])
    assert.deepEqual(workDestinations({ ...work, status: 'done', actual_start: '2026-12-01' }), ['in_progress'])
  })

  test(
    'ouvre la confirmation d’un déplacement sur le tableau et refuse un déplacement interdit',
    scenario(function* () {
      const s = yield* Story.make(WorksNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('options', { locations: [], suppliers: [] })
      for (const column of columns)
        s.loaded(column, column === 'planned' ? { ...empty, items: [work], total: 1 } : empty)
      s.send(WorksMessage.Moved({ id: 'w1', from: 'planned', to: 'in_progress' }))
      assert.deepEqual(s.model.editing, { _tag: 'Move', id: 'w1', target: 'in_progress' })
      s.send(WorksMessage.ClosedEditor())
      s.send(WorksMessage.Moved({ id: 'w1', from: 'planned', to: 'planned' }))
      assert.equal(s.model.editing, null)
    }),
  )

  test(
    'conserve le lot pendant la recherche et réinitialise la pagination au retrait du filtre',
    scenario(function* () {
      const s = yield* Story.make(IssuesNoDeps, { query: 'lot=l1&page=2', today: '2026-12-10' })
      s.loaded('issues', { items: [], open: 0, total: 0 })
      s.send(IssuesMessage.ChangedSearch({ q: 'fuite' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.lotId, 'l1')
      s.loaded('issues', { items: [], open: 0, total: 0 })
      s.send(IssuesMessage.ChangedPage({ page: 2 })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      s.loaded('issues', { items: [], open: 0, total: 0 })
      s.send(IssuesMessage.ClearedLot()).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      s.loaded('issues', { items: [], open: 0, total: 0 })
      assert.equal(s.model.page, 1)
      assert.equal(s.model.lotId, '')
      assert.equal(s.model.q, 'fuite')
    }),
  )

  test(
    'propose de créer des travaux pour un signalement ouvert',
    scenario(function* () {
      const s = yield* HtmlScene.make(IssuesNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('issues', {
        items: [
          {
            priority: 'urgent',
            id: 'i1',
            title: 'Fuite sous l’évier',
            description: '',
            reported_on: '2026-12-09',
            location: { ref: 'lot:l1', label: 'Lot A105', archived: false },
            status: 'open',
            work_id: null,
            work_title: null,
            actor: 'Julien Morel',
            cleaning_task_id: null,
          },
        ],
        total: 1,
        open: 1,
      })
        .expect(HtmlLocator.role('button', { name: 'Créer des travaux pour Fuite sous l’évier' }))
        .toExist()
        .expect(Locator.text('Urgente'))
        .toExist()
    }),
  )
})

const draft = {
  id: 'p1',
  work_id: work.id,
  work_title: work.title,
  starts_at: '2026-12-11T13:00:00.000Z',
  duration: 45,
  supplier_id: null,
  supplier: null,
  report: '',
  expires_at: '2026-12-11T10:00:00.000Z',
  stale: false,
}
const detail = {
  ...work,
  description: '',
  locations: [],
  notes: [],
  issues: [],
  interventions: [],
  proposal: draft,
  usual_supplier_id: null,
  usual_duration: 45,
}

describe('Reprise d’une intervention', () => {
  test(
    'confirme uniquement la référence et affiche le résultat du serveur',
    scenario(function* () {
      const s = yield* HtmlScene.make(WorkDetailNoDeps, { id: work.id, today: '2026-12-10' })
      const approve = HtmlLocator.role('button', { name: 'Confirmer l’intervention' })
      s.loaded('work', detail)
        .resolve(SetCrumb, undefined)
        .expect(Locator.text('Intervention à confirmer'))
        .toExist()
        .click(approve)
        .expectExact(TechnicalDecideIntervention)
        .expect(approve)
        .toBeDisabled()
        .resolve(TechnicalDecideIntervention, { state: 'approved', intervention_id: 'i1' })
        .expect(Locator.text('Intervention planifiée · Référence i1'))
        .toExist()
    }),
  )

  test(
    'une proposition périmée reste modifiable et refusable sans confirmation possible',
    scenario(function* () {
      const s = yield* HtmlScene.make(WorkDetailNoDeps, { id: work.id, today: '2026-12-10' })
      s.loaded('work', { ...detail, proposal: { ...draft, stale: true } })
        .resolve(SetCrumb, undefined)
        .expect(HtmlLocator.role('button', { name: 'Confirmer l’intervention' }))
        .toBeAbsent()
        .expect(HtmlLocator.role('button', { name: 'Modifier la proposition' }))
        .toExist()
        .click(HtmlLocator.role('button', { name: 'Refuser' }))
        .resolve(TechnicalDecideIntervention, { state: 'rejected', intervention_id: null })
        .expect(Locator.text('Proposition refusée. Aucune intervention créée.'))
        .toExist()
    }),
  )
})
