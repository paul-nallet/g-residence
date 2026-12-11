import { Html } from 'effect/ui/html'
import { Toolbar } from 'effect/ui/kit'
import { Layer, Schema, Stream } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, Subscription, UiSchema } from 'effect/ui'

import { ReadinessPanel } from './readiness.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { DataTable } from '../../components/Table.ts'
import { Badge, Token } from '../../components/Token.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionButton } from '../../components/Button.ts'
import { Segmented } from '../../components/Segmented.ts'
import { PeriodNav } from '../../components/PeriodNav.ts'
import { ConfirmDialog } from '../../components/Dialog.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { PriorityFilter } from '../technical/WorksTable.ts'
import { Collapsible } from '../../components/Collapsible.ts'
import { addDays, monday } from '../../../src/domain/rules.ts'
import { priorityFilterOptions } from '../technical/Issues.ts'
import { priorityLabels } from '../../../src/domain/priority.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { Heading, Link, Span, Text } from '../../components/Text.ts'
import { ArrivalToken, CleaningTypeToken, dayLabel } from './labels.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { deviceSettings, DeviceSettings, setHashParams } from '../../effect/browser.ts'
import { CheckboxField, FieldRow, SelectField, TextField } from '../../components/Fields.ts'
import { AGENT_SETTING, BulkEditor, BulkMode, OrderEditor, PlanEditor } from './planEditors.ts'
import { CleaningReviewFilter, CleaningTask, CleaningType } from '../../../src/domain/cleaning.ts'
import { CleaningOptions, CleaningReadiness, CleaningTasks, CleaningBulk } from '../../api/cleaning.ts'
import { PriorityToken, plural, readinessCount, taskTarget, TaskProgress, TaskState } from './status.ts'

const ReviewChoice = Schema.Literals(['all', ...CleaningReviewFilter.literals])
const ViewMode = Schema.Literals(['day', 'week'])
const reviewFilters: Record<CleaningReviewFilter, string> = {
  pending: 'À vérifier',
  approved: 'Validés',
  revision: 'À reprendre',
}
const Planning = Schema.Struct({ lotIds: Schema.Array(Schema.String), type: Schema.NullOr(CleaningType) })
const Ordering = Schema.Struct({ date: Schema.String, tasks: Schema.Array(CleaningTask) })

export const PlanningMessage = UiSchema.TaggedEnum({
  Configured: { settings: DeviceSettings },
  ChangedDate: { date: Schema.String },
  ChangedAgent: { agent: Schema.String },
  ChangedPriority: { priority: PriorityFilter },
  ChangedReview: { review: ReviewChoice },
  ChangedView: { view: ViewMode },
  ClearedFilters: {},
  ToggledReadiness: { open: Schema.Boolean },
  RequestedPlan: { planning: Planning },
  RequestedOrder: { ordering: Ordering },
  Selected: { ids: Schema.Array(Schema.String), checked: Schema.Boolean },
  ClearedSelection: {},
  Picked: { action: Schema.String },
  ClosedEditor: {},
  Saved: { message: Schema.String },
  ConfirmedCancel: {},
  Cancelled: { updated: Schema.Number, skipped: Schema.Number },
  FailedCancel: { error: Schema.String },
  RequestedRetry: {},
})

const RetryTasks = refetch('cleaning/RetryPlanning', CleaningTasks)

const periodOf = (date: string, view: typeof ViewMode.Type) => {
  if (view === 'day') return { from: date, to: date, step: 1 }
  const from = monday(date)
  return { from, to: addDays(from, 6), step: 7 }
}

const rank = (task: CleaningTask, dayTasks: ReadonlyArray<CleaningTask>) => {
  if (task.status !== 'planned' || task.position === null) return ''
  return dayTasks.filter(item => item.status === 'planned').indexOf(task) + 1 + '. '
}

const cancelMessage = (updated: number, skipped: number) => {
  return (
    plural(updated, 'tâche annulée', 'tâches annulées') +
    (skipped ? ' ; ' + plural(skipped, 'tâche ignorée', 'tâches ignorées') : '') +
    '.'
  )
}

