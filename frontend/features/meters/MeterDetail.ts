import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { Chart } from '../../components/Chart.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { setCrumb } from '../../effect/browser.ts'
import { resultError } from '../../effect/errors.ts'
import { Heading, Text } from '../../components/Text.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { ActionButton } from '../../components/Button.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { MetersConsumption, MetersDetail, MetersReadings } from '../../api/meters.ts'
import { compactLabel, dateLabel, monthLabel, numberLabel } from '../../lib/format.ts'
import { type MonthlyConsumption, PAGE_SIZE, Reading } from '../../../src/domain/meters.ts'
import { indexLabel, kindLabels, MeterEditor, ReadingEditor, unitLabel } from './editors.ts'

export const MeterDetailMessage = UiSchema.TaggedEnum({
  LoadedMeter: { name: Schema.String },
  ChangedYear: { year: Schema.Number },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: {},
  RequestedRecord: {},
  RequestedCorrect: { reading: Reading },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetryMeter: {},
  RequestedRetryReadings: {},
  RequestedRetryConsumption: {},
})

const Editing = Schema.Union([
  Schema.TaggedStruct('Edit', {}),
  Schema.TaggedStruct('Record', {}),
  Schema.TaggedStruct('Correct', { reading: Reading }),
])

const RetryMeter = refetch('meters/RetryDetail', MetersDetail)
const RetryReadings = refetch('meters/RetryReadings', MetersReadings)
const RetryConsumption = refetch('meters/RetryConsumption', MetersConsumption)

const amountLabel = (value: number, unit: string) => `${numberLabel(value)} ${unitLabel(unit)}`
const missingLabel = (month: MonthlyConsumption) => {
  if (month.reset) return 'Index en baisse'
  return month.to ? 'Pas d’index antérieur' : 'Aucun relevé'
}

