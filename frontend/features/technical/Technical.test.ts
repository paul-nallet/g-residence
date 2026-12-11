import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { scenario } from '../../testing/run.ts'
import { IssuesNoDeps } from './Issues.ts'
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
