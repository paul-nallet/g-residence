import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { Chart } from '../../components/Chart.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { ActionButton } from '../../components/Button.ts'
import { navigate, setCrumb } from '../../effect/browser.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { MovementKind, PAGE_SIZE } from '../../../src/domain/stock.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { compactLabel, dateLabel, monthLabel, numberLabel } from '../../lib/format.ts'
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
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    year: Schema.Number,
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
  init: ({ props }) => ({ year: Number(props.today.slice(0, 4)), page: 1, editing: null, success: '' }),
  update: {
    LoadedItem: ($, { name }) => $.run(setCrumb(name)),
    ChangedYear: ($, { year }) => $.evolve({ year }),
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
            ActionButton(h, { label: 'Sortie', onPress: edit({ _tag: 'Move', kind: 'out' }) }),
            ActionButton(h, {
              label: 'Mettre à jour le stock',
              variant: 'primary',
              onPress: edit({ _tag: 'Move', kind: 'count' }),
            }),
          ],
          children: [
            Feedback(h, { success: model.success }),
            h.section.class(stack({ gap: '3' })).children(
              h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
                Heading(h, 2).children(`Variation ${model.year}`),
                h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                  ActionButton(h, {
                    label: 'Année précédente',
                    onPress: StockDetailMessage.ChangedYear({ year: model.year - 1 }),
                  }),
                  ActionButton(h, {
                    label: 'Année courante',
                    onPress: StockDetailMessage.ChangedYear({ year: Number(today.slice(0, 4)) }),
                  }),
                  ActionButton(h, {
                    label: 'Année suivante',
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
                  const categoriesOfChart = value.months.map(month => monthLabel(month.month, 'short'))
                  return Card(h, {
                    children: [
                      Text(h, { bold: true }).children(
                        `Entrées ${signed(value.entries)} · sorties ${signed(-value.exits)} · inventaires ${signed(value.adjustments)}`,
                      ),
                      Span(h, { tone: 'muted', size: 'xs' }).children('Stock en fin de mois'),
                      Chart(h, {
                        label: 'Stock en fin de mois',
                        categories: categoriesOfChart,
                        series: [
                          { name: 'Stock fin de mois', kind: 'area', values: value.months.map(month => month.stock) },
                        ],
                        format: compactLabel,
                        height: 160,
                      }),
                      Span(h, { tone: 'muted', size: 'xs' }).children('Entrées et sorties'),
                      Chart(h, {
                        label: 'Entrées et sorties par mois',
                        categories: categoriesOfChart,
                        stacked: true,
                        series: [
                          { name: 'Entrées', kind: 'bar', tone: 1, values: value.months.map(month => month.entries) },
                          {
                            name: 'Sorties',
                            kind: 'bar',
                            tone: 2,
                            values: value.months.map(month => (month.exits ? -month.exits : 0)),
                          },
                        ],
                        format: compactLabel,
                        height: 200,
                      }),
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
