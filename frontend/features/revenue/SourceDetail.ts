import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { RevenueChart } from './chart.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { setCrumb } from '../../effect/browser.ts'
import { resultError } from '../../effect/errors.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { ActionButton } from '../../components/Button.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { euroLabel, monthYearLabel } from '../../lib/format.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { amountLabel, EntryEditor, SourceEditor } from './editors.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { RevenueDetail, RevenueEntries, RevenueYear } from '../../api/revenue.ts'
import { PAGE_SIZE, RevenueEntry, vatLabel } from '../../../src/domain/revenue.ts'

export const SourceDetailMessage = UiSchema.TaggedEnum({
  LoadedSource: { name: Schema.String },
  ChangedYear: { year: Schema.Number },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: {},
  RequestedRecord: {},
  RequestedCorrect: { entry: RevenueEntry },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetrySource: {},
  RequestedRetryEntries: {},
  RequestedRetryYear: {},
})

const Editing = Schema.Union([
  Schema.TaggedStruct('Edit', {}),
  Schema.TaggedStruct('Record', {}),
  Schema.TaggedStruct('Correct', { entry: RevenueEntry }),
])

const RetrySource = refetch('revenue/RetryDetail', RevenueDetail)
const RetryEntries = refetch('revenue/RetryEntries', RevenueEntries)
const RetryYear = refetch('revenue/RetryYear', RevenueYear)

