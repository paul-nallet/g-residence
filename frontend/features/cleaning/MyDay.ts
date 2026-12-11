import { Html } from 'effect/ui/html'
import { Layer, Schema, Stream } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, Subscription, UiSchema } from 'effect/ui'

import { OfflineStatus } from './taskViews.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { resultError } from '../../effect/errors.ts'
import { addDays } from '../../../src/domain/rules.ts'
import { Progress } from '../../components/Progress.ts'
import { setHashParams } from '../../effect/browser.ts'
import { List, ListItem } from '../../components/List.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { Banner, Loading } from '../../components/Feedback.ts'
import { Heading, Link, Text } from '../../components/Text.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { applyOps, Outbox, pendingSince } from '../../lib/cleaningOps.ts'
import { PriorityToken, plural, ReviewToken, taskTarget } from './status.ts'
import { ArrivalToken, CleaningTypeToken, dayLabel, timeLabel } from './labels.ts'
import { DismissFailure, OfflineDay, OfflineQueue, outboxChanges, OutboxState } from '../../effect/offline.ts'

export const MyDayMessage = UiSchema.TaggedEnum({
  ChangedDate: { date: Schema.String },
  OutboxChanged: { state: OutboxState },
  Dismissed: { opId: Schema.String },
  RequestedRetry: {},
})

const RetryDay = refetch('cleaning/RetryMyDay', OfflineDay)
const emptyOutbox: Outbox = { ops: [], sent: [], failed: [], flushing: false }

export const CleaningMyDayNoDeps = Html.component({
  name: 'CleaningMyDay',
  props: Schema.Struct({ me: Me, today: Schema.String, query: Schema.String }),
  model: Schema.Struct({ date: Schema.String, outbox: Outbox, reachable: Schema.Boolean }),
  message: MyDayMessage,
  queries: {
    day: { query: OfflineDay, args: ({ props, model }) => ({ userId: props.me.id, date: model.date }) },
  },
}).make({
  init: ({ props }) => {
    return { date: paramsOf(props.query).get('date') || props.today, outbox: emptyOutbox, reachable: true }
  },
  update: {
    ChangedDate: ($, { date }) => $.evolve({ date }).run(setHashParams({ date: date === $.props.today ? '' : date })),
    OutboxChanged: ($, { state }) => {
      const next = $.evolve({ outbox: state.outbox, reachable: state.reachable })
      if (!state.reachable || $.model.reachable) return next
      return next.run(RetryDay.make().pipe(Command.asNoop))
    },
    Dismissed: ($, { opId }) => $.run(DismissFailure.make({ userId: $.props.me.id, opId }).pipe(Command.asNoop)),
    RequestedRetry: $ => $.run(RetryDay.make().pipe(Command.asNoop)),
  },
  subscriptions: ({ props }) => {
    return [
      Subscription.make('outbox', props.me.id, () => {
        return outboxChanges(props.me.id).pipe(Stream.map(state => MyDayMessage.OutboxChanged({ state })))
      }),
    ]
  },
  view: (h, model) => {
    const { me, today } = h.props
    const loaded = AsyncResult.getOrElse(h.queries.day, () => null)
    const ops = loaded ? pendingSince(model.outbox, loaded.loadedAt) : []
    const tasks = (loaded?.value.tasks ?? []).map(detail => applyOps(detail, ops, me.name).task)
    const todo = tasks.filter(task => task.status === 'planned')
    const done = tasks.filter(task => task.status === 'done')
    const content = () => {
      if (!loaded) return [Loading(h, { error: resultError(h.queries.day), retry: MyDayMessage.RequestedRetry() })]
      if (!todo.length && !done.length) return [Text(h).children('Aucun ménage prévu ce jour.')]
      return [
        Progress(h, { key: 'lots', label: 'Lots terminés', value: done.length, max: todo.length + done.length }),
        todo.length
          ? h.div.class(stack({ gap: '3' })).children(
              todo.map((task, index) => {
                return h.div.key(task.id).children(
                  Card(h, {
                    label: taskTarget(task),
                    muted: index > 0,
                    children: [
                      h.div
                        .class(hstack({ gap: '2', flexWrap: 'wrap' }))
                        .children(
                          Heading(h, 2).children(
                            Link(h, '#cleaning/' + task.id, [index + 1 + '. ' + taskTarget(task)]).attr(
                              'aria-label',
                              'Ouvrir ' + taskTarget(task),
                            ),
                          ),
                          index === 0 ? Token(h, 'Prochain lot', 'blue') : null,
                          ArrivalToken(h, task),
                          CleaningTypeToken(h, task.type),
                          ReviewToken(h, task),
                          task.priority === 'normal' ? null : PriorityToken(h, task.priority),
                        ),
                      task.total
                        ? Progress(h, {
                            key: 'points:' + task.id,
                            label: 'Points traités',
                            value: task.handled,
                            max: task.total,
                          })
                        : null,
                      task.note ? Text(h).children('Consigne : ' + (task.note.split('\n')[0] ?? '')) : null,
                    ],
                  }),
                )
              }),
            )
          : Banner(h, 'success', 'Journée terminée · tous vos lots du jour sont faits.'),
        done.length
          ? h.section.class(stack({ gap: '2' })).children(
              Heading(h, 2).children('Terminés'),
              List(h, {
                dividers: true,
                label: 'Lots terminés',
                children: done.map(task => {
                  return ListItem(h, {
                    key: task.id,
                    label: taskTarget(task),
                    href: '#cleaning/' + task.id,
                    ...(task.completed_at ? { description: 'Terminé ' + timeLabel(task.completed_at) } : {}),
                    end: [
                      task.issues ? Token(h, plural(task.issues, 'anomalie', 'anomalies'), 'orange') : null,
                      ReviewToken(h, task),
                    ],
                  })
                }),
              }),
            )
          : null,
      ]
    }
    return Page(h, {
      title: 'Ma journée',
      description: 'Vos lots dans l’ordre de passage. Ouvrez un lot pour cocher sa checklist.',
      children: [
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap' })).children(
          PeriodNav(h, {
            label: 'Navigation par jour',
            previous: 'Précédent',
            current: 'Aujourd’hui',
            next: 'Suivant',
            onPrevious: MyDayMessage.ChangedDate({ date: addDays(model.date, -1) }),
            onCurrent: MyDayMessage.ChangedDate({ date: today }),
            onNext: MyDayMessage.ChangedDate({ date: addDays(model.date, 1) }),
          }),
          Text(h, { bold: true }).children(dayLabel(model.date)),
        ),
        OfflineStatus(h, {
          outbox: model.outbox,
          savedAt: loaded?.savedAt ?? null,
          onDismiss: opId => MyDayMessage.Dismissed({ opId }),
        }),
        ...content(),
      ],
    })
  },
})

export const CleaningMyDay = CleaningMyDayNoDeps.pipe(
  Component.provide(Layer.mergeAll(OfflineDay.layer, DismissFailure.layer, OfflineQueue.layer)),
)
