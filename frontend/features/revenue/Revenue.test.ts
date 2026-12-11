import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { scenario } from '../../testing/run.ts'
import { CopyText, SetCrumb } from '../../effect/browser.ts'
import { RevenueNoDeps } from './Revenue.ts'
import { YearRecapMessage, YearRecapNoDeps } from './YearRecap.ts'

const source = {
  id: 's1',
  name: 'Café',
  description: '',
  vat_mode: 'ttc',
  vat_rate: 1000,
  latest_period: '2026-11',
  latest_amount: 12000,
  latest_vat_mode: 'ttc',
  month_amount: null,
  month_vat_mode: null,
} as const
const twelve = Array.from({ length: 12 }, () => 0)
const recap = {
  year: 2026,
  rows: [],
  net: { months: twelve, total: 0 },
  gross: { months: twelve, total: 0 },
  vat: { months: twelve, total: 0 },
  tsv: 'Source\tjanv.',
}

describe('Revenue', () => {
  test(
    'propose de saisir le mois suivi',
    scenario(function* () {
      const s = yield* HtmlScene.make(RevenueNoDeps, { query: '', today: '2026-12-10' })
      s.loaded('sources', { items: [source], total: 1, pending: 1, month_net: 0, month_gross: 0 })
        .expect(HtmlLocator.role('button', { name: 'Saisir Café' }))
        .toExist()
        .expect(Locator.text('À saisir'))
        .toExist()
    }),
  )

  test(
    'propose une copie manuelle quand le presse-papiers est refusé',
    scenario(function* () {
      const s = yield* Story.make(YearRecapNoDeps, { today: '2026-12-10' })
      s.expectExact(SetCrumb)
      s.resolve(SetCrumb, undefined)
      s.loaded('recap', recap)
      s.send(YearRecapMessage.RequestedCopy({ text: recap.tsv })).expectExact(CopyText)
      s.resolve(CopyText, false)
      assert.equal(s.model.manual, true)
    }),
  )
})
