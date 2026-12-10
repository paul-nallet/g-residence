import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { Story } from 'effect/ui/testing'

import { scenario } from '../../testing/run.ts'
import { SetHashParams } from '../../effect/browser.ts'
import { ReportsMessage, ReportsNoDeps } from './Reports.ts'

const report = { from: '2026-11-30', to: '2026-12-06', total: 0, rows: [], tsv: '' }

describe('Reports', () => {
  test(
    'lit la semaine dans l’adresse et revient à la première page',
    scenario(function* () {
      const s = yield* Story.make(ReportsNoDeps, { query: 'semaine=2026-12-02&page=3', today: '2026-12-10' })
      assert.equal(s.model.week, '2026-11-30')
      assert.equal(s.model.page, 3)
      s.given(model => model, { report })
      s.send(ReportsMessage.ChangedWeek({ day: '2026-12-10' })).expectExact(SetHashParams)
      s.resolve(SetHashParams, undefined)
      assert.equal(s.model.week, '2026-12-07')
      assert.equal(s.model.page, 1)
      s.loaded('report', report)
    }),
  )
})
