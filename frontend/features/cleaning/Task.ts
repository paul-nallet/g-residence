import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Layer, Option, Schema, Stream } from 'effect'
import { Command, Component, Subscription, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { Text } from '../../components/Text.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { Progress } from '../../components/Progress.ts'
import { List, ListItem } from '../../components/List.ts'
import { ConfirmDialog } from '../../components/Dialog.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { navigate, setCrumb } from '../../effect/browser.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { Banner, Feedback, Loading } from '../../components/Feedback.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { PriorityToken, plural, taskTarget, TaskState } from './status.ts'
import { CommentThread, ItemList, Lines, OfflineStatus } from './taskViews.ts'
import { applyOps, NewCleaningOp, Outbox, pendingSince } from '../../lib/cleaningOps.ts'
import { ArrivalToken, CleaningTypeToken, CleanlinessToken, dayLabel, kinds, shortTarget, timeLabel } from './labels.ts'
import {
  NoteEditor,
  ReviewEditor,
  SaveAsTemplate,
  SupplyEditor,
  TaskChecklistEditor,
  TaskEditor,
} from './taskEditors.ts'
import {
  DismissFailure,
  EnqueueOp,
  OfflineDay,
  OfflineQueue,
  OfflineTask,
  outboxChanges,
  OutboxState,
} from '../../effect/offline.ts'
import {
  CleaningItem,
  CleaningItemKind,
  CleaningItemState,
  type CleaningTask,
  type CleaningTaskDetail as TaskDetail,
} from '../../../src/domain/cleaning.ts'
import {
  CleaningCheckAll,
  CleaningCreateIssue,
  CleaningItem as SetItem,
  CleaningOptions,
  CleaningStatus,
  CleaningTask as TaskQuery,
  CleaningTasks,
} from '../../api/cleaning.ts'

const Dialog = Schema.Literals(['edit', 'checklist', 'template', 'finish', 'cancel', 'comment', 'approved', 'revision'])
type Dialog = typeof Dialog.Type

export const TaskMessage = UiSchema.TaggedEnum({
  Loaded: { day: Schema.String, agent: Schema.String, label: Schema.String },
  OutboxChanged: { state: OutboxState },
  Opened: { dialog: Dialog },
  OpenedIssue: { item: CleaningItem },
  OpenedSupply: { comment: Schema.String },
  Closed: {},
  SetState: { item: CleaningItem, state: CleaningItemState },
  Settled: { itemId: Schema.String },
  FailedItem: { itemId: Schema.String, error: Schema.String },
  CheckedAll: { kind: CleaningItemKind },
  ChangedStatus: { status: Schema.Literals(['planned', 'cancelled']), message: Schema.String },
  CreatedIssue: { itemId: Schema.String },
  Done: { message: Schema.String },
  Failed: { error: Schema.String },
  Queued: { op: NewCleaningOp, message: Schema.String },
  CreatedTemplate: { id: Schema.String },
  Picked: { action: Schema.String },
  Dismissed: { opId: Schema.String },
  RequestedRetry: {},
})

const RetryOnline = refetch('cleaning/RetryTask', TaskQuery)
const RetryOffline = refetch('cleaning/RetryOfflineTask', OfflineTask)
const RetryDay = refetch('cleaning/RetryOfflineDay', OfflineDay)

const done = (message: string) => {
  return Command.match({
    onSuccess: () => TaskMessage.Done({ message }),
    onFailure: (error: unknown) => TaskMessage.Failed({ error: errorMessage(error) }),
  })
}

const loaded = (detail: TaskDetail) => {
  const { task } = detail
  return TaskMessage.Loaded({
    day: task.day,
    agent: task.agent_id,
    label: shortTarget(task) + ' · ' + dateLabel(task.day),
  })
}

const emptyOutbox: Outbox = { ops: [], sent: [], failed: [], flushing: false }

const footerSummary = (remaining: number) => {
  return remaining > 0
    ? 'Il reste ' + plural(remaining, 'point', 'points') + ' à traiter'
    : 'Tous les points sont traités'
}

export const CleaningTaskDetailNoDeps = Html.component({
  name: 'CleaningTaskDetail',
  props: Schema.Struct({ id: Schema.String, me: Me, today: Schema.String }),
  model: Schema.Struct({
    day: Schema.String,
    agent: Schema.String,
    dialog: Schema.NullOr(Dialog),
    issue: Schema.NullOr(CleaningItem),
    supply: Schema.NullOr(Schema.String),
    overrides: Schema.Record(Schema.String, CleaningItemState),
    success: Schema.String,
    failure: Schema.String,
    outbox: Outbox,
    reachable: Schema.Boolean,
  }),
  message: TaskMessage,
  queries: {
    online: {
      query: TaskQuery,
      args: ({ props }) => (props.me.role === 'cleaner' ? undefined : { params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), { onNone: () => undefined, onSome: loaded })
      },
    },
    offline: {
      query: OfflineTask,
      args: ({ props }) => (props.me.role === 'cleaner' ? { userId: props.me.id, id: props.id } : undefined),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: value => loaded(value.value),
        })
      },
    },
    options: {
      query: CleaningOptions,
      args: ({ props }) => (props.me.role === 'cleaner' ? undefined : {}),
    },
    sameDay: {
      query: CleaningTasks,
      args: ({ props, model }) => {
        if (props.me.role === 'cleaner' || !model.day) return undefined
        return { query: { from: model.day, to: model.day, agent: model.agent } }
      },
    },
    myDay: {
      query: OfflineDay,
      args: ({ props, model }) => {
        return props.me.role === 'cleaner' && model.day ? { userId: props.me.id, date: model.day } : undefined
      },
    },
  },
}).make({
  init: () => {
    return {
      day: '',
      agent: '',
      dialog: null,
      issue: null,
      supply: null,
      overrides: {},
      success: '',
      failure: '',
      outbox: emptyOutbox,
      reachable: true,
    }
  },
  update: {
    Loaded: ($, { day, agent, label }) => $.evolve({ day, agent }).run(setCrumb(label)),
    OutboxChanged: ($, { state }) => {
      const next = $.evolve({ outbox: state.outbox, reachable: state.reachable })
      if (!state.reachable || $.model.reachable) return next
      return next.run(RetryOffline.make().pipe(Command.asNoop)).run(RetryDay.make().pipe(Command.asNoop))
    },
    Opened: ($, { dialog }) => $.evolve({ dialog, success: '', failure: '' }),
    OpenedIssue: ($, { item }) => $.evolve({ issue: item, success: '', failure: '' }),
    OpenedSupply: ($, { comment }) => $.evolve({ supply: comment, success: '', failure: '' }),
    Closed: $ => $.evolve({ dialog: null, issue: null, supply: null }),
    SetState: ($, { item, state }) => {
      const cleared = $.evolve({ success: '', failure: '' })
      if ($.props.me.role === 'cleaner') {
        const op = { kind: 'item', taskId: $.props.id, itemId: item.id, state, note: '' } as const
        return cleared.run(EnqueueOp.make({ userId: $.props.me.id, op }).pipe(Command.asNoop))
      }
      return cleared.evolve({ overrides: { ...$.model.overrides, [item.id]: state } }).run(
        SetItem.make({ params: { id: item.id }, payload: { state, note: '' } }).pipe(
          Command.match({
            onSuccess: () => TaskMessage.Settled({ itemId: item.id }),
            onFailure: error => TaskMessage.FailedItem({ itemId: item.id, error: errorMessage(error) }),
          }),
        ),
      )
    },
    Settled: ($, { itemId }) => {
      return $.evolve({
        overrides: Object.fromEntries(Object.entries($.model.overrides).filter(([key]) => key !== itemId)),
      })
    },
    FailedItem: ($, { itemId, error }) => {
      return $.evolve({
        failure: error,
        overrides: Object.fromEntries(Object.entries($.model.overrides).filter(([key]) => key !== itemId)),
      })
    },
    CheckedAll: ($, { kind }) => {
      if ($.props.me.role === 'cleaner') {
        const op = { kind: 'checkAll', taskId: $.props.id, itemKind: kind } as const
        return $.run(EnqueueOp.make({ userId: $.props.me.id, op }).pipe(Command.asNoop))
      }
      return $.evolve({ success: '', failure: '' }).run(
        CleaningCheckAll.make({ params: { id: $.props.id }, payload: { kind } }).pipe(done('')),
      )
    },
    ChangedStatus: ($, { status, message }) => {
      return $.evolve({ failure: '' }).run(
        CleaningStatus.make({ params: { id: $.props.id }, payload: { status, report: '' } }).pipe(done(message)),
      )
    },
    CreatedIssue: ($, { itemId }) => {
      return $.evolve({ failure: '' }).run(
        CleaningCreateIssue.make({ params: { id: itemId } }).pipe(
          done('Signalement créé : retrouvez-le dans Technique.'),
        ),
      )
    },
    Done: ($, { message }) => $.evolve({ dialog: null, issue: null, supply: null, success: message }),
    Failed: ($, { error }) => $.evolve({ failure: error }),
    Queued: ($, { op, message }) => {
      return $.evolve({ dialog: null, issue: null, success: message, failure: '' }).run(
        EnqueueOp.make({ userId: $.props.me.id, op }).pipe(Command.asNoop),
      )
    },
    CreatedTemplate: ($, { id }) => $.evolve({ dialog: null }).run(navigate('#cleaning/fiches/' + id)),
    Picked: ($, { action }) => {
      if (action === 'supply') return $.evolve({ supply: '', success: '', failure: '' })
      return Dialog.literals.includes(action as Dialog) ? $.evolve({ dialog: action as Dialog, success: '' }) : $
    },
    Dismissed: ($, { opId }) => {
      return $.run(DismissFailure.make({ userId: $.props.me.id, opId }).pipe(Command.asNoop))
    },
    RequestedRetry: $ => {
      return $.run(RetryOnline.make().pipe(Command.asNoop)).run(RetryOffline.make().pipe(Command.asNoop))
    },
  },
  subscriptions: ({ props }) => {
    return [
      props.me.role === 'cleaner' &&
        Subscription.make('outbox', props.me.id, () => {
          return outboxChanges(props.me.id).pipe(Stream.map(state => TaskMessage.OutboxChanged({ state })))
        }),
    ]
  },
  view: (h, model) => {
    const { me, today } = h.props
    const manager = me.role !== 'cleaner'
    const offline = AsyncResult.getOrElse(h.queries.offline, () => null)
    const source = manager
      ? AsyncResult.getOrElse(h.queries.online, () => null)
      : offline && applyOps(offline.value, pendingSince(model.outbox, offline.loadedAt), me.name)
    if (!source) {
      return Page(h, {
        title: 'Tâche de ménage',
        children: [
          Loading(h, {
            error: manager ? resultError(h.queries.online) : resultError(h.queries.offline),
            retry: TaskMessage.RequestedRetry(),
          }),
        ],
      })
    }
    const { task } = source
    const items = source.items.map(item => {
      const state = model.overrides[item.id]
      return state ? { ...item, state } : item
    })
    const editable = task.status === 'planned'
    const reviewable = manager && task.status === 'done' && task.review !== 'approved'
    const commentable = task.status !== 'cancelled'
    const lastRevision = source.comments.findLast(comment => comment.kind === 'revision')
    const handled = items.filter(item => item.state !== 'todo').length
    const issues = items.filter(item => item.state === 'issue').length
    const remaining = items.length - handled
    const others: ReadonlyArray<CleaningTask> = manager
      ? AsyncResult.getOrElse(h.queries.sameDay, () => [])
      : (AsyncResult.getOrElse(h.queries.myDay, () => null)?.value.tasks ?? []).map(other => other.task)
    const next = others.find(other => other.status === 'planned' && other.id !== task.id)
    const busy =
      h.isRunning(CleaningStatus) ||
      h.isRunning(CleaningCheckAll) ||
      h.isRunning(CleaningCreateIssue) ||
      h.isRunning(SetItem)
    const options = AsyncResult.getOrElse(h.queries.options, () => null)
    const itemAction = (item: CleaningItem) => {
      if (!manager) return null
      if (item.issue_id) {
        return LinkButton(h, {
          label: item.issue_status === 'open' ? 'Signalement ouvert' : 'Signalement traité',
          href: '#technical/signalements',
          size: 'sm',
          variant: 'ghost',
        })
      }
      if (item.state !== 'issue' || task.status === 'cancelled') return null
      return ActionMenu(h, {
        key: 'suites:' + item.id,
        props: {
          label: 'Suites pour ' + item.label,
          variant: 'ghost',
          disabled: busy,
          actions: [
            { value: 'issue', label: 'Créer un signalement technique' },
            { value: 'supply', label: 'Sortie de stock' },
          ],
        },
        onEmit: {
          Picked: ({ value }) => {
            return value === 'issue'
              ? TaskMessage.CreatedIssue({ itemId: item.id })
              : TaskMessage.OpenedSupply({ comment: item.label + (item.note ? ' : ' + item.note : '') })
          },
        },
      })
    }
    const manageActions = [
      ...(editable ? [{ value: 'edit', label: 'Modifier la tâche' }] : []),
      ...(task.status === 'cancelled' ? [] : [{ value: 'supply', label: 'Sortie de stock' }]),
      ...(items.length ? [{ value: 'template', label: 'Enregistrer comme fiche' }] : []),
      ...(editable ? [{ value: 'cancel', label: 'Annuler la tâche', danger: true }] : []),
    ]
    const footer = () => {
      if (editable) {
        return [
          Text(h, { bold: true }).children(footerSummary(remaining)),
          ActionButton(h, {
            label: 'Terminer le ménage',
            variant: 'primary',
            size: 'lg',
            disabled: remaining > 0 || busy,
            onPress: TaskMessage.Opened({ dialog: 'finish' }),
          }),
        ]
      }
      if (task.status !== 'done') return null
      return [
        Text(h, { bold: true }).children('Ménage terminé'),
        next
          ? LinkButton(h, {
              label: 'Lot suivant : ' + taskTarget(next),
              variant: 'primary',
              size: 'lg',
              href: '#cleaning/' + next.id,
            })
          : LinkButton(h, { label: manager ? 'Retour au planning' : 'Retour à ma journée', href: '#cleaning' }),
      ]
    }
    const footerContent = footer()
    const dialog = (kind: Dialog) => model.dialog === kind
    const editorEvents = {
      Closed: () => TaskMessage.Closed(),
      Saved: ({ message }: { readonly message: string }) => TaskMessage.Done({ message }),
      Queued: ({ op, message }: { readonly op: NewCleaningOp; readonly message: string }) => {
        return TaskMessage.Queued({ op, message })
      },
      Created: ({ id }: { readonly id: string }) => TaskMessage.CreatedTemplate({ id }),
    }
    return Page(h, {
      title: taskTarget(task),
      description: dayLabel(task.day) + ' · ' + task.agent_name + ' · ' + (task.template_name || 'Sans fiche'),
      actions: [
        reviewable
          ? ActionButton(h, {
              label: 'Valider',
              variant: 'primary',
              disabled: busy,
              onPress: TaskMessage.Opened({ dialog: 'approved' }),
            })
          : null,
        reviewable
          ? ActionButton(h, {
              label: 'Demander une reprise',
              disabled: busy,
              onPress: TaskMessage.Opened({ dialog: 'revision' }),
            })
          : null,
        manager && task.status === 'done'
          ? ActionButton(h, {
              label: 'Rouvrir',
              busy: h.isRunning(CleaningStatus),
              onPress: TaskMessage.ChangedStatus({ status: 'planned', message: 'Tâche rouverte.' }),
            })
          : null,
        manager && task.status === 'cancelled'
          ? ActionButton(h, {
              label: 'Rétablir',
              busy: h.isRunning(CleaningStatus),
              onPress: TaskMessage.ChangedStatus({ status: 'planned', message: 'Tâche rétablie.' }),
            })
          : null,
        manager && editable
          ? ActionButton(h, {
              label: 'Modifier la checklist',
              disabled: busy,
              onPress: TaskMessage.Opened({ dialog: 'checklist' }),
            })
          : null,
        task.lot_id ? LinkButton(h, { label: 'Voir le lot', href: '#lots/' + task.lot_id }) : null,
        manager && manageActions.length
          ? ActionMenu(h, {
              key: 'manage',
              props: { label: 'Gérer la tâche', disabled: busy || !options, actions: manageActions },
              onEmit: { Picked: ({ value }) => TaskMessage.Picked({ action: value }) },
            })
          : null,
      ],
      children: [
        h.div
          .class(hstack({ gap: '2', flexWrap: 'wrap' }))
          .children(
            TaskState(h, task),
            PriorityToken(h, task.priority),
            CleaningTypeToken(h, task.type),
            ArrivalToken(h, task),
            manager && task.cleanliness ? CleanlinessToken(h, task.cleanliness) : null,
          ),
        manager
          ? null
          : OfflineStatus(h, {
              outbox: model.outbox,
              savedAt: offline?.savedAt ?? null,
              onDismiss: opId => TaskMessage.Dismissed({ opId }),
            }),
        Feedback(h, { error: model.failure, success: model.success }),
        task.note ? Card(h, { title: 'Consigne', muted: true, children: [Lines(h, task.note)] }) : null,
        task.status === 'planned' && task.review === 'revision' && lastRevision
          ? Card(h, {
              title: 'Reprise demandée par ' + lastRevision.author,
              muted: true,
              children: [Lines(h, lastRevision.body)],
            })
          : null,
        task.status === 'done' && task.completed_at
          ? Text(h).children(
              'Terminé par ' +
                task.completed_by +
                ' le ' +
                timeLabel(task.completed_at) +
                (task.report ? ' · ' + task.report : ''),
            )
          : null,
        task.review === 'approved' && task.reviewed_at
          ? Text(h).children('Validé par ' + task.reviewed_by + ' le ' + timeLabel(task.reviewed_at))
          : null,
        reviewable ? Banner(h, 'info', 'À vérifier : validez le ménage ou demandez une reprise.') : null,
        items.length
          ? Progress(h, { key: 'progress', label: 'Points traités', value: handled, max: items.length })
          : Text(h).children('Aucune checklist pour cette tâche.'),
        h.div.class(stack({ gap: '4' })).children(
          kinds.map(kind => {
            return h.div.key(kind).children(
              ItemList(h, {
                kind,
                items,
                editable,
                onSet: (item, state) => TaskMessage.SetState({ item, state }),
                onReport: item => TaskMessage.OpenedIssue({ item }),
                onCheckAll: target => TaskMessage.CheckedAll({ kind: target }),
                action: itemAction,
              }),
            )
          }),
        ),
        manager && source.supplies.length
          ? Card(h, {
              title: 'Sorties de stock',
              children: [
                List(h, {
                  label: 'Sorties de stock',
                  dividers: true,
                  children: source.supplies.map(entry => {
                    return ListItem(h, {
                      key: entry.id,
                      label: entry.item_name,
                      href: '#stock/' + entry.item_id,
                      description: [dateLabel(entry.occurred_on), entry.actor, entry.comment]
                        .filter(Boolean)
                        .join(' · '),
                      end: [Token(h, entry.quantity + (entry.unit ? ' ' + entry.unit : ''))],
                    })
                  }),
                }),
              ],
            })
          : null,
        CommentThread(h, {
          comments: source.comments,
          add: commentable ? TaskMessage.Opened({ dialog: 'comment' }) : undefined,
        }),
        footerContent
          ? h.div
              .class(
                hstack({
                  gap: '3',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  position: 'sticky',
                  bottom: '0',
                  paddingBlock: '3',
                  bg: 'bg.body',
                  borderTopWidth: '1px',
                  borderColor: 'border',
                }),
              )
              .children(footerContent)
          : null,
        dialog('comment') || dialog('finish')
          ? NoteEditor(h, {
              key: 'note:' + model.dialog,
              props: {
                mode: dialog('comment') ? 'comment' : 'finish',
                task,
                item: null,
                handled,
                issues,
                offline: !manager,
              },
              onEmit: editorEvents,
            })
          : null,
        model.issue
          ? NoteEditor(h, {
              key: 'issue:' + model.issue.id,
              props: { mode: 'issue', task, item: model.issue, handled, issues, offline: !manager },
              onEmit: editorEvents,
            })
          : null,
        model.supply === null
          ? null
          : SupplyEditor(h, { key: 'supply', props: { task, comment: model.supply, today }, onEmit: editorEvents }),
        dialog('approved') || dialog('revision')
          ? ReviewEditor(h, {
              key: 'review:' + model.dialog,
              props: { task, items: source.items, decision: dialog('approved') ? 'approved' : 'revision', today },
              onEmit: editorEvents,
            })
          : null,
        dialog('edit') && options
          ? TaskEditor(h, { key: 'edit', props: { task, options }, onEmit: editorEvents })
          : null,
        dialog('checklist')
          ? TaskChecklistEditor(h, {
              key: 'checklist',
              props: { taskId: task.id, items: source.items },
              onEmit: editorEvents,
            })
          : null,
        dialog('template')
          ? SaveAsTemplate(h, { key: 'template', props: { items: source.items }, onEmit: editorEvents })
          : null,
        ConfirmDialog(h, {
          open: dialog('cancel'),
          danger: true,
          title: 'Annuler le ménage · ' + shortTarget(task) + ' ?',
          message: 'La tâche reste visible comme annulée dans le planning et peut être rétablie.',
          submitLabel: 'Annuler la tâche',
          cancelLabel: 'Garder',
          busy: h.isRunning(CleaningStatus),
          error: model.failure,
          onClose: TaskMessage.Closed(),
          onSubmit: TaskMessage.ChangedStatus({ status: 'cancelled', message: 'Tâche annulée.' }),
        }),
      ],
    })
  },
})

export const CleaningTaskDetail = CleaningTaskDetailNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      TaskQuery.layer,
      OfflineTask.layer,
      OfflineDay.layer,
      CleaningOptions.layer,
      CleaningTasks.layer,
      SetItem.layer,
      CleaningCheckAll.layer,
      CleaningCreateIssue.layer,
      CleaningStatus.layer,
      EnqueueOp.layer,
      DismissFailure.layer,
      OfflineQueue.layer,
    ),
  ),
)
