import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { scenario } from '../../testing/run.ts'
import { options, task } from './testing/fixtures.ts'
import { SetHashParams, WriteSetting } from '../../effect/browser.ts'
import { CleaningCreate } from '../../api/cleaning.ts'
import { CleaningPlanningNoDeps, PlanningMessage } from './Planning.ts'
import { PlanEditor, PlanEditorEvents, PlanMessage } from './planEditors.ts'

const props = { today: '2026-12-11', query: 'vue=day' }

describe('Planning du ménage', () => {
  test(
    'sélectionne une tâche prévue et ouvre l’action groupée',
    scenario(function* () {
      const s = yield* Story.make(CleaningPlanningNoDeps, props)
      s.loaded('options', options).loaded('tasks', [task]).keepPending('readiness')
      s.send(PlanningMessage.Selected({ ids: ['t1'], checked: true }))
      assert.deepEqual(s.model.selected, ['t1'])
      s.send(PlanningMessage.Picked({ action: 'agent' }))
      assert.equal(s.model.bulk, 'agent')
      s.send(PlanningMessage.ChangedDate({ date: '2026-12-12' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined).keepPending('tasks').keepPending('readiness')
      assert.deepEqual(s.model.selected, [])
    }),
  )

  test(
    'affiche les ménages du jour avec leur case de sélection',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningPlanningNoDeps, props)
      s.loaded('options', options)
        .loaded('tasks', [task])
        .keepPending('readiness')
        .expect(Locator.text('Lot A201 · Bâtiment A'))
        .toExist()
        .expect(HtmlLocator.role('checkbox', { name: 'Sélectionner Lot A201 · Bâtiment A' }))
        .toExist()
    }),
  )

  test(
    'planifie les lots choisis en ignorant ceux déjà prévus',
    scenario(function* () {
      const s = yield* Story.make(PlanEditor, {
        options,
        day: '2026-12-11',
        agentId: '',
        remembered: '',
        lotIds: ['l1', 'l2'],
        type: null,
      })
      s.keepPending('movements').loaded('planned', [task])
      assert.equal(s.model.agent, 'a1')
      assert.equal(s.model.type, 'routine')
      s.send(PlanMessage.Submitted()).expectExact(CleaningCreate)
      s.resolve(CleaningCreate, { created: 1, skipped: [] })
        .emitted(PlanEditorEvents.Saved({ message: '1 tâche planifiée.' }))
        .expectExact(WriteSetting)
      s.resolve(WriteSetting, undefined)
    }),
  )
})
