import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { Story } from 'effect/ui/testing'
import { HtmlServer } from 'effect/ui/html'
import { Effect } from 'effect'

import { scenario } from '../testing/run.ts'
import { Picker, PickerEvents, PickerMessage } from './Picker.ts'

const items = [
  { value: 'a101', label: 'Lot A101', group: 'Lots' },
  { value: 'laverie', label: 'Laverie', group: 'Parties communes' },
]

describe('Picker', () => {
  test(
    'traduit le choix multiple en cases cochées ou décochées',
    scenario(function* () {
      const s = yield* Story.make(Picker, { label: 'Lieux', items, value: ['a101'], multiple: true })
      s.send(PickerMessage.PickedValue({ value: ['a101', 'laverie'] })).emitted(
        PickerEvents.Toggled({ value: 'laverie', checked: true }),
      )
      s.send(PickerMessage.PickedValue({ value: [] })).emitted(PickerEvents.Toggled({ value: 'a101', checked: false }))
    }),
  )

  test(
    'ne relaie la recherche serveur que pour une saisie',
    scenario(function* () {
      const s = yield* Story.make(Picker, { label: 'Article', items, value: [], multiple: false, remote: true })
      s.send(PickerMessage.RequestedText({ text: 'épon', typed: true })).emitted(
        PickerEvents.Searched({ text: 'épon' }),
      )
      s.send(PickerMessage.RequestedText({ text: 'Laverie', typed: false }))
      assert.equal(s.model.text, 'Laverie')
      s.send(PickerMessage.PickedValue({ value: ['laverie'] })).emitted(PickerEvents.Picked({ value: 'laverie' }))
    }),
  )

  test('affiche les valeurs choisies en puces retirables', async () => {
    const { html } = await Effect.runPromise(
      HtmlServer.renderToHtml(Picker, { label: 'Lieux', items, value: ['laverie'], multiple: true }),
    )
    assert.match(html, /role="combobox"/)
    assert.match(html, /aria-label="Retirer Laverie"/)
  })
})
