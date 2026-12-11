import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { Effect, Schema } from 'effect'
import { UiSchema, type View } from 'effect/ui'
import { Html, HtmlServer } from 'effect/ui/html'

import { NavLinks } from './NavLinks.ts'
import { ToggleButton } from './Button.ts'
import { MultiSegmented } from './Segmented.ts'
import { CheckboxList, IntegerField } from './Fields.ts'

const Message = UiSchema.TaggedEnum({ Noop: {} })
const noop = Message.Noop()

const render = (view: (h: Html.H<typeof Message.Type>) => View.Content<typeof Message.Type>) => {
  const Demo = Html.component({ name: 'Demo', model: Schema.Null, message: Message }).make({
    init: () => null,
    update: { Noop: $ => $.model },
    view: h => view(h),
  })
  return Effect.runPromise(HtmlServer.renderToHtml(Demo, {})).then(result => result.html)
}

describe('Vues du kit', () => {
  test('NavLinks marque le lien courant', async () => {
    const html = await render(h => {
      return NavLinks(h, {
        label: 'Vues',
        current: 'b',
        links: [
          { id: 'a', label: 'Tous', href: '#a' },
          { id: 'b', label: 'Chariot', href: '#b' },
        ],
      })
    })
    assert.match(html, /<nav[^>]*aria-label="Vues"/)
    assert.equal(html.split('aria-current="page"').length, 2)
    assert.match(html, /aria-current="page"[^>]*>Chariot</)
  })

  test('ToggleButton expose son état sans changer de nom', async () => {
    const html = await render(h => ToggleButton(h, { label: 'AI Studio', pressed: true, onToggle: () => noop }))
    assert.match(html, /aria-pressed="true"/)
    assert.match(html, />AI Studio</)
  })

  test('MultiSegmented presse plusieurs jours et les nomme en entier', async () => {
    const html = await render(h => {
      return MultiSegmented(h, {
        key: 'jours',
        label: 'Jours',
        value: ['1', '3'],
        options: [
          { value: '1', label: 'L', title: 'Lundi' },
          { value: '2', label: 'M', title: 'Mardi' },
          { value: '3', label: 'M', title: 'Mercredi' },
        ],
        onUpdate: () => noop,
      })
    })
    assert.equal(html.split('aria-pressed="true"').length, 3)
    assert.match(html, /aria-label="Mercredi"/)
  })

  test('IntegerField saisit un nombre au clavier numérique', async () => {
    const html = await render(h => IntegerField(h, { key: 'n', label: 'Quantité', value: '12', onUpdate: () => noop }))
    assert.match(html, /inputmode="numeric"/)
    assert.match(html, /value="12"/)
  })

  test('CheckboxList nomme le groupe par sa légende et coche les valeurs', async () => {
    const html = await render(h => {
      return CheckboxList(h, {
        key: 'c',
        label: 'Catégories',
        options: [
          { value: 'a', label: 'Linge' },
          { value: 'b', label: 'Entretien' },
        ],
        value: ['b'],
        onToggle: () => noop,
      })
    })
    assert.match(html, /role="group"[^>]*aria-labelledby=/)
    assert.equal(html.split('aria-checked="true"').length, 2)
  })
})
