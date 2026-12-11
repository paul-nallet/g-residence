import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { detail } from './testing/fixtures.ts'
import { me, scenario } from '../../testing/run.ts'
import { SetCrumb } from '../../effect/browser.ts'
import { CleaningItem as SetItem } from '../../api/cleaning.ts'
import { applyOps } from '../../lib/cleaningOps.ts'
import { CleaningTaskDetailNoDeps, TaskMessage } from './Task.ts'

const props = { id: 't1', me, today: '2026-12-11' }

describe('Tâche de ménage', () => {
  test('applique les actions en attente à la copie locale', () => {
    const result = applyOps(
      detail,
      [{ id: 'o1', taskId: 't1', at: '2026-12-11T08:00:00Z', kind: 'item', itemId: 'i1', state: 'done', note: '' }],
      'Fatou Diallo',
    )
    assert.equal(result.items[0]?.state, 'done')
    assert.equal(result.task.handled, 1)
  })

  test(
    'coche un point en ligne puis efface l’état provisoire',
    scenario(function* () {
      const s = yield* Story.make(CleaningTaskDetailNoDeps, props)
      s.keepPending('options')
      s.loaded('online', detail).expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined).keepPending('sameDay')
      const first = detail.items[0]!
      s.send(TaskMessage.SetState({ item: first, state: 'done' })).expectExact(SetItem)
      assert.equal(s.model.overrides['i1'], 'done')
      s.resolve(SetItem, { ok: true })
      assert.deepEqual(s.model.overrides, {})
    }),
  )

  test(
    'affiche la checklist et la consigne',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningTaskDetailNoDeps, props)
      s.keepPending('options')
        .loaded('online', detail)
        .resolve(SetCrumb, undefined)
        .keepPending('sameDay')
        .expect(Locator.text('Clé à l’accueil'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Fait : Aspirer les sols' }))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Terminer le ménage' }))
        .toExist()
    }),
  )
})
