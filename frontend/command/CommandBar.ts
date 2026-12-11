import { Search } from 'lucide'
import { Html } from 'effect/ui/html'
import { Dialog } from 'effect/ui/kit'
import { Effect, Schema, Stream } from 'effect'
import { Command, Subscription, UiSchema } from 'effect/ui'

import { messageOf } from '../lib/api.ts'
import { plugins } from './plugins/index.ts'
import { Icon } from '../components/Icon.ts'
import { Me } from '../../src/domain/accounts.ts'
import { checkForChanges } from '../effect/sync.ts'
import { ActionButton } from '../components/Button.ts'
import type { CommandItem, CommandView } from './types.ts'
import { expand, rootView, secondaryView } from './engine.ts'
import { navigate, openShortcuts } from '../effect/browser.ts'
import { dialog, palette } from '../../styled-system/recipes/index.js'

const Row = Schema.Struct({ id: Schema.String, group: Schema.String, title: Schema.String, subtitle: Schema.String })
type Row = typeof Row.Type
const Frame = Schema.Struct({ view: Schema.String, query: Schema.String })
const Notice = Schema.NullOr(Schema.Struct({ tone: Schema.Literals(['success', 'error']), text: Schema.String }))

// Les vues et éléments portent des fonctions (recherche, envoi) : ils restent hors du Model, indexés par identifiant.
const views = new Map<string, CommandView>()
const items = new Map<string, CommandItem>()

const register = (view: CommandView) => {
  views.set(view.id, view)
  return view.id
}

export const CommandBarMessage = UiSchema.TaggedEnum({
  Opened: {},
  RequestedClose: {},
  Typed: { query: Schema.String },
  Found: { view: Schema.String, query: Schema.String, rows: Schema.Array(Row) },
  FailedSearch: { error: Schema.String },
  Moved: { offset: Schema.Number },
  Activated: { row: Schema.String },
  ShowedSecondary: {},
  Popped: {},
  Ran: { text: Schema.String },
  FailedRun: { error: Schema.String },
})

const SearchView = Command.make(
  'command/Search',
  { args: { view: Schema.String, query: Schema.String } },
  ({ view, query }) => {
    return Effect.tryPromise({
      try: async () => {
        const current = views.get(view)
        if (!current) return []
        const groups = await current.search(query)
        return groups.flatMap(group => {
          return group.items.map(item => {
            const id = view + '|' + group.title + '|' + item.id
            items.set(id, item)
            return { id, group: group.title, title: item.title, subtitle: item.subtitle ?? '' }
          })
        })
      },
      catch: messageOf,
    }).pipe(
      Effect.match({
        onSuccess: rows => CommandBarMessage.Found({ view, query, rows }),
        onFailure: error => CommandBarMessage.FailedSearch({ error }),
      }),
    )
  },
)

const RunAction = Command.make('command/Run', { args: { row: Schema.String } }, ({ row }) => {
  return Effect.tryPromise({
    try: async () => {
      const item = items.get(row)
      if (!item) return ''
      const step = expand(item, item.actions[0])
      if (step.kind !== 'run') return ''
      const text = await step.run()
      void checkForChanges()
      return text
    },
    catch: messageOf,
  }).pipe(
    Effect.match({
      onSuccess: text => CommandBarMessage.Ran({ text }),
      onFailure: error => CommandBarMessage.FailedRun({ error }),
    }),
  )
})

const search = (view: string, query: string) => SearchView.make({ view, query })

const rootFor = (me: Me, destinations: ReadonlyArray<string>) => {
  const allowed = new Set(destinations)
  return register(rootView(plugins, { me, canOpen: section => allowed.has(section) }))
}

