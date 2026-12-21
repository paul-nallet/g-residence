import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { StockDrafts } from './StockDrafts.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { StockTimeline } from './StockCharts.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { resultError } from '../../effect/errors.ts'
import { Heading, Text } from '../../components/Text.ts'
import { Segmented } from '../../components/Segmented.ts'
import { ActionButton } from '../../components/Button.ts'
import { stockDisplay } from '../../../src/domain/studio.ts'
import { dateLabel, numberLabel } from '../../lib/format.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { MovementKind, PAGE_SIZE } from '../../../src/domain/stock.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { navigate, setCrumb, setHashParams } from '../../effect/browser.ts'
import { StockDetail as StockItemQuery, StockList, StockMovements, StockTrend } from '../../api/stock.ts'
import { amount, DeleteItemDialog, ItemEditor, LevelToken, MovementEditor, movementLabels } from './editors.ts'

const Editing = Schema.Union([
  Schema.TaggedStruct('Edit', {}),
  Schema.TaggedStruct('Move', { kind: MovementKind }),
  Schema.TaggedStruct('Delete', {}),
])
type Editing = typeof Editing.Type

export const StockDetailMessage = UiSchema.TaggedEnum({
  LoadedItem: { name: Schema.String },
  ChangedYear: { year: Schema.Number },
  ChangedDisplay: { flows: Schema.Boolean },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: { editing: Editing },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetryItem: {},
  RequestedRetryMovements: {},
  RequestedRetryTrend: {},
})

const RetryItem = refetch('stock/RetryDetail', StockItemQuery)
const RetryMovements = refetch('stock/RetryMovements', StockMovements)
const RetryTrend = refetch('stock/RetryTrend', StockTrend)
const signed = (value: number) => (value > 0 ? '+' : '') + numberLabel(value, 0)
const edit = (editing: Editing) => StockDetailMessage.RequestedEdit({ editing })

