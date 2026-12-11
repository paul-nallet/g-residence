import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Loading } from '../../components/Feedback.ts'
import { LinkButton } from '../../components/Button.ts'
import { CleaningLotTasks } from '../../api/cleaning.ts'
import { Heading, Link, Text } from '../../components/Text.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { PriorityToken, TaskProgress, TaskState } from './status.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'

const LotCleaningMessage = UiSchema.TaggedEnum({ ChangedPage: { page: Schema.Number }, RequestedRetry: {} })
const RetryTasks = refetch('cleaning/RetryLotTasks', CleaningLotTasks)

export const LotCleaning = Html.component({
  name: 'LotCleaning',
  props: Schema.Struct({ lotId: Schema.String, archived: Schema.Boolean }),
  model: Schema.Struct({ page: Schema.Number }),
  message: LotCleaningMessage,
  queries: {
    tasks: {
      query: CleaningLotTasks,
      args: ({ props, model }) => ({ params: { id: props.lotId }, query: { page: model.page } }),
    },
  },
})
  .make({
    init: () => ({ page: 1 }),
    update: {
      ChangedPage: ($, { page }) => $.evolve({ page }),
      RequestedRetry: $ => $.run(RetryTasks.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      const { lotId, archived } = h.props
      return h.div.class(stack({ gap: '3' })).children(
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
          Heading(h, 2).children('Ménage'),
          archived
            ? null
            : LinkButton(h, {
                label: 'Planifier un ménage',
                variant: 'primary',
                href: '#cleaning?planifier=' + lotId,
              }),
        ),
        AsyncResult.match(h.queries.tasks, {
          onInitial: () => Loading(h, { error: '', retry: LotCleaningMessage.RequestedRetry() }),
          onFailure: () => {
            return Loading(h, { error: resultError(h.queries.tasks), retry: LotCleaningMessage.RequestedRetry() })
          },
          onSuccess: ({ value }) => {
            if (!value.items.length) return Text(h).children('Aucun ménage enregistré pour ce lot.')
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Ménages du lot',
                rows: value.items,
                rowKey: task => task.id,
                columns: [
                  {
                    key: 'day',
                    header: 'Jour',
                    nowrap: true,
                    cell: task => Link(h, '#cleaning/' + task.id, [dateLabel(task.day)]),
                  },
                  { key: 'agent', header: 'Agent', cell: task => task.agent_name },
                  { key: 'template', header: 'Fiche', cell: task => task.template_name || 'Sans fiche' },
                  { key: 'handled', header: 'Points traités', cell: task => TaskProgress(h, task) },
                  { key: 'priority', header: 'Priorité', cell: task => PriorityToken(h, task.priority) },
                  { key: 'status', header: 'Statut', cell: task => TaskState(h, task) },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des ménages',
                page: model.page,
                total: value.total,
                pageSize: 20,
                onPage: page => LotCleaningMessage.ChangedPage({ page }),
              }),
            )
          },
        }),
      )
    },
  })
  .pipe(Component.provide(CleaningLotTasks.layer))