export const CommandBar = Html.component({
  name: 'CommandBar',
  props: Schema.Struct({ me: Me, destinations: Schema.Array(Schema.String), compact: Schema.Boolean }),
  model: Schema.Struct({
    open: Schema.Boolean,
    frames: Schema.Array(Frame),
    query: Schema.String,
    rows: Schema.Array(Row),
    highlighted: Schema.Number,
    notice: Notice,
  }),
  message: CommandBarMessage,
}).make({
  init: () => ({ open: false, frames: [], query: '', rows: [], highlighted: 0, notice: null }),
  update: {
    Opened: $ => {
      if ($.model.open) return $
      const root = rootFor($.props.me, $.props.destinations)
      return $.evolve({ open: true, frames: [{ view: root, query: '' }], query: '', rows: [], notice: null }).run(
        search(root, ''),
      )
    },
    RequestedClose: $ => {
      const frames = $.model.frames.slice(0, -1)
      const top = frames.at(-1)
      if (top) return $.evolve({ frames, query: top.query, notice: null }).run(search(top.view, top.query))
      return $.evolve({ open: false, frames: [], rows: [], query: '', notice: null })
    },
    Typed: ($, { query }) => {
      const view = $.model.frames.at(-1)?.view ?? ''
      return $.evolve({ query, notice: null }).run(search(view, query))
    },
    Found: ($, { view, query, rows }) => {
      if ($.model.frames.at(-1)?.view !== view || $.model.query !== query) return $
      return $.evolve({ rows, highlighted: 0 })
    },
    FailedSearch: ($, { error }) => $.evolve({ rows: [], notice: { tone: 'error', text: error } }),
    Moved: ($, { offset }) => {
      const count = $.model.rows.length
      if (!count) return $
      return $.evolve({ highlighted: ((($.model.highlighted + offset) % count) + count) % count })
    },
    Activated: ($, { row }) => {
      const item = items.get(row)
      if (!item) return $
      const step = expand(item, item.actions[0])
      if (step.kind === 'open') {
        return $.evolve({ open: false, frames: [], rows: [], query: '' }).run(navigate(step.href))
      }
      if (step.kind === 'push') {
        const view = register(step.view)
        const frames = [
          ...$.model.frames.slice(0, -1),
          { view: $.model.frames.at(-1)?.view ?? '', query: $.model.query },
        ]
        return $.evolve({ frames: [...frames, { view, query: '' }], query: '', rows: [], notice: null }).run(
          search(view, ''),
        )
      }
      return $.evolve({ notice: null }).run(RunAction.make({ row }))
    },
    ShowedSecondary: $ => {
      const row = $.model.rows[$.model.highlighted]
      const item = row ? items.get(row.id) : undefined
      const next = item ? secondaryView(item) : null
      if (!next) return $
      const view = register(next)
      const frames = [...$.model.frames.slice(0, -1), { view: $.model.frames.at(-1)?.view ?? '', query: $.model.query }]
      return $.evolve({ frames: [...frames, { view, query: '' }], query: '', rows: [], notice: null }).run(
        search(view, ''),
      )
    },
    Popped: $ => {
      const frames = $.model.frames.slice(0, -1)
      const top = frames.at(-1)
      if (!top) return $
      return $.evolve({ frames, query: top.query, notice: null }).run(search(top.view, top.query))
    },
    Ran: ($, { text }) => {
      const index = $.model.frames.findLastIndex(frame => views.get(frame.view)?.kind === 'list')
      const frames = $.model.frames.slice(0, Math.max(index, 0) + 1)
      const top = frames.at(-1)
      const next = $.evolve({ frames, query: top?.query ?? '', notice: { tone: 'success', text } })
      return top ? next.run(search(top.view, top.query)) : next
    },
    FailedRun: ($, { error }) => $.evolve({ notice: { tone: 'error', text: error } }),
  },
  subscriptions: () => {
    return [Subscription.make('open', openShortcuts.pipe(Stream.map(() => CommandBarMessage.Opened())))]
  },
  view: (h, model) => {
    const parts = palette()
    const frame = dialog({ wide: false })
    const top = views.get(model.frames.at(-1)?.view ?? '')
    const trail = model.frames
      .slice(1)
      .map(item => views.get(item.view)?.title ?? '')
      .filter((title, index, titles) => title && title !== titles[index - 1])
    const current = model.rows[model.highlighted]
    const currentItem = current ? items.get(current.id) : undefined
    const busy = h.isRunning(RunAction)
    const groups = [...new Set(model.rows.map(row => row.group))]
    const footer = () => {
      if (busy) return [h.span.attr('role', 'status').children('Enregistrement…')]
      if (model.notice) {
        return [h.span.attr('role', model.notice.tone === 'success' ? 'status' : 'alert').children(model.notice.text)]
      }
      return [
        currentItem ? h.span.children(h.kbd.children('Entrée'), ' ', currentItem.actions[0].title) : null,
        currentItem && secondaryView(currentItem)
          ? h.span.children(h.kbd.children('Tab'), ' ', currentItem.actions[0].kind === 'push' ? 'Entrer' : 'Actions')
          : null,
        h.span.children(h.kbd.children('Échap'), ' ', model.frames.length > 1 ? 'Retour' : 'Fermer'),
      ]
    }
    return h.div.children(
      ActionButton(h, {
        label: 'Rechercher',
        icon: Search,
        variant: 'ghost',
        iconOnly: h.props.compact,
        onPress: CommandBarMessage.Opened(),
      }).attrs({ 'aria-keyshortcuts': 'Meta+K Control+K', 'title': 'Rechercher ou agir (⌘K ou Ctrl+K)' }),
      Dialog(h, {
        props: { open: model.open },
        onEmit: {
          RequestedOpen: () => CommandBarMessage.Opened(),
          RequestedClose: () => CommandBarMessage.RequestedClose(),
          Settled: () => undefined,
        },
        view: d => {
          return h.div.children(
            d.portal(h.div)?.children(
              d.backdrop(h.div.class(frame.backdrop)),
              d.popup(h.div.class(parts.popup)).children(
                d.title(h.h2.class(frame.title).attr('hidden', '')).children('Barre d’actions'),
                h.div.class(parts.search).children(
                  Icon(h, top?.icon ?? Search),
                  h.input
                    .class(parts.input)
                    .attrs({
                      'type': 'text',
                      'role': 'combobox',
                      'aria-label': top?.placeholder ?? 'Rechercher',
                      'aria-expanded': 'true',
                      'aria-controls': 'command-results',
                      'aria-autocomplete': 'list',
                      'autocomplete': 'off',
                      'placeholder': top?.placeholder ?? 'Rechercher',
                      'autofocus': '',
                      ...(current ? { 'aria-activedescendant': 'command-option-' + model.highlighted } : {}),
                    })
                    .prop('value', model.query)
                    .on('input', ({ value }) => CommandBarMessage.Typed({ query: value }))
                    .on(
                      'keydown',
                      ({ key, shift, meta, ctrl, composing }) => {
                        if (composing) return undefined
                        if (key === 'ArrowDown') return CommandBarMessage.Moved({ offset: 1 })
                        if (key === 'ArrowUp') return CommandBarMessage.Moved({ offset: -1 })
                        if (key === 'Enter')
                          return current ? CommandBarMessage.Activated({ row: current.id }) : undefined
                        if (key === 'Tab' && shift) {
                          return model.frames.length > 1 ? CommandBarMessage.Popped() : undefined
                        }
                        if (key === 'Tab' || ((meta || ctrl) && key.toLowerCase() === 'k')) {
                          return CommandBarMessage.ShowedSecondary()
                        }
                        if (key === 'Backspace' && !model.query && model.frames.length > 1) {
                          return CommandBarMessage.Popped()
                        }
                        return undefined
                      },
                      { preventDefault: true },
                    ),
                  trail.length
                    ? ActionButton(h, {
                        label: trail.join(' › ') + ' · revenir',
                        size: 'sm',
                        variant: 'ghost',
                        onPress: CommandBarMessage.Popped(),
                      })
                    : null,
                ),
                h.ul
                  .class(parts.list)
                  .attrs({ 'id': 'command-results', 'role': 'listbox', 'aria-label': 'Résultats' })
                  .children(
                    model.rows.length
                      ? groups.flatMap(group => {
                          return [
                            h.li
                              .key('group:' + group)
                              .class(parts.group)
                              .attr('role', 'presentation')
                              .children(group),
                            ...model.rows
                              .map((row, index) => ({ row, index }))
                              .filter(({ row }) => row.group === group)
                              .map(({ row, index }) => {
                                const item = items.get(row.id)
                                return h.li
                                  .key(row.id)
                                  .class(parts.option)
                                  .attrs({
                                    'id': 'command-option-' + index,
                                    'role': 'option',
                                    'aria-selected': index === model.highlighted ? 'true' : 'false',
                                  })
                                  .on('click', CommandBarMessage.Activated({ row: row.id }))
                                  .children(
                                    item ? Icon(h, item.icon) : null,
                                    h.span.class(parts.title).children(row.title),
                                    row.subtitle ? h.span.class(parts.subtitle).children(row.subtitle) : null,
                                  )
                              }),
                          ]
                        })
                      : [h.li.class(parts.empty).attr('role', 'presentation').children('Aucun résultat.')],
                  ),
                h.div.class(parts.footer).children(footer()),
              ),
            ) ?? null,
          )
        },
      }),
    )
  },
})
