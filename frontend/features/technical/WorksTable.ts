import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Loading } from '../../components/Feedback.ts'
import { TechnicalWorks } from '../../api/technical.ts'
import { instantLabel } from '../../components/Journal.ts'
import { Priority } from '../../../src/domain/priority.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { PriorityToken, plural } from '../cleaning/status.ts'
import { periodLabel, workHref, WorkToken } from './shared.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { DataTable, Pagination } from '../../components/Table.ts'
import { PAGE_SIZE, WorkFilter } from '../../../src/domain/technical.ts'

export const PriorityFilter = Schema.Literals(['all', ...Priority.literals])
export type PriorityFilter = typeof PriorityFilter.Type

export const WorksQuery = Schema.Struct({
  q: Schema.String,
  status: WorkFilter,
  location: Schema.String,
  supplier: Schema.String,
  priority: PriorityFilter,
})
export type WorksQuery = typeof WorksQuery.Type

export const worksQuery = (query: WorksQuery) => {
  return {
    status: query.status,
    ...(query.q.trim() ? { q: query.q } : {}),
    ...(query.location ? { location: query.location } : {}),
    ...(query.supplier ? { supplier: query.supplier } : {}),
    ...(query.priority === 'all' ? {} : { priority: query.priority }),
  }
}

const WorksTableMessage = UiSchema.TaggedEnum({ ChangedPage: { page: Schema.Number }, RequestedRetry: {} })
const RetryWorks = refetch('technical/RetryWorksTable', TechnicalWorks)

export const WorksTable = Html.component({
  name: 'WorksTable',
  props: WorksQuery,
  model: Schema.Struct({ page: Schema.Number }),
  message: WorksTableMessage,
  queries: {
    works: {
      query: TechnicalWorks,
      args: ({ props, model }) => ({ query: { ...worksQuery(props), page: model.page } }),
    },
  },
})
  .make({
    init: () => ({ page: 1 }),
    update: {
      ChangedPage: ($, { page }) => $.evolve({ page }),
      RequestedRetry: $ => $.run(RetryWorks.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      const retry = WorksTableMessage.RequestedRetry()
      return AsyncResult.match(h.queries.works, {
        onInitial: () => Loading(h, { error: '', retry }),
        onFailure: () => Loading(h, { error: resultError(h.queries.works), retry }),
        onSuccess: ({ value: page }) => {
          if (!page.items.length) return Text(h).children('Aucun chantier ne correspond à ces critères.')
          return h.div.class(stack({ gap: '3' })).children(
            Span(h, { tone: 'muted', size: 'sm' }).children(
              plural(page.total, 'chantier', 'chantiers') +
                ' · ' +
                page.active +
                ' en cours ou à venir dans la résidence',
            ),
            DataTable(h, {
              label: 'Travaux',
              rows: page.items,
              rowKey: row => row.id,
              columns: [
                {
                  key: 'title',
                  header: 'Chantier',
                  cell: row => {
                    return h.div
                      .class(stack({ gap: '0.5' }))
                      .children(
                        Link(h, workHref(row.id), [row.title]),
                        Span(h, { tone: 'muted', size: 'xs' }).children(row.locations.join(', ')),
                      )
                  },
                },
                { key: 'priority', header: 'Priorité', cell: row => PriorityToken(h, row.priority) },
                { key: 'status', header: 'Statut', cell: row => WorkToken(h, row.status) },
                {
                  key: 'dates',
                  header: 'Dates',
                  cell: row => {
                    return row.actual_start
                      ? periodLabel(row.actual_start, row.actual_end)
                      : periodLabel(row.planned_start, row.planned_end)
                  },
                },
                { key: 'suppliers', header: 'Fournisseurs', cell: row => row.suppliers.join(', ') || '—' },
                {
                  key: 'next',
                  header: 'Prochaine intervention',
                  cell: row => (row.next_intervention ? instantLabel(row.next_intervention) : '—'),
                },
              ],
            }),
            Pagination(h, {
              label: 'Pagination des travaux',
              page: model.page,
              total: page.total,
              pageSize: PAGE_SIZE,
              onPage: next => WorksTableMessage.ChangedPage({ page: next }),
            }),
          )
        },
      })
    },
  })
  .pipe(Component.provide(TechnicalWorks.layer))
