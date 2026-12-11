import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { RevenueList } from '../../api/revenue.ts'
import { resultError } from '../../effect/errors.ts'
import { setHashParams } from '../../effect/browser.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { amountLabel, EntryEditor, SourceEditor } from './editors.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { euroLabel, monthYearLabel, shiftPeriod } from '../../lib/format.ts'
import { PAGE_SIZE, RevenueSource, vatLabel } from '../../../src/domain/revenue.ts'

export const RevenueMessage = UiSchema.TaggedEnum({
  ChangedMonth: { month: Schema.String },
  ChangedPage: { page: Schema.Number },
  RequestedAdd: {},
  RequestedRecord: { source: RevenueSource },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const Editing = Schema.Union([Schema.TaggedStruct('Add', {}), Schema.TaggedStruct('Record', { source: RevenueSource })])

const RetryRevenue = refetch('revenue/RetryList', RevenueList)

export const RevenueNoDeps = Html.component({
  name: 'Revenue',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    month: Schema.String,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: RevenueMessage,
  queries: {
    sources: { query: RevenueList, args: ({ model }) => ({ query: { month: model.month, page: model.page } }) },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    const month = params.get('mois') ?? ''
    return {
      month: /^\d{4}-\d{2}$/.test(month) ? month : props.today.slice(0, 7),
      page: pageParam(params),
      editing: null,
      success: '',
    }
  },
  update: {
    ChangedMonth: ($, { month }) => {
      const current = $.props.today.slice(0, 7)
      return $.evolve({ month, page: 1 }).run(setHashParams({ mois: month === current ? '' : month, page: '' }))
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedAdd: $ => $.evolve({ editing: { _tag: 'Add' }, success: '' }),
    RequestedRecord: ($, { source }) => $.evolve({ editing: { _tag: 'Record', source }, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetry: $ => $.run(RetryRevenue.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today } = h.props
    const current = today.slice(0, 7)
    const editing = model.editing
    const onEmit = {
      Closed: () => RevenueMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => RevenueMessage.SavedEditor({ message }),
    }
    const summary = AsyncResult.match(h.queries.sources, {
      onInitial: () => '.',
      onFailure: () => '.',
      onSuccess: ({ value }) => {
        return (
          ` : ${euroLabel(value.month_net)} HT saisis, dont ${euroLabel(value.month_gross)} TTC sur les sources TTC ; ` +
          `${value.pending} source${value.pending > 1 ? 's' : ''} à saisir.`
        )
      },
    })
    return Page(h, {
      title: 'Prestations',
      description: 'Chiffre d’affaires mensuel des services proposés dans la résidence.',
      actions: [
        LinkButton(h, { label: 'Récapitulatif et export', href: '#services/annee' }),
        ActionButton(h, { label: 'Ajouter une source', variant: 'primary', onPress: RevenueMessage.RequestedAdd() }),
      ],
      children: [
        PeriodNav(h, {
          label: 'Navigation par mois',
          previous: 'Précédent',
          current: 'Mois courant',
          next: 'Suivant',
          onPrevious: RevenueMessage.ChangedMonth({ month: shiftPeriod(model.month, -1) }),
          onCurrent: RevenueMessage.ChangedMonth({ month: current }),
          onNext: RevenueMessage.ChangedMonth({ month: shiftPeriod(model.month, 1) }),
        }),
        Text(h).children(`Suivi de ${monthYearLabel(model.month)}${summary}`),
        Feedback(h, { success: model.success }),
        AsyncResult.match(h.queries.sources, {
          onInitial: () => Loading(h, { error: '', retry: RevenueMessage.RequestedRetry() }),
          onFailure: () => {
            return Loading(h, { error: resultError(h.queries.sources), retry: RevenueMessage.RequestedRetry() })
          },
          onSuccess: ({ value }) => {
            if (!value.items.length) {
              return Text(h).children(
                'Aucune source configurée. Ajoutez le café, la laverie ou une autre prestation pour commencer.',
              )
            }
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Sources de prestation',
                rows: value.items,
                rowKey: row => row.id,
                columns: [
                  {
                    key: 'name',
                    header: 'Source',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Link(h, '#services/' + row.id, [row.name]),
                          Span(h, { tone: 'muted', size: 'xs' }).children(
                            'Saisie ' +
                              vatLabel(row.vat_mode, row.vat_rate) +
                              (row.description ? ' · ' + row.description : ''),
                          ),
                        )
                    },
                  },
                  {
                    key: 'latest',
                    header: 'Dernière saisie',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          row.latest_amount === null
                            ? 'Aucune saisie'
                            : amountLabel(row.latest_amount, row.latest_vat_mode),
                          row.latest_period
                            ? Span(h, { tone: 'muted', size: 'xs' }).children(monthYearLabel(row.latest_period))
                            : null,
                        )
                    },
                  },
                  {
                    key: 'month',
                    header: 'Mois suivi',
                    nowrap: true,
                    cell: row => {
                      return row.month_amount === null
                        ? Token(h, 'À saisir')
                        : Token(h, amountLabel(row.month_amount, row.month_vat_mode), 'green')
                    },
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                        row.month_amount === null && model.month <= current
                          ? ActionButton(h, {
                              label: 'Saisir',
                              onPress: RevenueMessage.RequestedRecord({ source: row }),
                            }).attr('aria-label', 'Saisir ' + row.name)
                          : null,
                        LinkButton(h, { label: 'Historique', href: '#services/' + row.id }).attr(
                          'aria-label',
                          'Historique de ' + row.name,
                        ),
                      )
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des sources',
                page: model.page,
                total: value.total,
                pageSize: PAGE_SIZE,
                onPage: page => RevenueMessage.ChangedPage({ page }),
              }),
            )
          },
        }),
        editing?._tag === 'Add' ? SourceEditor(h, { key: 'add', props: { source: null }, onEmit }) : null,
        editing?._tag === 'Record'
          ? EntryEditor(h, {
              key: 'record:' + editing.source.id,
              props: { source: editing.source, entry: null, period: model.month, today },
              onEmit,
            })
          : null,
      ],
    })
  },
})

export const Revenue = RevenueNoDeps.pipe(Component.provide(RevenueList.layer))
