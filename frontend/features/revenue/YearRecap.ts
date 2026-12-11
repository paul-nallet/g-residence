import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { RevenueChart } from './chart.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { RevenueYear } from '../../api/revenue.ts'
import { resultError } from '../../effect/errors.ts'
import { DataTable } from '../../components/Table.ts'
import { Loading } from '../../components/Feedback.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { ActionButton } from '../../components/Button.ts'
import { TextAreaField } from '../../components/Fields.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { euroLabel, monthLabel } from '../../lib/format.ts'
import { CopyText, setCrumb } from '../../effect/browser.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { type RevenueYearRow, vatLabel } from '../../../src/domain/revenue.ts'

export const YearRecapMessage = UiSchema.TaggedEnum({
  ChangedYear: { year: Schema.Number },
  RequestedCopy: { text: Schema.String },
  Copied: { ok: Schema.Boolean },
  RequestedRetry: {},
  Ignored: {},
})

const RetryYear = refetch('revenue/RetryRecap', RevenueYear)

const YearLine = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  nature: Schema.String,
  footer: Schema.Boolean,
  months: Schema.Array(Schema.NullOr(Schema.Number)),
  net: Schema.NullOr(Schema.Number),
  vat: Schema.NullOr(Schema.Number),
})
type YearLine = typeof YearLine.Type

const Totals = Schema.Struct({ months: Schema.Array(Schema.Number), total: Schema.Number })
type Totals = typeof Totals.Type

interface YearDataOptions {
  readonly rows: ReadonlyArray<RevenueYearRow>
  readonly net: Totals
  readonly gross: Totals
  readonly vat: Totals
}

const amount = (value: number | null | undefined) => (value === null || value === undefined ? '—' : euroLabel(value))

const yearLines = (data: YearDataOptions): ReadonlyArray<YearLine> => {
  return [
    ...data.rows.map(row => {
      return {
        id: row.id,
        name: row.name,
        nature: 'Saisie ' + vatLabel(row.vat_mode, row.vat_rate),
        footer: false,
        months: row.months,
        net: row.total_net,
        vat: row.total_vat,
      }
    }),
    {
      id: 'net',
      name: 'Total HT',
      nature: 'Toutes sources',
      footer: true,
      months: data.net.months,
      net: data.net.total,
      vat: null,
    },
    {
      id: 'gross',
      name: 'Total TTC',
      nature: 'Sources saisies TTC',
      footer: true,
      months: data.gross.months,
      net: null,
      vat: null,
    },
    {
      id: 'vat',
      name: 'TVA',
      nature: 'Sources saisies TTC',
      footer: true,
      months: data.vat.months,
      net: null,
      vat: data.vat.total,
    },
  ]
}

const crumbOf = (year: number) => setCrumb('Récapitulatif ' + year)