export const MeterDetailNoDeps = Html.component({
  name: 'MeterDetail',
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    year: Schema.Number,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: MeterDetailMessage,
  queries: {
    meter: {
      query: MetersDetail,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: meter => MeterDetailMessage.LoadedMeter({ name: meter.name }),
        })
      },
    },
    readings: {
      query: MetersReadings,
      args: ({ props, model }) => ({ params: { id: props.id }, query: { page: model.page } }),
    },
    consumption: {
      query: MetersConsumption,
      args: ({ props, model }) => ({ params: { id: props.id }, query: { year: model.year } }),
    },
  },
}).make({
  init: ({ props }) => ({ year: Number(props.today.slice(0, 4)), page: 1, editing: null, success: '' }),
  update: {
    LoadedMeter: ($, { name }) => $.run(setCrumb(name)),
    ChangedYear: ($, { year }) => $.evolve({ year }),
    ChangedPage: ($, { page }) => $.evolve({ page }),
    RequestedEdit: $ => $.evolve({ editing: { _tag: 'Edit' }, success: '' }),
    RequestedRecord: $ => $.evolve({ editing: { _tag: 'Record' }, success: '' }),
    RequestedCorrect: ($, { reading }) => $.evolve({ editing: { _tag: 'Correct', reading }, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetryMeter: $ => $.run(RetryMeter.make().pipe(Command.asNoop)),
    RequestedRetryReadings: $ => $.run(RetryReadings.make().pipe(Command.asNoop)),
    RequestedRetryConsumption: $ => $.run(RetryConsumption.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today } = h.props
    const onEmit = {
      Closed: () => MeterDetailMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => MeterDetailMessage.SavedEditor({ message }),
    }
    return AsyncResult.match(h.queries.meter, {
      onInitial: () => {
        return Page(h, {
          title: 'Fiche du compteur',
          children: [Loading(h, { error: '', retry: MeterDetailMessage.RequestedRetryMeter() })],
        })
      },
      onFailure: () => {
        return Page(h, {
          title: 'Fiche du compteur',
          children: [
            Loading(h, { error: resultError(h.queries.meter), retry: MeterDetailMessage.RequestedRetryMeter() }),
          ],
        })
      },
      onSuccess: ({ value: meter }) => {
        const unit = unitLabel(meter.unit)
        const editing = model.editing
        return Page(h, {
          title: meter.name,
          description:
            `${kindLabels[meter.kind]} · ${meter.location}` + (meter.reference ? ' · Réf. ' + meter.reference : ''),
          actions: [
            ActionButton(h, { label: 'Modifier le compteur', onPress: MeterDetailMessage.RequestedEdit() }),
            ActionButton(h, {
              label: 'Saisir un relevé',
              variant: 'primary',
              onPress: MeterDetailMessage.RequestedRecord(),
            }),
          ],
          children: [
            Feedback(h, { success: model.success }),
            h.section.class(stack({ gap: '3' })).children(
              h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
                Heading(h, 2).children(`Récapitulatif ${model.year}`),
                PeriodNav(h, {
                  label: 'Navigation par année',
                  previous: 'Précédente',
                  current: 'Année courante',
                  next: 'Suivante',
                  onPrevious: MeterDetailMessage.ChangedYear({ year: model.year - 1 }),
                  onCurrent: MeterDetailMessage.ChangedYear({ year: Number(today.slice(0, 4)) }),
                  onNext: MeterDetailMessage.ChangedYear({ year: model.year + 1 }),
                }),
              ),
              Text(h, { tone: 'muted' }).children(
                'Consommation du mois = dernier index du mois moins dernier index constaté avant le mois. Sans relevé ' +
                  'dans le mois, ou si l’index baisse (compteur remplacé), aucune valeur n’est calculée.',
              ),
              AsyncResult.match(h.queries.consumption, {
                onInitial: () => Loading(h, { error: '', retry: MeterDetailMessage.RequestedRetryConsumption() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.consumption),
                    retry: MeterDetailMessage.RequestedRetryConsumption(),
                  })
                },
                onSuccess: ({ value }) => {
                  return h.div.class(stack({ gap: '3' })).children(
                    Card(h, {
                      children: [
                        Text(h, { bold: true }).children('Total calculé : ' + amountLabel(value.total, meter.unit)),
                        Chart(h, {
                          label: 'Consommation mensuelle en ' + unit,
                          categories: value.months.map(month => monthLabel(month.month, 'short')),
                          series: [
                            {
                              name: 'Consommation (' + unit + ')',
                              kind: 'bar',
                              values: value.months.map(month => month.value),
                            },
                          ],
                          format: compactLabel,
                        }),
                      ],
                    }),
                    DataTable(h, {
                      label: 'Consommation mensuelle ' + value.year,
                      rows: value.months,
                      rowKey: row => row.month,
                      columns: [
                        { key: 'month', header: 'Mois', cell: row => monthLabel(row.month, 'long') },
                        {
                          key: 'value',
                          header: 'Consommation (' + unit + ')',
                          cell: row => {
                            return row.value === null
                              ? Token(h, missingLabel(row), row.reset ? 'orange' : 'neutral')
                              : amountLabel(row.value, meter.unit)
                          },
                        },
                        {
                          key: 'period',
                          header: 'Période',
                          cell: row => (row.from && row.to ? dateLabel(row.from) + ' → ' + dateLabel(row.to) : '—'),
                        },
                      ],
                    }),
                  )
                },
              }),
            ),
            h.section.class(stack({ gap: '3' })).children(
              Heading(h, 2).children('Historique des index'),
              Text(h, { tone: 'muted' }).children('Valeurs constatées, de la plus récente à la plus ancienne.'),
              AsyncResult.match(h.queries.readings, {
                onInitial: () => Loading(h, { error: '', retry: MeterDetailMessage.RequestedRetryReadings() }),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.readings),
                    retry: MeterDetailMessage.RequestedRetryReadings(),
                  })
                },
                onSuccess: ({ value }) => {
                  if (!value.items.length) {
                    return Text(h).children('Aucun relevé pour ce compteur. Saisissez le premier index constaté.')
                  }
                  return h.div.class(stack({ gap: '3' })).children(
                    DataTable(h, {
                      label: 'Historique des index',
                      rows: value.items,
                      rowKey: row => row.id,
                      columns: [
                        { key: 'date', header: 'Date de constat', cell: row => dateLabel(row.observed_on) },
                        {
                          key: 'value',
                          header: 'Index (' + unit + ')',
                          cell: row => indexLabel(row.value, meter.unit),
                        },
                        { key: 'actor', header: 'Saisi ou corrigé par', cell: row => row.actor },
                        {
                          key: 'actions',
                          header: 'Actions',
                          cell: row => {
                            return ActionButton(h, {
                              label: 'Corriger',
                              onPress: MeterDetailMessage.RequestedCorrect({ reading: row }),
                            }).attr('aria-label', 'Corriger le relevé du ' + dateLabel(row.observed_on))
                          },
                        },
                      ],
                    }),
                    Pagination(h, {
                      label: 'Pagination des relevés',
                      page: model.page,
                      total: value.total,
                      pageSize: PAGE_SIZE,
                      onPage: page => MeterDetailMessage.ChangedPage({ page }),
                    }),
                  )
                },
              }),
            ),
            editing?._tag === 'Edit' ? MeterEditor(h, { key: 'edit', props: { meter }, onEmit }) : null,
            editing?._tag === 'Record'
              ? ReadingEditor(h, { key: 'record', props: { meter, reading: null, month: null, today }, onEmit })
              : null,
            editing?._tag === 'Correct'
              ? ReadingEditor(h, {
                  key: 'correct:' + editing.reading.id,
                  props: { meter, reading: editing.reading, month: null, today },
                  onEmit,
                })
              : null,
          ],
        })
      },
    })
  },
})

export const MeterDetail = MeterDetailNoDeps.pipe(
  Component.provide(MetersDetail.layer),
  Component.provide(MetersReadings.layer),
  Component.provide(MetersConsumption.layer),
)
