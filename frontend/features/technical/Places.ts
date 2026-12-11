import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { sections } from './shared.ts'
import { PlaceEditor } from './editors.ts'
import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { DataTable } from '../../components/Table.ts'
import { Badge, Token } from '../../components/Token.ts'
import { TechnicalPlaces } from '../../api/technical.ts'
import { Place } from '../../../src/domain/technical.ts'
import { ActionButton } from '../../components/Button.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { stack } from '../../../styled-system/patterns/index.js'

export const PlacesMessage = UiSchema.TaggedEnum({
  RequestedEdit: { place: Schema.NullOr(Place) },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryPlaces = refetch('technical/RetryPlaces', TechnicalPlaces)

export const PlacesNoDeps = Html.component({
  name: 'TechnicalPlaces',
  props: Schema.Struct({}),
  model: Schema.Struct({ editing: Schema.Boolean, place: Schema.NullOr(Place), success: Schema.String }),
  message: PlacesMessage,
  queries: { places: { query: TechnicalPlaces, args: () => ({}) } },
}).make({
  init: () => ({ editing: false, place: null, success: '' }),
  update: {
    RequestedEdit: ($, { place }) => $.evolve({ editing: true, place, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: false, place: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: false, place: null, success: message }),
    RequestedRetry: $ => $.run(RetryPlaces.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const retry = PlacesMessage.RequestedRetry()
    return Page(h, {
      ...sections.places,
      actions: [
        ActionButton(h, {
          label: 'Ajouter un lieu',
          variant: 'primary',
          onPress: PlacesMessage.RequestedEdit({ place: null }),
        }),
      ],
      children: [
        Span(h, { tone: 'muted' }).children(
          'Chaque lot actif est déjà un lieu. Ajoutez ici les parties communes et locaux techniques.',
        ),
        Feedback(h, { success: model.success }),
        AsyncResult.match(h.queries.places, {
          onInitial: () => Loading(h, { error: '', retry }),
          onFailure: () => Loading(h, { error: resultError(h.queries.places), retry }),
          onSuccess: ({ value: places }) => {
            if (!places.length) return Text(h).children('Aucun lieu commun enregistré.')
            return DataTable(h, {
              label: 'Lieux',
              rows: places,
              rowKey: row => row.id,
              columns: [
                {
                  key: 'name',
                  header: 'Lieu',
                  cell: row => {
                    return h.div
                      .class(stack({ gap: '0.5' }))
                      .children(
                        Link(h, '#technical?lieu=' + encodeURIComponent('place:' + row.id), [row.name]),
                        row.description ? Span(h, { tone: 'muted', size: 'xs' }).children(row.description) : null,
                      )
                  },
                },
                { key: 'building', header: 'Bâtiment', cell: row => row.building_name || '—' },
                {
                  key: 'works',
                  header: 'Chantiers actifs',
                  cell: row => (row.active_works ? Badge(h, row.active_works) : '—'),
                },
                {
                  key: 'issues',
                  header: 'Signalements ouverts',
                  cell: row => (row.open_issues ? Badge(h, row.open_issues, 'warning') : '—'),
                },
                {
                  key: 'state',
                  header: 'État',
                  cell: row => (row.archived ? Token(h, 'Archivé') : Token(h, 'Actif', 'green')),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  cell: row => {
                    return ActionButton(h, {
                      label: 'Modifier',
                      size: 'sm',
                      onPress: PlacesMessage.RequestedEdit({ place: row }),
                    }).attr('aria-label', 'Modifier ' + row.name)
                  },
                },
              ],
            })
          },
        }),
        model.editing
          ? PlaceEditor(h, {
              key: 'place:' + (model.place?.id ?? 'new'),
              props: { place: model.place },
              onEmit: {
                Closed: () => PlacesMessage.ClosedEditor(),
                Saved: ({ message }) => PlacesMessage.SavedEditor({ message }),
              },
            })
          : null,
      ],
    })
  },
})

export const Places = PlacesNoDeps.pipe(Component.provide(TechnicalPlaces.layer))