export const CleaningPlanningNoDeps = Html.component({
  name: 'CleaningPlanning',
  props: Schema.Struct({ today: Schema.String, query: Schema.String }),
  model: Schema.Struct({
    date: Schema.String,
    agent: Schema.String,
    priority: PriorityFilter,
    review: ReviewChoice,
    view: Schema.NullOr(ViewMode),
    narrow: Schema.Boolean,
    remembered: Schema.String,
    readinessOpen: Schema.NullOr(Schema.Boolean),
    planning: Schema.NullOr(Planning),
    ordering: Schema.NullOr(Ordering),
    bulk: Schema.NullOr(BulkMode),
    cancelling: Schema.Boolean,
    cancelError: Schema.String,
    selected: Schema.Array(Schema.String),
    success: Schema.String,
  }),
  message: PlanningMessage,
  queries: {
    tasks: {
      query: CleaningTasks,
      args: ({ model }) => {
        if (!model.view) return undefined
        const { from, to } = periodOf(model.date, model.view)
        return {
          query: {
            from,
            to,
            ...(model.agent ? { agent: model.agent } : {}),
            ...(model.priority === 'all' ? {} : { priority: model.priority }),
            ...(model.review === 'all' ? {} : { review: model.review }),
          },
        }
      },
    },
    options: { query: CleaningOptions, args: () => ({}) },
    readiness: {
      query: CleaningReadiness,
      args: ({ props, model }) => {
        if (!model.view) return undefined
        return { query: { day: model.view === 'week' ? props.today : model.date } }
      },
    },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    const lot = params.get('planifier') ?? ''
    return {
      date: params.get('date') || props.today,
      agent: params.get('agent') ?? '',
      priority: PriorityFilter.literals.find(value => value === params.get('priorite')) ?? 'all',
      review: ReviewChoice.literals.find(value => value === params.get('verification')) ?? 'all',
      view: ViewMode.literals.find(value => value === params.get('vue')) ?? null,
      narrow: false,
      remembered: '',
      readinessOpen: null,
      planning: lot ? { lotIds: [lot], type: null } : null,
      ordering: null,
      bulk: null,
      cancelling: false,
      cancelError: '',
      selected: [],
      success: '',
    }
  },
  update: {
    Configured: ($, { settings }) => {
      return $.evolve({
        narrow: settings.narrow,
        remembered: settings.setting,
        view: $.model.view ?? (settings.narrow ? 'day' : 'week'),
      })
    },
    ChangedDate: ($, { date }) => {
      if (!date) return $
      return $.evolve({ date, selected: [] }).run(setHashParams({ date: date === $.props.today ? '' : date }))
    },
    ChangedAgent: ($, { agent }) => $.evolve({ agent, selected: [] }).run(setHashParams({ agent })),
    ChangedPriority: ($, { priority }) => {
      return $.evolve({ priority, selected: [] }).run(setHashParams({ priorite: priority === 'all' ? '' : priority }))
    },
    ChangedReview: ($, { review }) => {
      return $.evolve({ review, selected: [] }).run(setHashParams({ verification: review === 'all' ? '' : review }))
    },
    ChangedView: ($, { view }) => $.evolve({ view, selected: [] }).run(setHashParams({ vue: view })),
    ClearedFilters: $ => {
      return $.evolve({ agent: '', priority: 'all', review: 'all', selected: [] }).run(
        setHashParams({ agent: '', priorite: '', verification: '' }),
      )
    },
    ToggledReadiness: ($, { open }) => $.evolve({ readinessOpen: open }),
    RequestedPlan: ($, { planning }) => $.evolve({ planning, success: '' }),
    RequestedOrder: ($, { ordering }) => $.evolve({ ordering, success: '' }),
    Selected: ($, { ids, checked }) => {
      const rest = $.model.selected.filter(id => !ids.includes(id))
      return $.evolve({ selected: checked ? [...rest, ...ids] : rest })
    },
    ClearedSelection: $ => $.evolve({ selected: [] }),
    Picked: ($, { action }) => {
      if (action === 'cancel') return $.evolve({ cancelling: true, cancelError: '', success: '' })
      const bulk = BulkMode.literals.find(mode => mode === action)
      return bulk ? $.evolve({ bulk, success: '' }) : $
    },
    ClosedEditor: $ => {
      return $.evolve({ planning: null, ordering: null, bulk: null, cancelling: false }).run(
        setHashParams({ planifier: '' }),
      )
    },
    Saved: ($, { message }) => {
      return $.evolve({
        planning: null,
        ordering: null,
        bulk: null,
        cancelling: false,
        selected: $.model.ordering ? $.model.selected : [],
        success: message,
      }).run(setHashParams({ planifier: '' }))
    },
    ConfirmedCancel: $ => {
      return $.evolve({ cancelError: '' }).run(
        CleaningBulk.make({ payload: { task_ids: $.model.selected, cancel: true } }).pipe(
          Command.match({
            onSuccess: result => PlanningMessage.Cancelled({ updated: result.updated, skipped: result.skipped }),
            onFailure: error => PlanningMessage.FailedCancel({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Cancelled: ($, { updated, skipped }) => {
      return $.evolve({ cancelling: false, selected: [], success: cancelMessage(updated, skipped) })
    },
    FailedCancel: ($, { error }) => $.evolve({ cancelError: error }),
    RequestedRetry: $ => $.run(RetryTasks.make().pipe(Command.asNoop)),
  },
  subscriptions: () => {
    return [
      Subscription.make('device', AGENT_SETTING, () => {
        return deviceSettings(AGENT_SETTING).pipe(Stream.map(settings => PlanningMessage.Configured({ settings })))
      }),
    ]
  },
  view: (h, model) => {
    const { today } = h.props
    const options = AsyncResult.getOrElse(h.queries.options, () => null)
    const readiness = AsyncResult.getOrElse(h.queries.readiness, () => null)
    const view = model.view ?? 'week'
    const week = view === 'week'
    const { from, to, step } = periodOf(model.date, view)
    const tasks = AsyncResult.getOrElse(h.queries.tasks, () => null)
    const list = tasks ?? []
    const active = list.filter(task => task.status !== 'cancelled')
    const done = active.filter(task => task.status === 'done').length
    const issues = active.reduce((sum, task) => sum + task.issues, 0)
    const toReview = active.filter(task => task.status === 'done' && !task.review).length
    const movable = list.filter(task => task.status === 'planned')
    const chosen = movable.filter(task => model.selected.includes(task.id))
    const filtered = [model.agent, model.priority !== 'all', model.review !== 'all'].filter(Boolean).length
    const agentName = options?.agents.find(item => item.id === model.agent)?.name
    const days = [...new Set(list.map(task => task.day))]
    const editorEvents = {
      Closed: () => PlanningMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => PlanningMessage.Saved({ message }),
    }
    const plan = (lotIds: ReadonlyArray<string>) => {
      return PlanningMessage.RequestedPlan({ planning: { lotIds, type: 'departure' } })
    }
    const selectBox = (task: CleaningTask) => {
      if (task.status !== 'planned') return null
      return CheckboxField(h, {
        key: 'select:' + task.id,
        label: 'Sélectionner ' + taskTarget(task),
        hiddenLabel: true,
        checked: model.selected.includes(task.id),
        onToggle: checked => PlanningMessage.Selected({ ids: [task.id], checked }),
      })
    }
    const dayTable = (day: string) => {
      const dayTasks = list.filter(task => task.day === day)
      const dayMovable = dayTasks.filter(task => task.status === 'planned')
      const allChosen = dayMovable.length > 0 && dayMovable.every(task => model.selected.includes(task.id))
      return h.section
        .key(day)
        .class(stack({ gap: '2' }))
        .children(
          h.div.class(hstack({ gap: '2', justifyContent: 'space-between', flexWrap: 'wrap' })).children(
            h.div
              .class(hstack({ gap: '2' }))
              .children(Heading(h, 2).children(dayLabel(day)), day === today ? Token(h, 'Aujourd’hui', 'blue') : null),
            h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
              dayMovable.length
                ? CheckboxField(h, {
                    key: 'all:' + day,
                    label: allChosen ? 'Tout désélectionner' : 'Tout sélectionner',
                    checked: allChosen,
                    onToggle: checked => {
                      return PlanningMessage.Selected({ ids: dayMovable.map(task => task.id), checked })
                    },
                  })
                : null,
              dayMovable.length > 1
                ? ActionButton(h, {
                    label: 'Ordre de passage',
                    size: 'sm',
                    onPress: PlanningMessage.RequestedOrder({ ordering: { date: day, tasks: dayMovable } }),
                  }).attr('aria-label', 'Ordre de passage du ' + dayLabel(day))
                : null,
            ),
          ),
          model.narrow
            ? List(h, {
                dividers: true,
                label: 'Ménages du ' + dayLabel(day),
                children: dayTasks.map(task => {
                  return ListItem(h, {
                    key: task.id,
                    label: h.span
                      .class(hstack({ gap: '2' }))
                      .children(
                        selectBox(task),
                        Link(h, '#cleaning/' + task.id, [rank(task, dayTasks) + taskTarget(task)]),
                      ),
                    description: [
                      task.agent_name,
                      task.total ? task.handled + '/' + task.total + ' points' : 'Sans checklist',
                      task.issues ? plural(task.issues, 'anomalie', 'anomalies') : '',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    end: [
                      TaskState(h, task),
                      ArrivalToken(h, task),
                      task.priority === 'normal' ? null : PriorityToken(h, task.priority),
                    ],
                  })
                }),
              })
            : DataTable(h, {
                label: 'Ménages du ' + dayLabel(day),
                rows: dayTasks,
                rowKey: task => task.id,
                columns: [
                  {
                    key: 'select',
                    header: 'Sélection',
                    hidden: !dayMovable.length,
                    cell: task => selectBox(task),
                  },
                  {
                    key: 'lot',
                    header: 'Lot',
                    cell: task => {
                      return h.div
                        .class(stack({ gap: '1' }))
                        .children(
                          Link(h, '#cleaning/' + task.id, [rank(task, dayTasks) + taskTarget(task)]),
                          h.span
                            .class(hstack({ gap: '1', flexWrap: 'wrap' }))
                            .children(
                              Span(h, { tone: 'muted', size: 'xs' }).children(task.template_name || 'Sans fiche'),
                              CleaningTypeToken(h, task.type),
                              ArrivalToken(h, task),
                            ),
                        )
                    },
                  },
                  { key: 'agent', header: 'Agent', cell: task => task.agent_name },
                  { key: 'handled', header: 'Points traités', cell: task => TaskProgress(h, task) },
                  { key: 'priority', header: 'Priorité', cell: task => PriorityToken(h, task.priority) },
                  { key: 'status', header: 'Statut', cell: task => TaskState(h, task) },
                ],
              }),
        )
    }
    const bulkActions = [
      { value: 'agent', label: 'Réaffecter' },
      { value: 'day', label: 'Changer le jour' },
      { value: 'priority', label: 'Priorité' },
      { value: 'items', label: 'Ajouter des points' },
      { value: 'cancel', label: 'Annuler les tâches', danger: true, group: 'Annulation' },
    ]
    const footer =
      chosen.length && options
        ? h.div
            .class(hstack({ gap: '2', justifyContent: 'space-between', flexWrap: 'wrap' }))
            .attrs({ 'role': 'region', 'aria-label': 'Actions groupées' })
            .children(
              Text(h, { bold: true }).children(plural(chosen.length, 'tâche sélectionnée', 'tâches sélectionnées')),
              model.narrow
                ? h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                    ActionButton(h, {
                      label: 'Désélectionner',
                      variant: 'ghost',
                      onPress: PlanningMessage.ClearedSelection(),
                    }),
                    ActionMenu(h, {
                      key: 'bulk',
                      props: {
                        label: 'Modifier la sélection',
                        text: 'Modifier',
                        variant: 'primary',
                        actions: bulkActions,
                      },
                      onEmit: { Picked: ({ value }) => PlanningMessage.Picked({ action: value }) },
                    }),
                  )
                : Toolbar(h, {
                    key: 'bulk',
                    props: { items: [{ value: 'clear' }, ...bulkActions.map(action => ({ value: action.value }))] },
                    view: toolbar => {
                      return toolbar
                        .root(
                          h.div
                            .class(hstack({ gap: '2', flexWrap: 'wrap' }))
                            .attr('aria-label', 'Actions sur la sélection'),
                        )
                        .children(
                          ActionButton(h, {
                            label: 'Désélectionner',
                            variant: 'ghost',
                            element: toolbar.button({ element: h.button, value: 'clear' }),
                            onPress: PlanningMessage.ClearedSelection(),
                          }),
                          bulkActions.map(action => {
                            return ActionButton(h, {
                              label: action.value === 'cancel' ? 'Annuler' : action.label,
                              variant: action.value === 'cancel' ? 'danger' : 'secondary',
                              element: toolbar.button({ element: h.button.key(action.value), value: action.value }),
                              onPress: PlanningMessage.Picked({ action: action.value }),
                            })
                          }),
                        )
                    },
                  }),
            )
        : null
    const summary = tasks
      ? [
          plural(active.length, 'tâche', 'tâches'),
          plural(done, 'terminée', 'terminées'),
          issues ? plural(issues, 'anomalie', 'anomalies') : '',
          toReview ? toReview + ' à vérifier' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    const empty = () => {
      if (model.review !== 'all') return 'Aucun ménage « ' + reviewFilters[model.review] + ' » sur cette période.'
      return week ? 'Aucun ménage prévu cette semaine.' : 'Aucun ménage prévu ce jour.'
    }
    const retry = PlanningMessage.RequestedRetry()
    const planningBody = () => {
      if (tasks === null) return Loading(h, { error: resultError(h.queries.tasks), retry })
      if (!days.length) return Text(h).children(empty())
      return h.div.class(stack({ gap: '6' })).children(days.map(dayTable))
    }
    return Page(h, {
      title: 'Planning du ménage',
      actions: [
        ActionButton(h, {
          label: 'Planifier un ménage',
          variant: 'primary',
          disabled: !options,
          onPress: PlanningMessage.RequestedPlan({ planning: { lotIds: [], type: null } }),
        }),
      ],
      footer: footer ? [footer] : null,
      children: [
        h.div.class(stack({ gap: '3' })).children(
          PeriodNav(h, {
            label: 'Période du planning',
            previous: week ? 'Semaine précédente' : 'Jour précédent',
            current: week ? 'Cette semaine' : 'Aujourd’hui',
            next: week ? 'Semaine suivante' : 'Jour suivant',
            onPrevious: PlanningMessage.ChangedDate({ date: addDays(from, -step) }),
            onCurrent: PlanningMessage.ChangedDate({ date: today }),
            onNext: PlanningMessage.ChangedDate({ date: addDays(from, step) }),
          }),
          h.div
            .class(stack({ gap: '0' }))
            .children(
              Text(h, { bold: true }).children(week ? dateLabel(from) + ' – ' + dateLabel(to) : dayLabel(model.date)),
              summary ? Span(h, { tone: 'muted', size: 'xs' }).children(summary) : null,
            ),
          FieldRow(h, 'filters')
            .attrs({ 'role': 'group', 'aria-label': 'Filtres du planning' })
            .children(
              Segmented(h, {
                key: 'view',
                label: 'Vue',
                value: view,
                options: [
                  { value: 'day', label: 'Jour' },
                  { value: 'week', label: 'Semaine' },
                ],
                onUpdate: next => PlanningMessage.ChangedView({ view: next }),
              }),
              TextField(h, {
                key: 'date',
                label: 'Aller à la date',
                type: 'date',
                value: model.date,
                onUpdate: date => PlanningMessage.ChangedDate({ date }),
              }),
              SelectField(h, {
                key: 'agent',
                label: 'Agent',
                value: model.agent || 'all',
                options: [
                  { value: 'all', label: 'Tous les agents' },
                  ...(options?.agents ?? []).map(item => ({ value: item.id, label: item.name })),
                ],
                onUpdate: agent => PlanningMessage.ChangedAgent({ agent: agent === 'all' ? '' : agent }),
              }),
              SelectField(h, {
                key: 'priority',
                label: 'Priorité',
                value: model.priority,
                options: priorityFilterOptions,
                onUpdate: priority => PlanningMessage.ChangedPriority({ priority: priority || 'all' }),
              }),
              SelectField(h, {
                key: 'review',
                label: 'Vérification',
                value: model.review,
                options: [
                  { value: 'all', label: 'Toutes' },
                  ...CleaningReviewFilter.literals.map(value => ({ value, label: reviewFilters[value] })),
                ],
                onUpdate: review => PlanningMessage.ChangedReview({ review: review || 'all' }),
              }),
              filtered
                ? ActionButton(h, {
                    label: 'Effacer les filtres',
                    variant: 'ghost',
                    onPress: PlanningMessage.ClearedFilters(),
                  })
                : null,
            ),
          filtered
            ? Span(h, { tone: 'muted', size: 'xs' }).children(
                [
                  model.agent ? 'Agent : ' + (agentName ?? '…') : '',
                  model.priority === 'all' ? '' : 'Priorité : ' + priorityLabels[model.priority],
                  model.review === 'all' ? '' : 'Vérification : ' + reviewFilters[model.review],
                ]
                  .filter(Boolean)
                  .join(' · '),
              )
            : null,
        ),
        Feedback(h, { success: model.success, error: resultError(h.queries.options) }),
        readiness
          ? Collapsible(h, {
              key: 'readiness',
              open: model.readinessOpen ?? readinessCount(readiness) > 0,
              onToggle: open => PlanningMessage.ToggledReadiness({ open }),
              trigger: [
                Heading(h, 2).children('Préparation des lots'),
                readinessCount(readiness) ? Badge(h, readinessCount(readiness) + ' à planifier', 'warning') : null,
              ],
              children: [ReadinessPanel(h, { readiness, plan: options ? plan : undefined })],
            })
          : null,
        planningBody(),
        model.ordering
          ? OrderEditor(h, {
              key: 'order:' + model.ordering.date,
              props: { date: model.ordering.date, tasks: model.ordering.tasks },
              onEmit: editorEvents,
            })
          : null,
        model.bulk && options
          ? BulkEditor(h, {
              key: 'bulk:' + model.bulk,
              props: { mode: model.bulk, tasks: chosen, options, remembered: model.remembered, today },
              onEmit: editorEvents,
            })
          : null,
        model.planning && options
          ? PlanEditor(h, {
              key: 'plan',
              props: {
                options,
                day: model.planning.lotIds.length && week ? today : model.date,
                agentId: model.agent,
                remembered: model.remembered,
                lotIds: model.planning.lotIds,
                type: model.planning.type,
              },
              onEmit: editorEvents,
            })
          : null,
        ConfirmDialog(h, {
          key: 'cancel',
          open: model.cancelling,
          danger: true,
          title: 'Annuler ' + plural(chosen.length, 'ménage', 'ménages') + ' ?',
          message: 'Les tâches restent visibles comme annulées dans le planning et peuvent être rétablies une par une.',
          submitLabel: 'Annuler les tâches',
          cancelLabel: 'Garder',
          busy: h.isRunning(CleaningBulk),
          error: model.cancelError,
          onClose: PlanningMessage.ClosedEditor(),
          onSubmit: PlanningMessage.ConfirmedCancel(),
        }),
      ],
    })
  },
})

export const CleaningPlanning = CleaningPlanningNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(CleaningTasks.layer, CleaningOptions.layer, CleaningReadiness.layer, CleaningBulk.layer),
  ),
)
