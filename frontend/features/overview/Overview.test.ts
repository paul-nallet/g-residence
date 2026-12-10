import { describe, test } from 'node:test'

import { Locator } from 'effect/ui/testing'
import { HtmlScene } from 'effect/ui/html/testing'

import { OverviewNoDeps } from './Overview.ts'
import { me, scenario } from '../../testing/run.ts'

const cleaner = { ...me, name: 'Fatou Diallo', role: 'cleaner' } as const

describe('Vue d’ensemble', () => {
  test(
    'n’interroge que les données du ménage pour un agent et signale qu’il est à jour',
    scenario(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { me: cleaner, today: '2026-12-10', query: '' })
      s.loaded('lots', { items: [], total: 4, page: 1, pageSize: 20 })
        .loaded('occupied', { items: [], total: 3, page: 1, pageSize: 20 })
        .loaded('events', [])
        .loaded('cleaning', [])
        .loaded('late', [])
        .expect(Locator.text('Bonjour Fatou Diallo'))
        .toExist()
        .expect(Locator.text('Tout est à jour'))
        .toExist()
        .expect(Locator.text('75 %'))
        .toExist()
    }),
  )
})
