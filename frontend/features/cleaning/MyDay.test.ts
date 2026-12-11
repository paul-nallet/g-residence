import { describe, test } from 'node:test'

import { Locator } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { CleaningMyDayNoDeps } from './MyDay.ts'
import { detail } from './testing/fixtures.ts'
import { me, scenario } from '../../testing/run.ts'

const props = { me, today: '2026-12-11', query: '' }

describe('Ma journée', () => {
  test(
    'affiche le prochain lot et l’avancement',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningMyDayNoDeps, props)
      s.loaded('day', { value: { day: '2026-12-11', tasks: [detail] }, savedAt: null, loadedAt: 0 })
        .expect(Locator.text('Prochain lot'))
        .toExist()
        .expect(HtmlLocator.role('link', { name: 'Ouvrir Lot A201 · Bâtiment A' }))
        .toExist()
        .expect(Locator.text('Consigne : Clé à l’accueil'))
        .toExist()
    }),
  )

  test(
    'affiche la copie locale hors ligne',
    scenario(function* () {
      const s = yield* HtmlScene.make(CleaningMyDayNoDeps, props)
      s.loaded('day', {
        value: { day: '2026-12-11', tasks: [detail] },
        savedAt: '2026-12-11T07:30:00Z',
        loadedAt: 0,
      })
        .expect(Locator.text('Hors ligne · données enregistrées', { exact: false }))
        .toExist()
    }),
  )
})
