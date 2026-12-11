import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { scenario } from '../../testing/run.ts'
import { HtmlCommand } from 'effect/ui/html'
import { Checklist, ChecklistEvents, ChecklistMessage, pointsOf } from './checklist.ts'
import { CleaningTemplateDetailNoDeps, CleaningTemplatesNoDeps } from './Templates.ts'

const template = {
  id: 't1',
  name: 'Ménage standard',
  is_default: true,
  default_type: null,
  items: [
    { kind: 'task', label: 'Aspirer les sols' },
    { kind: 'check', label: 'Ampoules fonctionnelles' },
  ],
  lot_ids: ['l1'],
} as const
const options = {
  lots: [
    { id: 'l1', number: 'A101', building_name: 'Bâtiment A', template_id: 't1', cleanliness: 'clean', occupied: true },
  ],
  places: [],
  agents: [],
  templates: [template],
} as const

describe('Fiches de ménage', () => {
  test('ignore les lignes vides et range les points par nature', () => {
    assert.deepEqual(
      pointsOf([
        { kind: 'check', label: ' Ampoules ' },
        { kind: 'task', label: '' },
        { kind: 'task', label: 'Sols' },
      ]),
      [
        { kind: 'task', label: 'Sols' },
        { kind: 'check', label: 'Ampoules' },
      ],
    )
  })

  test(
    'colle une liste en créant un point par ligne',
    scenario(function* () {
      const s = yield* Story.make(Checklist, { points: [{ kind: 'task', label: 'Sols' }], description: '' })
      s.send(ChecklistMessage.Pasted({ key: 'p0', lines: [' et murs', 'Vitres', 'Poubelles'] }))
        .emitted(
          ChecklistEvents.Changed({
            points: [
              { kind: 'task', label: 'Sols et murs' },
              { kind: 'task', label: 'Vitres' },
              { kind: 'task', label: 'Poubelles' },
            ],
          }),
        )
        .resolve(HtmlCommand.Focus, { found: true })
      assert.deepEqual(
        s.model.rows.map(row => row.label),
        ['Sols et murs', 'Vitres', 'Poubelles'],
      )
      s.send(ChecklistMessage.Picked({ key: 'p1', action: 'switch' })).emitted(
        ChecklistEvents.Changed({
          points: [
            { kind: 'task', label: 'Sols et murs' },
            { kind: 'task', label: 'Poubelles' },
            { kind: 'check', label: 'Vitres' },
          ],
        }),
      )
      assert.equal(s.model.rows[1]?.kind, 'check')
    }),
  )

  test(
    'liste les fiches et leurs lots',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningTemplatesNoDeps, {})
      s.loaded('options', options)
        .expect(HtmlLocator.role('link', { name: 'Ménage standard' }))
        .toExist()
        .expect(Locator.text('Tous les lots sans fiche spécifique et A101'))
        .toExist()
    }),
  )

  test(
    'signale une fiche supprimée',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningTemplateDetailNoDeps, { id: 'absente' })
      s.loaded('options', options).expect(Locator.text('Cette fiche n’existe plus.')).toExist()
    }),
  )
})
