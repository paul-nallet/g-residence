import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { MetersList } from '../../api/meters.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { setHashParams } from '../../effect/browser.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Meter, PAGE_SIZE } from '../../../src/domain/meters.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { dateLabel, monthYearLabel, shiftPeriod } from '../../lib/format.ts'
import { indexLabel, kindLabels, MeterEditor, ReadingEditor, unitLabel } from './editors.ts'

export const MetersMessage = UiSchema.TaggedEnum({
  ChangedMonth: { month: Schema.String },
  ChangedPage: { page: Schema.Number },
  RequestedAdd: {},
  RequestedRecord: { meter: Meter },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const Editing = Schema.Union([Schema.TaggedStruct('Add', {}), Schema.TaggedStruct('Record', { meter: Meter })])

const RetryMeters = refetch('meters/RetryList', MetersList)

export const MetersNoDeps = Html.component({
  name: 'Meters',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    month: Schema.String,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: MetersMessage,
  queries: {
    meters: { query: MetersList, args: ({ model }) => ({ query: { month: model.month, page: model.page } }) },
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
    RequestedRecord: ($, { meter }) => $.evolve({ editing: { _tag: 'Record', meter }, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetry: $ => $.run(RetryMeters.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today } = h.props
    const editing = model.editing
    const onEmit = {
      Closed: () => MetersMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => MetersMessage.SavedEditor({ message }),
    }
    return Page(h, {
      title: 'Relevés des communs',
      description: 'Compteurs d’eau, d’électricité et de gaz de la résidence.',
      actions: [
        ActionButton(h, { label: 'Ajouter un compteur', variant: 'primary', onPress: MetersMessage.RequestedAdd() }),
      ],
      children: [
        PeriodNav(h, {
          label: 'Navigation par mois',
          previous: 'Précédent',
          current: 'Mois courant',
          next: 'Suivant',
          onPrevious: MetersMessage.ChangedMonth({ month: shiftPeriod(model.month, -1) }),
          onCurrent: MetersMessage.ChangedMonth({ month: today.slice(0, 7) }),
          onNext: MetersMessage.ChangedMonth({ month: shiftPeriod(model.month, 1) }),
        }),
        Text(h).children(`Suivi de ${monthYearLabel(model.month)}. Saisissez un index daté pour chaque compteur.`),
        Feedback(h, { success: model.success }),
        AsyncResult.match(h.queries.meters, {
          onInitial: () => Loading(h, { error: '', retry: MetersMessage.RequestedRetry() }),
          onFailure: () => Loading(h, { error: resultError(h.queries.meters), retry: MetersMessage.RequestedRetry() }),
          onSuccess: ({ value }) => {
            if (!value.items.length) {
              return Text(h).children(
                'Aucun compteur identifié. Ajoutez le premier compteur des parties communes pour commencer les relevés.',
              )
            }
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Compteurs des communs',
                rows: value.items,
                rowKey: row => row.id,
                columns: [
                  {
                    key: 'name',
                    header: 'Compteur',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Link(h, '#meters/' + row.id, [row.name]),
                          Span(h, { tone: 'muted', size: 'xs' }).children(
                            row.location + (row.reference ? ' · ' + row.reference : ''),
                          ),
                        )
                    },
                  },
                  {
                    key: 'kind',
                    header: 'Fluide / unité',
                    nowrap: true,
                    cell: row => `${kindLabels[row.kind]} · ${unitLabel(row.unit)}`,
                  },
                  {
                    key: 'latest',
                    header: 'Dernier index constaté',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          row.latest_value === null ? 'Aucun relevé' : indexLabel(row.latest_value, row.unit),
                          row.latest_date
                            ? Span(h, { tone: 'muted', size: 'xs' }).children(dateLabel(row.latest_date))
                            : null,
                        )
                    },
                  },
                  {
                    key: 'month',
                    header: 'Mois suivi',
                    nowrap: true,
                    cell: row => (row.month_date ? Token(h, 'Relevé enregistré', 'green') : Token(h, 'À relever')),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                        ActionButton(h, {
                          label: 'Relever',
                          onPress: MetersMessage.RequestedRecord({ meter: row }),
                        }).attr('aria-label', 'Relever ' + row.name),
                        LinkButton(h, { label: 'Historique', href: '#meters/' + row.id }).attr(
                          'aria-label',
                          'Historique de ' + row.name,
                        ),
                      )
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des compteurs',
                page: model.page,
                total: value.total,
                pageSize: PAGE_SIZE,
                onPage: page => MetersMessage.ChangedPage({ page }),
              }),
            )
          },
        }),
        editing?._tag === 'Add' ? MeterEditor(h, { key: 'add', props: { meter: null }, onEmit }) : null,
        editing?._tag === 'Record'
          ? ReadingEditor(h, {
              key: 'record:' + editing.meter.id,
              props: { meter: editing.meter, reading: null, month: model.month, today },
              onEmit,
            })
          : null,
      ],
    })
  },
})

export const Meters = MetersNoDeps.pipe(Component.provide(MetersList.layer))
