import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { LotDrafts } from './LotDrafts.ts'
import { LotsList } from '../../api/lots.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { StateToken } from '../agenda/events.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { BuildingEditor, LotEditor } from './editors.ts'
import { ActionButton } from '../../components/Button.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { navigate, setHashParams } from '../../effect/browser.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { SelectField, TextField, FieldRow } from '../../components/Fields.ts'
import { cleanlinessLabels, CleanlinessToken, hasCleanliness } from './status.ts'
import {
  CleanlinessFilter,
  Lot,
  LotArchiveFilter,
  type LotRow,
  LotSort,
  LotStateFilter,
  PAGE_SIZE,
} from '../../../src/domain/lots.ts'

const Filters = Schema.Struct({
  q: Schema.String,
  state: LotStateFilter,
  building: Schema.String,
  cleanliness: CleanlinessFilter,
  archived: LotArchiveFilter,
  sort: LotSort,
})
type Filters = typeof Filters.Type
const FilterField = Schema.Literals(['q', 'state', 'building', 'cleanliness', 'archived', 'sort'])

const Editing = Schema.Union([
  Schema.TaggedStruct('Buildings', {}),
  Schema.TaggedStruct('Add', {}),
  Schema.TaggedStruct('Edit', { lot: Lot }),
])

export const LotsMessage = UiSchema.TaggedEnum({
  ChangedFilter: { field: FilterField, value: Schema.String },
  ChangedPage: { page: Schema.Number },
  RequestedBuildings: {},
  RequestedAdd: {},
  PickedAction: { lot: Lot, value: Schema.String },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRefresh: {},
})

const RefreshLots = refetch('lots/RefreshList', LotsList)

const hashKeys = {
  q: 'q',
  state: 'occupation',
  building: 'batiment',
  cleanliness: 'proprete',
  archived: 'archives',
  sort: 'tri',
} as const
const defaults: Filters = { q: '', state: 'all', building: 'all', cleanliness: 'all', archived: 'no', sort: 'number' }

const pick = <A extends string>(literals: ReadonlyArray<A>, value: string | null, fallback: A) => {
  return literals.find(item => item === value) ?? fallback
}

const filtersOf = (params: URLSearchParams): Filters => {
  return {
    q: params.get(hashKeys.q) ?? '',
    state: pick(LotStateFilter.literals, params.get(hashKeys.state), 'all'),
    building: params.get(hashKeys.building) ?? 'all',
    cleanliness: pick(CleanlinessFilter.literals, params.get(hashKeys.cleanliness), 'all'),
    archived: pick(LotArchiveFilter.literals, params.get(hashKeys.archived), 'no'),
    sort: pick(LotSort.literals, params.get(hashKeys.sort), 'number'),
  }
}

const withFilter = (filters: Filters, field: typeof FilterField.Type, value: string): Filters => {
  switch (field) {
    case 'state':
      return { ...filters, state: pick(LotStateFilter.literals, value, 'all') }
    case 'cleanliness':
      return { ...filters, cleanliness: pick(CleanlinessFilter.literals, value, 'all') }
    case 'archived':
      return { ...filters, archived: pick(LotArchiveFilter.literals, value, 'no') }
    case 'sort':
      return { ...filters, sort: pick(LotSort.literals, value, 'number') }
    default:
      return { ...filters, [field]: value }
  }
}

const stayDates = (row: LotRow) => {
  if (row.occupancy === 'planned') return 'Entrée prévue le ' + dateLabel(row.stay_start ?? '')
  if (row.stay_end) return (row.notice ? 'Départ le ' : 'Fin prévue le ') + dateLabel(row.stay_end)
  return 'Depuis le ' + dateLabel(row.stay_start ?? '')
}