export const StockDetailNoDeps = Html.component({
  name: 'StockDetail',
  props: Schema.Struct({ id: Schema.String, today: Schema.String, query: Schema.String }),
  model: Schema.Struct({
    year: Schema.Number,
    flows: Schema.Boolean,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: StockDetailMessage,
  queries: {
    item: {
      query: StockItemQuery,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: item => StockDetailMessage.LoadedItem({ name: item.name }),
        })
      },
    },
    categories: { query: StockList, args: () => ({ query: {} }) },
    movements: {
      query: StockMovements,
      args: ({ props, model }) => ({ params: { id: props.id }, query: { page: model.page } }),
    },
    trend: {
      query: StockTrend,
      args: ({ props, model }) => ({ params: { id: props.id }, query: { year: model.year } }),
    },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    const { year, flows } = stockDisplay(params)
    return {
      flows,
      year: year ?? Number(props.today.slice(0, 4)),
      page: 1,
      editing: null,
      success: '',
    }
  },
  update: {
    LoadedItem: ($, { name }) => $.run(setCrumb(name)),
    ChangedDisplay: ($, { flows }) => $.evolve({ flows }).run(setHashParams({ graphique: flows ? 'mouvements' : '' })),
    ChangedYear: ($, { year }) => $.evolve({ year }).run(setHashParams({ annee: String(year) })),
    ChangedPage: ($, { page }) => $.evolve({ page }),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => {
      if ($.model.editing?._tag === 'Delete') return $.evolve({ editing: null }).run(navigate('#stock'))
      const page = $.model.editing?._tag === 'Move' ? 1 : $.model.page
      return $.evolve({ editing: null, success: message, page })
    },
    RequestedRetryItem: $ => $.run(RetryItem.make().pipe(Command.asNoop)),
    RequestedRetryMovements: $ => $.run(RetryMovements.make().pipe(Command.asNoop)),
    RequestedRetryTrend: $ => $.run(RetryTrend.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today } = h.props
    const onEmit = {
      Closed: () => StockDetailMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => StockDetailMessage.SavedEditor({ message }),
    }
    return AsyncResult.match(h.queries.item, {
      onInitial: () => {
        return Page(h, {
          title: 'Fiche de l’article',
          children: [Loading(h, { error: '', retry: StockDetailMessage.RequestedRetryItem() })],
        })
      },
      onFailure: () => {
        return Page(h, {
          title: 'Fiche de l’article',
          children: [
            Loading(h, { error: resultError(h.queries.item), retry: StockDetailMessage.RequestedRetryItem() }),
          ],
        })
      },
      onSuccess: ({ value: item }) => {
        const editing = model.editing
        const categories = AsyncResult.getOrElse(h.queries.categories, () => null)?.categories ?? []
        return Page(h, {
          title: item.name,
          description:
            `En stock : ${amount(item.quantity, item.unit)} · seuil ${item.threshold}` +
            (item.categories.length ? ' · ' + item.categories.join(', ') : ''),
          actions: [
            LevelToken(h, item.level),
            ActionButton(h, { label: 'Supprimer', variant: 'danger', onPress: edit({ _tag: 'Delete' }) }),
            ActionButton(h, { label: 'Modifier', onPress: edit({ _tag: 'Edit' }) }),
            ActionButton(h, { label: 'Entrée', onPress: edit({ _tag: 'Move', kind: 'in' }) }),
            ActionButton(h, {
              label: 'Sortie',
              disabled: item.quantity === 0,
              onPress: edit({ _tag: 'Move', kind: 'out' }),
            }),
            ActionButton(h, {
              label: 'Mettre à jour le stock',
              variant: 'primary',
              onPress: edit({ _tag: 'Move', kind: 'count' }),
            }),
          ],
          children: [
            Feedback(h, { success: model.success }),
            StockDrafts(h, { key: 'drafts', onEmit: { Changed: () => undefined }, props: { today, itemId: item.id } }),
            h.section.class(stack({ gap: '3' })).children(
              h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
                Heading(h, 2).children(`Variation ${model.year}`),
                h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                  ActionButton(h, {
                    label: 'Année précédente',
                    disabled: model.year <= 2000,
                    onPress: StockDetailMessage.ChangedYear({ year: model.year - 1 }),
                  }),
                  ActionButton(h, {
                    label: 'Année courante',
                    onPress: StockDetailMessage.ChangedYear({ year: Number(today.slice(0, 4)) }),
                  }),
                  ActionButton(h, {
                    label: 'Année suivante',
                    disabled: model.year >= Number(today.slice(0, 4)),
                    onPress: StockDetailMessage.ChangedYear({ year: model.year + 1 }),
                  }),
                ),
              ),
              AsyncResult.match(h.queries.trend, {
                onInitial: () => Loading(h, { error: '', retry: StockDetailMessage.RequestedRetryTrend() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.trend),
                    retry: StockDetailMessage.RequestedRetryTrend(),
                  })
                },
                onSuccess: ({ value }) => {
                  return Card(h, {
                    children: [
                      Segmented(h, {
                        key: 'display',
                        label: 'Graphique de stock',
                        value: model.flows ? 'flows' : 'balance',
                        options: [
                          { value: 'balance', label: 'Niveau de stock' },
                          { value: 'flows', label: 'Mouvements' },
                        ],
                        onUpdate: mode => StockDetailMessage.ChangedDisplay({ flows: mode === 'flows' }),
                      }),
                      StockTimeline(h, value, item.threshold, model.flows),
                    ],
                  })
                },
              }),
            ),
            h.section.class(stack({ gap: '3' })).children(
              Heading(h, 2).children('Mouvements'),
              AsyncResult.match(h.queries.movements, {
                onInitial: () => Loading(h, { error: '', retry: StockDetailMessage.RequestedRetryMovements() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.movements),
                    retry: StockDetailMessage.RequestedRetryMovements(),
                  })
                },
                onSuccess: ({ value }) => {
                  if (!value.items.length) return Text(h).children('Aucun mouvement pour cet article.')
                  return h.div.class(stack({ gap: '3' })).children(
                    DataTable(h, {
                      label: 'Mouvements de l’article',
                      rows: value.items,
                      rowKey: row => row.id,
                      columns: [
                        { key: 'date', header: 'Date', nowrap: true, cell: row => dateLabel(row.occurred_on) },
                        { key: 'kind', header: 'Mouvement', cell: row => movementLabels[row.kind] },
                        { key: 'delta', header: 'Variation', align: 'end', cell: row => signed(row.delta) },
                        {
                          key: 'after',
                          header: 'Stock après',
                          align: 'end',
                          nowrap: true,
                          cell: row => amount(row.quantity_after, item.unit),
                        },
                        { key: 'comment', header: 'Commentaire', cell: row => row.comment },
                        { key: 'actor', header: 'Saisi par', cell: row => row.actor },
                      ],
                    }),
                    Pagination(h, {
                      label: 'Pagination des mouvements',
                      page: model.page,
                      total: value.total,
                      pageSize: PAGE_SIZE,
                      onPage: page => StockDetailMessage.ChangedPage({ page }),
                    }),
                  )
                },
              }),
            ),
            editing?._tag === 'Edit'
              ? ItemEditor(h, {
                  key: 'edit',
                  props: { item, categories: categories.map(category => category.name), initialCategories: [] },
                  onEmit,
                })
              : null,
            editing?._tag === 'Move'
              ? MovementEditor(h, { key: 'move:' + editing.kind, props: { item, kind: editing.kind, today }, onEmit })
              : null,
            editing?._tag === 'Delete' ? DeleteItemDialog(h, { key: 'delete', props: { item }, onEmit }) : null,
          ],
        })
      },
    })
  },
})

export const StockItemDetail = StockDetailNoDeps.pipe(
  Component.provide(StockItemQuery.layer),
  Component.provide(StockList.layer),
  Component.provide(StockMovements.layer),
  Component.provide(StockTrend.layer),
)