export const SourceDetailNoDeps = Html.component({
  name: 'RevenueSourceDetail',
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    year: Schema.Number,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: SourceDetailMessage,
  queries: {
    source: {
      query: RevenueDetail,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: source => SourceDetailMessage.LoadedSource({ name: source.name }),
        })
      },
    },
    entries: {
      query: RevenueEntries,
      args: ({ props, model }) => ({ params: { id: props.id }, query: { page: model.page } }),
    },
    year: { query: RevenueYear, args: ({ model }) => ({ params: { year: model.year } }) },
  },
}).make({
  init: ({ props }) => ({ year: Number(props.today.slice(0, 4)), page: 1, editing: null, success: '' }),
  update: {
    LoadedSource: ($, { name }) => $.run(setCrumb(name)),
    ChangedYear: ($, { year }) => $.evolve({ year }),
    ChangedPage: ($, { page }) => $.evolve({ page }),
    RequestedEdit: $ => $.evolve({ editing: { _tag: 'Edit' }, success: '' }),
    RequestedRecord: $ => $.evolve({ editing: { _tag: 'Record' }, success: '' }),
    RequestedCorrect: ($, { entry }) => $.evolve({ editing: { _tag: 'Correct', entry }, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetrySource: $ => $.run(RetrySource.make().pipe(Command.asNoop)),
    RequestedRetryEntries: $ => $.run(RetryEntries.make().pipe(Command.asNoop)),
    RequestedRetryYear: $ => $.run(RetryYear.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { id, today } = h.props
    const onEmit = {
      Closed: () => SourceDetailMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => SourceDetailMessage.SavedEditor({ message }),
    }
    return AsyncResult.match(h.queries.source, {
      onInitial: () => {
        return Page(h, {
          title: 'Source de prestation',
          children: [Loading(h, { error: '', retry: SourceDetailMessage.RequestedRetrySource() })],
        })
      },
      onFailure: () => {
        return Page(h, {
          title: 'Source de prestation',
          children: [
            Loading(h, { error: resultError(h.queries.source), retry: SourceDetailMessage.RequestedRetrySource() }),
          ],
        })
      },
      onSuccess: ({ value: source }) => {
        const editing = model.editing
        return Page(h, {
          title: source.name,
          description: source.description || undefined,
          actions: [
            Token(h, 'Saisie ' + vatLabel(source.vat_mode, source.vat_rate)),
            ActionButton(h, { label: 'Modifier la source', onPress: SourceDetailMessage.RequestedEdit() }),
            ActionButton(h, {
              label: 'Saisir un mois',
              variant: 'primary',
              onPress: SourceDetailMessage.RequestedRecord(),
            }),
          ],
          children: [
            Feedback(h, { success: model.success }),
            h.section.class(stack({ gap: '3' })).children(
              h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
                Heading(h, 2).children(`Année ${model.year}`),
                PeriodNav(h, {
                  label: 'Navigation par année',
                  previous: 'Précédente',
                  current: 'Année courante',
                  next: 'Suivante',
                  onPrevious: SourceDetailMessage.ChangedYear({ year: model.year - 1 }),
                  onCurrent: SourceDetailMessage.ChangedYear({ year: Number(today.slice(0, 4)) }),
                  onNext: SourceDetailMessage.ChangedYear({ year: model.year + 1 }),
                }),
              ),
              AsyncResult.match(h.queries.year, {
                onInitial: () => Loading(h, { error: '', retry: SourceDetailMessage.RequestedRetryYear() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.year),
                    retry: SourceDetailMessage.RequestedRetryYear(),
                  })
                },
                onSuccess: ({ value }) => {
                  const row = value.rows.find(item => item.id === id)
                  const vat = row?.total_vat
                  return Card(h, {
                    children: [
                      Text(h, { bold: true }).children(
                        `Total ${model.year} : ${euroLabel(row?.total_net ?? 0)} HT` +
                          (vat === null || vat === undefined ? '' : `, dont TVA ${euroLabel(vat)} sur les mois TTC`),
                      ),
                      RevenueChart(h, {
                        year: model.year,
                        months: row?.net ?? Array.from({ length: 12 }, () => null),
                        today,
                      }),
                    ],
                  })
                },
              }),
            ),
            h.section.class(stack({ gap: '3' })).children(
              Heading(h, 2).children('Historique mensuel'),
              Text(h, { tone: 'muted' }).children('Chiffre d’affaires par mois, du plus récent au plus ancien.'),
              AsyncResult.match(h.queries.entries, {
                onInitial: () => Loading(h, { error: '', retry: SourceDetailMessage.RequestedRetryEntries() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.entries),
                    retry: SourceDetailMessage.RequestedRetryEntries(),
                  })
                },
                onSuccess: ({ value }) => {
                  if (!value.items.length) {
                    return Text(h).children(
                      'Aucune saisie pour cette source. Saisissez le chiffre d’affaires d’un premier mois.',
                    )
                  }
                  return h.div.class(stack({ gap: '3' })).children(
                    DataTable(h, {
                      label: 'Historique mensuel',
                      rows: value.items,
                      rowKey: row => row.id,
                      columns: [
                        { key: 'period', header: 'Mois', nowrap: true, cell: row => monthYearLabel(row.period) },
                        {
                          key: 'amount',
                          header: 'Montant saisi',
                          cell: row => {
                            return h.div
                              .class(stack({ gap: '0.5' }))
                              .children(
                                amountLabel(row.amount_cents, row.vat_mode),
                                row.vat_mode === 'ttc'
                                  ? Span(h, { tone: 'muted', size: 'xs' }).children(
                                      vatLabel(row.vat_mode, row.vat_rate),
                                    )
                                  : null,
                              )
                          },
                        },
                        { key: 'net', header: 'HT', align: 'end', cell: row => euroLabel(row.net_cents) },
                        {
                          key: 'vat',
                          header: 'TVA',
                          align: 'end',
                          cell: row => (row.vat_cents === null ? '—' : euroLabel(row.vat_cents)),
                        },
                        { key: 'comment', header: 'Commentaire', cell: row => row.comment },
                        { key: 'actor', header: 'Saisi ou corrigé par', cell: row => row.actor },
                        {
                          key: 'actions',
                          header: 'Actions',
                          cell: row => {
                            return ActionButton(h, {
                              label: 'Corriger',
                              onPress: SourceDetailMessage.RequestedCorrect({ entry: row }),
                            }).attr('aria-label', 'Corriger la saisie de ' + monthYearLabel(row.period))
                          },
                        },
                      ],
                    }),
                    Pagination(h, {
                      label: 'Pagination des saisies',
                      page: model.page,
                      total: value.total,
                      pageSize: PAGE_SIZE,
                      onPage: page => SourceDetailMessage.ChangedPage({ page }),
                    }),
                  )
                },
              }),
            ),
            editing?._tag === 'Edit' ? SourceEditor(h, { key: 'edit', props: { source }, onEmit }) : null,
            editing?._tag === 'Record'
              ? EntryEditor(h, {
                  key: 'record',
                  props: { source, entry: null, period: today.slice(0, 7), today },
                  onEmit,
                })
              : null,
            editing?._tag === 'Correct'
              ? EntryEditor(h, {
                  key: 'correct:' + editing.entry.id,
                  props: { source, entry: editing.entry, period: today.slice(0, 7), today },
                  onEmit,
                })
              : null,
          ],
        })
      },
    })
  },
})

export const RevenueSourceDetail = SourceDetailNoDeps.pipe(
  Component.provide(RevenueDetail.layer),
  Component.provide(RevenueEntries.layer),
  Component.provide(RevenueYear.layer),
)
