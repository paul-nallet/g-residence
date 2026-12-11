import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { scenario } from '../../testing/run.ts'
import { SetHashParams } from '../../effect/browser.ts'
import { CalendarMessage, CalendarNoDeps, periodOf } from './Calendar.ts'

const event = {
  id: 'e1',
  lotId: 'l1',
  lotNumber: '101',
  kind: 'entry',
  date: '2026-12-08',
  time: '10:00',
  duration: 0,
  status: 'planned',
  resident: 'Léa Martin',
  comment: '',
} as const

describe('Calendar', () => {
  test('borne la période à des semaines complètes', () => {
    assert.deepEqual(periodOf('week', '2026-12-10'), { from: '2026-12-07', to: '2026-12-13' })
    assert.deepEqual(periodOf('month', '2026-12-10'), { from: '2026-11-30', to: '2027-01-03' })
  })

  test(
    'ouvre un jour et l’écrit dans l’adresse',
    scenario(function* () {
      const s = yield* Story.make(CalendarNoDeps, { query: 'vue=month&date=2026-12-01', today: '2026-12-10' })
      assert.equal(s.model.view, 'month')
      s.loaded('events', [event])
      s.send(CalendarMessage.OpenedDay({ day: '2026-12-08' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.deepEqual(s.model, { date: '2026-12-08', view: 'day' })
      s.loaded('events', [event])
    }),
  )

  test(
    'signale un événement en retard',
    scenario(function* () {
      const s = yield* HtmlScene.make(CalendarNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('events', [event])
        .expect(Locator.text('En retard'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Aujourd’hui' }))
        .toExist()
    }),
  )
})
