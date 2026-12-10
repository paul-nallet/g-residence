import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Heading, Text } from '../../components/Text.ts'
import { ActionButton } from '../../components/Button.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { REPORT_PAGE_SIZE } from '../../../src/domain/agenda.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { CopyText, setHashParams } from '../../effect/browser.ts'
import { ReportsWeekly as WeeklyReport } from '../../api/reports.ts'
import { TextAreaField, TextField } from '../../components/Fields.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { addDays, isCivilDate, monday } from '../../../src/domain/rules.ts'

export const ReportsMessage = UiSchema.TaggedEnum({
  ChangedWeek: { day: Schema.String },
  ChangedPage: { page: Schema.Number },
  RequestedCopy: {},
  CopiedReport: { copied: Schema.Boolean },
  RequestedRefresh: {},
})

const RefreshReport = refetch('reports/Refresh', WeeklyReport)

export const ReportsNoDeps = Html.component({
  name: 'Reports',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({ week: Schema.String, page: Schema.Number, copied: Schema.String, manual: Schema.Boolean }),
  message: ReportsMessage,
  queries: {
    report: { query: WeeklyReport, args: ({ model }) => ({ query: { date: model.week, page: model.page } }) },
  },
}).make({
  init: $ => {
    const params = paramsOf($.props.query)
    const week = params.get('semaine') ?? ''
    return {
      week: monday(isCivilDate(week) ? week : $.props.today),
      page: pageParam(params),
      copied: '',
      manual: false,
    }
  },
  update: {
    ChangedWeek: ($, { day }) => {
      if (!isCivilDate(day)) return $.model
      const week = monday(day)
      const current = monday($.props.today)
      return $.evolve({ week, page: 1, copied: '', manual: false }).run(
        setHashParams({ semaine: week === current ? '' : week, page: '' }),
      )
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedCopy: $ => {
      const report = $.queries.report
      if (!AsyncResult.isSuccess(report)) return $.model
      return $.evolve({ copied: '' }).run(
        CopyText.make({ text: report.value.tsv }).pipe(Command.map(copied => ReportsMessage.CopiedReport({ copied }))),
      )
    },
    CopiedReport: ($, { copied }) => {
      return copied
        ? $.evolve({ copied: 'Tableau copié. Vous pouvez le coller dans Excel.', manual: false })
        : $.evolve({
            copied:
              'La copie automatique est indisponible. Sélectionnez le tableau ci-dessous et copiez-le manuellement.',
            manual: true,
          })
    },
    RequestedRefresh: $ => $.evolve({ copied: '', manual: false }).run(RefreshReport.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const current = monday(h.props.today)
    return Page(h, {
      title: 'Bilan hebdomadaire',
      description:
        'Activité de la résidence : mouvements, ménage, technique, stocks, relevés, prestations, lots et retours de l’équipe. Les comptes créés sont visibles pour les administrateurs.',
      children: [
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
          PeriodNav(h, {
            label: 'Navigation par semaine',
            previous: 'Précédente',
            current: 'Cette semaine',
            next: 'Suivante',
            onPrevious: ReportsMessage.ChangedWeek({ day: addDays(model.week, -7) }),
            onCurrent: ReportsMessage.ChangedWeek({ day: current }),
            onNext: ReportsMessage.ChangedWeek({ day: addDays(model.week, 7) }),
          }),
          TextField(h, {
            key: 'week',
            label: 'Une date de la semaine',
            type: 'date',
            value: model.week,
            onUpdate: day => ReportsMessage.ChangedWeek({ day }),
          }),
          ActionButton(h, { label: 'Régénérer le bilan', onPress: ReportsMessage.RequestedRefresh() }),
        ),
        AsyncResult.match(h.queries.report, {
          onInitial: () => Loading(h, { error: '', retry: ReportsMessage.RequestedRefresh() }),
          onFailure: () => {
            return Loading(h, { error: resultError(h.queries.report), retry: ReportsMessage.RequestedRefresh() })
          },
          onSuccess: ({ value }) => {
            return h.div.class(stack({ gap: '4' })).children(
              Heading(h, 2).children(`Du ${dateLabel(value.from)} au ${dateLabel(value.to)}`),
              Text(h).children(`${value.total} événement${value.total > 1 ? 's' : ''}`),
              Text(h, { tone: 'muted' }).children(
                'Réalisations et constats à leur date réelle, journal et retours à leur date d’ajout. Les prestations apparaissent à la date de saisie ou de correction, avec leur mois et leur montant HT ou TTC. Le calendrier est inclus via les états des lieux et interventions réalisés. Les activités seulement prévues ou annulées sont exclues.',
              ),
              value.rows.length
                ? h.div.class(stack({ gap: '3' })).children(
                    DataTable(h, {
                      label: 'Bilan de la semaine',
                      rows: value.rows,
                      rowKey: row => {
                        return [row.date, row.module, row.kind, row.subject, row.lot, row.actor, row.comment].join('|')
                      },
                      columns: [
                        { key: 'date', header: 'Date', nowrap: true, cell: row => dateLabel(row.date) },
                        { key: 'module', header: 'Module', cell: row => row.module },
                        { key: 'lot', header: 'Lot', cell: row => row.lot },
                        { key: 'subject', header: 'Objet / lieu', cell: row => row.subject },
                        { key: 'kind', header: 'Type d’événement', cell: row => row.kind },
                        { key: 'actor', header: 'Intervenant', cell: row => row.actor },
                        { key: 'lastName', header: 'Nom', cell: row => row.lastName },
                        { key: 'firstName', header: 'Prénom', cell: row => row.firstName },
                        { key: 'comment', header: 'Commentaire', cell: row => row.comment },
                      ],
                    }),
                    Pagination(h, {
                      label: 'Pagination du bilan',
                      page: model.page,
                      total: value.total,
                      pageSize: REPORT_PAGE_SIZE,
                      onPage: page => ReportsMessage.ChangedPage({ page }),
                    }),
                  )
                : Text(h).children('Aucune activité enregistrée sur cette semaine.'),
              h.div.children(
                ActionButton(h, {
                  label: 'Copier tout le bilan pour Excel',
                  variant: 'primary',
                  onPress: ReportsMessage.RequestedCopy(),
                }),
              ),
              Feedback(h, { success: model.copied }),
              model.manual
                ? TextAreaField(h, {
                    key: 'tsv',
                    readOnly: true,
                    label: 'Tableau à copier manuellement',
                    description: 'Sélectionnez tout le contenu, puis copiez-le et collez-le dans Excel.',
                    value: value.tsv,
                    rows: 8,
                    onUpdate: () => ReportsMessage.CopiedReport({ copied: false }),
                  })
                : null,
            )
          },
        }),
      ],
    })
  },
})

export const Reports = ReportsNoDeps.pipe(Component.provide(WeeklyReport.layer))