export const LotsNoDeps = Html.component({
  name: 'Lots',
  props: Schema.Struct({ me: Me, query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    filters: Filters,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: LotsMessage,
  queries: {
    lots: {
      query: LotsList,
      debounce: '250 millis',
      args: ({ model }) => ({ query: { ...model.filters, page: model.page } }),
    },
    buildings: { query: BuildingsList, args: () => ({}) },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    return { filters: filtersOf(params), page: pageParam(params), editing: null, success: '' }
  },
  update: {
    ChangedFilter: ($, { field, value }) => {
      const filters = withFilter($.model.filters, field, value)
      const hashValue = filters[field] === defaults[field] ? '' : filters[field]
      return $.evolve({ filters, page: 1 }).run(setHashParams({ [hashKeys[field]]: hashValue, page: '' }))
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedBuildings: $ => $.evolve({ editing: { _tag: 'Buildings' }, success: '' }),
    RequestedAdd: $ => {
      const buildings = AsyncResult.getOrElse($.queries.buildings, () => [])
      return $.evolve({ editing: buildings.length ? { _tag: 'Add' } : { _tag: 'Buildings' }, success: '' })
    },
    PickedAction: ($, { lot, value }) => {
      if (value === 'edit') return $.evolve({ editing: { _tag: 'Edit', lot }, success: '' })
      return $.run(navigate('#lots/' + lot.id))
    },
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => {
      return $.model.editing?._tag === 'Buildings'
        ? $.evolve({ success: message })
        : $.evolve({ editing: null, success: message })
    },
    RequestedRefresh: $ => $.run(RefreshLots.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { me, today } = h.props
    const { filters } = model
    const manager = me.role !== 'cleaner'
    const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
    const buildingsLoaded = AsyncResult.isSuccess(h.queries.buildings)
    const onEmit = {
      Closed: () => LotsMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => LotsMessage.SavedEditor({ message }),
    }
    const filtered = filters.q || filters.state !== 'all' || filters.building !== 'all' || filters.archived !== 'no'
    const emptyHint = () => {
      if (filtered) return 'Modifiez les filtres.'
      return manager ? 'Ajoutez votre premier appartement.' : 'Les lots seront ajoutés par la gestion.'
    }
    const filter = (field: typeof FilterField.Type) => (value: string) => LotsMessage.ChangedFilter({ field, value })
    const focus = paramsOf(h.props.query).get('proposition') ?? ''
    return Page(h, {
      title: 'Lots et mouvements',
      description: 'Les appartements et leurs occupations successives.',
      actions: manager
        ? [
            ActionButton(h, { label: 'Bâtiments', onPress: LotsMessage.RequestedBuildings() }),
            ActionButton(h, {
              label: buildingsLoaded && !buildings.length ? 'Créer un bâtiment' : 'Ajouter un lot',
              variant: 'primary',
              disabled: !buildingsLoaded,
              onPress: LotsMessage.RequestedAdd(),
            }),
          ]
        : [],
      children: [
        manager ? LotDrafts(h, { key: 'lot-drafts:' + focus, props: { focus } }) : null,
        FieldRow(h, 'filters').children(
          TextField(h, {
            key: 'q',
            label: 'Rechercher un lot',
            type: 'search',
            value: filters.q,
            placeholder: manager ? 'Lot, occupant, étage…' : 'Numéro, étage, type',
            onUpdate: filter('q'),
          }),
          SelectField(h, {
            key: 'building',
            label: 'Bâtiment',
            value: filters.building,
            options: [
              { value: 'all', label: 'Tous les bâtiments' },
              ...buildings.map(item => ({ value: item.id, label: item.name })),
            ],
            onUpdate: filter('building'),
          }),
          SelectField(h, {
            key: 'state',
            label: 'Occupation',
            value: filters.state,
            options: [
              { value: 'all', label: 'Toutes' },
              { value: 'vacant', label: 'Libre' },
              { value: 'planned', label: 'Entrée prévue' },
              { value: 'occupied', label: 'Occupé' },
            ],
            onUpdate: filter('state'),
          }),
          SelectField(h, {
            key: 'cleanliness',
            label: 'Propreté',
            value: filters.cleanliness,
            options: [
              { value: 'all', label: 'Tous' },
              ...Object.entries(cleanlinessLabels).map(([value, label]) => ({ value, label })),
            ],
            onUpdate: filter('cleanliness'),
          }),
          SelectField(h, {
            key: 'archived',
            label: 'Lots affichés',
            value: filters.archived,
            options: [
              { value: 'no', label: 'Actifs' },
              { value: 'yes', label: 'Archivés' },
            ],
            onUpdate: filter('archived'),
          }),
          SelectField(h, {
            key: 'sort',
            label: 'Trier par',
            value: filters.sort,
            options: [
              { value: 'number', label: 'Numéro' },
              { value: 'floor', label: 'Étage' },
            ],
            onUpdate: filter('sort'),
          }),
        ),
        Feedback(h, { success: model.success, error: resultError(h.queries.buildings) }),
        AsyncResult.match(h.queries.lots, {
          onInitial: () => Loading(h, { error: '', retry: LotsMessage.RequestedRefresh() }),
          onFailure: () => Loading(h, { error: resultError(h.queries.lots), retry: LotsMessage.RequestedRefresh() }),
          onSuccess: ({ value }) => {
            return h.div.class(stack({ gap: '3' })).children(
              Span(h, { tone: 'muted', size: 'xs' }).children(`${value.total} lot${value.total > 1 ? 's' : ''}`),
              value.items.length
                ? DataTable(h, {
                    label: 'Lots',
                    rows: value.items,
                    rowKey: row => row.id,
                    columns: [
                      {
                        key: 'number',
                        header: 'Lot',
                        nowrap: true,
                        cell: row => Link(h, '#lots/' + row.id, ['Lot ' + row.number]),
                      },
                      {
                        key: 'resident',
                        header: 'Occupant',
                        hidden: !manager,
                        cell: row => {
                          return row.resident
                            ? h.div
                                .class(stack({ gap: '0.5' }))
                                .children(
                                  Span(h).children(row.resident),
                                  Span(h, { tone: 'muted', size: 'xs' }).children(stayDates(row)),
                                )
                            : '—'
                        },
                      },
                      { key: 'building', header: 'Bâtiment', cell: row => row.building_name },
                      { key: 'floor', header: 'Étage', cell: row => row.floor },
                      { key: 'type', header: 'Type', cell: row => row.type },
                      {
                        key: 'occupancy',
                        header: 'Situation',
                        cell: row => {
                          if (row.archived) return Token(h, 'Archivé')
                          return h.div
                            .class(hstack({ gap: '1', flexWrap: 'wrap' }))
                            .children(
                              StateToken(h, row.occupancy === 'planned' ? 'Entrée prévue' : row.occupancy),
                              row.cleanliness !== 'clean' && hasCleanliness(row)
                                ? CleanlinessToken(h, row.cleanliness)
                                : null,
                              row.notice ? Token(h, 'Préavis', 'orange') : null,
                              row.occupancy === 'planned' && row.stay_start && row.stay_start < today
                                ? Token(h, 'Entrée à confirmer', 'red')
                                : null,
                            )
                        },
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        align: 'end',
                        cell: row => {
                          return ActionMenu(h, {
                            key: 'menu:' + row.id,
                            props: {
                              label: 'Actions du lot ' + row.number,
                              actions: [
                                { value: 'open', label: 'Ouvrir la fiche', href: '#lots/' + row.id },
                                ...(manager ? [{ value: 'edit', label: 'Modifier le lot' }] : []),
                              ],
                            },
                            onEmit: { Picked: picked => LotsMessage.PickedAction({ lot: row, value: picked.value }) },
                          })
                        },
                      },
                    ],
                  })
                : Text(h).children('Aucun lot trouvé. ' + emptyHint()),
              h.div.class(hstack({ gap: '3', justify: 'space-between', flexWrap: 'wrap' })).children(
                Pagination(h, {
                  label: 'Pagination des lots',
                  page: model.page,
                  total: value.total,
                  pageSize: PAGE_SIZE,
                  onPage: page => LotsMessage.ChangedPage({ page }),
                }),
                ActionButton(h, { label: 'Actualiser', variant: 'ghost', onPress: LotsMessage.RequestedRefresh() }),
              ),
            )
          },
        }),
        model.editing?._tag === 'Buildings' ? BuildingEditor(h, { key: 'buildings', props: {}, onEmit }) : null,
        model.editing?._tag === 'Add' ? LotEditor(h, { key: 'add', props: { lot: null }, onEmit }) : null,
        model.editing?._tag === 'Edit'
          ? LotEditor(h, { key: 'edit:' + model.editing.lot.id, props: { lot: model.editing.lot }, onEmit })
          : null,
      ],
    })
  },
})

export const Lots = LotsNoDeps.pipe(Component.provide(LotsList.layer), Component.provide(BuildingsList.layer))