export const YearRecapNoDeps = Html.component({
  name: 'RevenueYear',
  props: Schema.Struct({ today: Schema.String }),
  model: Schema.Struct({ year: Schema.Number, copied: Schema.String, manual: Schema.Boolean }),
  message: YearRecapMessage,
  queries: { recap: { query: RevenueYear, args: ({ model }) => ({ params: { year: model.year } }) } },
}).make({
  init: $ => {
    const year = Number($.props.today.slice(0, 4))
    return $.set({ year, copied: '', manual: false }).run(crumbOf(year))
  },
  update: {
    ChangedYear: ($, { year }) => $.evolve({ year, copied: '', manual: false }).run(crumbOf(year)),
    RequestedCopy: ($, { text }) => {
      return $.evolve({ copied: '' }).run(
        CopyText.make({ text }).pipe(Command.map(ok => YearRecapMessage.Copied({ ok }))),
      )
    },
    Copied: ($, { ok }) => {
      return ok
        ? $.evolve({ copied: 'Tableau copié. Vous pouvez le coller dans Excel.', manual: false })
        : $.evolve({
            copied:
              'La copie automatique est indisponible. Sélectionnez le tableau ci-dessous et copiez-le manuellement.',
            manual: true,
          })
    },
    RequestedRetry: $ => $.run(RetryYear.make().pipe(Command.asNoop)),
    Ignored: $ => $,
  },
  view: (h, model) => {
    const { today } = h.props
    const { year } = model
    const periods = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
    return Page(h, {
      title: 'Récapitulatif ' + year,
      description:
        'Montants mois par mois tels que saisis, TTC ou HT selon la source, avec les totaux HT et TVA, prêts à coller dans Excel.',
      children: [
        PeriodNav(h, {
          label: 'Navigation par année',
          previous: 'Précédente',
          current: 'Année courante',
          next: 'Suivante',
          onPrevious: YearRecapMessage.ChangedYear({ year: year - 1 }),
          onCurrent: YearRecapMessage.ChangedYear({ year: Number(today.slice(0, 4)) }),
          onNext: YearRecapMessage.ChangedYear({ year: year + 1 }),
        }),
        AsyncResult.match(h.queries.recap, {
          onInitial: () => Loading(h, { error: '', retry: YearRecapMessage.RequestedRetry() }),
          onFailure: () => {
            return Loading(h, { error: resultError(h.queries.recap), retry: YearRecapMessage.RequestedRetry() })
          },
          onSuccess: ({ value }) => {
            return h.div.class(stack({ gap: '4' })).children(
              Card(h, {
                children: [
                  Text(h, { bold: true }).children(
                    `Total ${year} : ${euroLabel(value.net.total)} HT toutes sources · ${euroLabel(value.gross.total)} TTC ` +
                      `et ${euroLabel(value.vat.total)} de TVA sur les sources TTC`,
                  ),
                  RevenueChart(h, {
                    year,
                    today,
                    months: value.net.months.map((total, index) => {
                      return value.rows.some(row => row.months[index] !== null) ? total : null
                    }),
                  }),
                ],
              }),
              value.rows.length
                ? DataTable(h, {
                    label: 'Chiffre d’affaires par source et par mois',
                    rows: yearLines(value),
                    rowKey: row => row.id,
                    columns: [
                      {
                        key: 'name',
                        header: 'Source',
                        cell: row => {
                          return h.div
                            .class(stack({ gap: '0.5' }))
                            .children(
                              row.footer
                                ? Span(h, { bold: true }).children(row.name)
                                : Link(h, '#services/' + row.id, [row.name]),
                              Span(h, { tone: 'muted', size: 'xs' }).children(row.nature),
                            )
                        },
                      },
                      ...periods.map((period, index) => {
                        return {
                          key: period,
                          header: monthLabel(period, 'short'),
                          align: 'end' as const,
                          nowrap: true,
                          cell: (row: YearLine) => amount(row.months[index]),
                        }
                      }),
                      {
                        key: 'net',
                        header: 'Total HT',
                        align: 'end',
                        nowrap: true,
                        cell: row => Span(h, { bold: true }).children(amount(row.net)),
                      },
                      { key: 'vat', header: 'TVA', align: 'end', nowrap: true, cell: row => amount(row.vat) },
                    ],
                  })
                : Text(h).children('Aucune source de prestation configurée.'),
              h.div.children(
                ActionButton(h, {
                  label: 'Copier le tableau pour Excel',
                  variant: 'primary',
                  busy: h.isRunning(CopyText),
                  onPress: YearRecapMessage.RequestedCopy({ text: value.tsv }),
                }),
              ),
              model.copied ? h.p.attr('role', 'status').children(Text(h).children(model.copied)) : null,
              model.manual
                ? TextAreaField(h, {
                    key: 'manual',
                    label: 'Tableau à copier manuellement',
                    description: 'Sélectionnez tout le contenu, puis copiez-le et collez-le dans Excel.',
                    value: value.tsv,
                    readOnly: true,
                    rows: 8,
                    onUpdate: () => YearRecapMessage.Ignored(),
                  })
                : null,
            )
          },
        }),
      ],
    })
  },
})

export const RevenueYearRecap = YearRecapNoDeps.pipe(Component.provide(RevenueYear.layer))
