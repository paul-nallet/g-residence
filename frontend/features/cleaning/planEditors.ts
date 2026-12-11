import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { dateLabel } from '../../lib/format.ts'
import { Banner } from '../../components/Feedback.ts'
import { errorMessage } from '../../effect/errors.ts'
import { WriteSetting } from '../../effect/browser.ts'
import { addDays } from '../../../src/domain/rules.ts'
import { ActionButton } from '../../components/Button.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { List, ListItem } from '../../components/List.ts'
import { priorityOptions } from '../technical/editors.ts'
import { Priority } from '../../../src/domain/priority.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { Checklist, Point, pointsOf } from './checklist.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { PriorityToken, plural, taskTarget } from './status.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { CheckboxField, CheckboxList, SelectField, TextAreaField, TextField } from '../../components/Fields.ts'
import { CleaningBulk, CleaningCreate, CleaningMovements, CleaningOrder, CleaningTasks } from '../../api/cleaning.ts'
import {
  agentOptions,
  cleaningTypeOptions,
  cleanlinessLabels,
  dayLabel,
  kindTitles,
  lotLabel,
  shortTarget,
} from './labels.ts'
import {
  CleaningOptions,
  CleaningTask,
  type CleaningTemplate,
  CleaningType,
  isoWeekday,
  templateFor,
} from '../../../src/domain/cleaning.ts'

type Options = typeof CleaningOptions.Type
export const AGENT_SETTING = 'cleaning-agent'

export const PlanEditorEvents = UiSchema.TaggedEnum({ Closed: {}, Saved: { message: Schema.String } })

const weekdays = [
  { value: 1, short: 'L', label: 'Lundi' },
  { value: 2, short: 'M', label: 'Mardi' },
  { value: 3, short: 'M', label: 'Mercredi' },
  { value: 4, short: 'J', label: 'Jeudi' },
  { value: 5, short: 'V', label: 'Vendredi' },
  { value: 6, short: 'S', label: 'Samedi' },
  { value: 7, short: 'D', label: 'Dimanche' },
]

export const defaultAgent = (agents: Options['agents'], ...preferred: ReadonlyArray<string>) => {
  const cleaners = agents.filter(agent => agent.role === 'cleaner')
  return preferred.find(id => id && cleaners.some(agent => agent.id === id)) ?? cleaners[0]?.id ?? ''
}

const noCleaner = (agents: Options['agents']) => !agents.some(agent => agent.role === 'cleaner')
const noCleanerText =
  'Aucun agent de ménage : invitez un compte de rôle Ménage depuis Équipe, ou choisissez un autre membre.'

export const plannedMessage = (created: number, skipped: ReadonlyArray<string>) => {
  return (
    plural(created, 'tâche planifiée', 'tâches planifiées') +
    (skipped.length ? ' ; déjà prévus, ignorés : ' + skipped.join(', ') : '') +
    '.'
  )
}

const toggled = (values: ReadonlyArray<string>, id: string, checked: boolean) => {
  const rest = values.filter(value => value !== id)
  return checked ? [...rest, id] : rest
}

const initialType = (options: Options, lotIds: ReadonlyArray<string>, type: CleaningType | null): CleaningType => {
  if (type) return type
  const departures =
    lotIds.length > 0 &&
    lotIds.every(id => {
      const lot = options.lots.find(item => item.id === id)
      return lot?.cleanliness === 'dirty' && !lot.occupied
    })
  return departures ? 'departure' : 'routine'
}

const occurrencesOf = (date: string, until: string, days: ReadonlyArray<number>) => {
  if (!date) return 0
  return Array.from({ length: 92 }, (_, index) => addDays(date, index)).filter(current => {
    return current <= until && days.includes(isoWeekday(current))
  }).length
}

const takenTargets = (tasks: ReadonlyArray<CleaningTask>) => {
  return new Set(tasks.filter(task => task.status !== 'cancelled').map(task => task.lot_id ?? task.place_id ?? ''))
}

const PlanField = Schema.Literals(['agent', 'date', 'until', 'template', 'note', 'lotSearch', 'placeSearch'])
export const PlanMessage = UiSchema.TaggedEnum({
  Updated: { field: PlanField, value: Schema.String },
  ChangedType: { type: Schema.String },
  ChangedPriority: { priority: Schema.String },
  ToggledLot: { id: Schema.String, checked: Schema.Boolean },
  ToggledPlace: { id: Schema.String, checked: Schema.Boolean },
  AddedLots: { ids: Schema.Array(Schema.String) },
  ClearedLots: {},
  ToggledRepeat: { repeat: Schema.Boolean },
  ToggledWeekday: { day: Schema.Number },
  ChangedPoints: { points: Schema.Array(Point) },
  RequestedClose: {},
  Submitted: {},
  Succeeded: { created: Schema.Number, skipped: Schema.Array(Schema.String) },
  Failed: { error: Schema.String },
})

const PlanState = Schema.Struct({
  lots: Schema.Array(Schema.String),
  places: Schema.Array(Schema.String),
  repeat: Schema.Boolean,
  template: Schema.String,
  type: CleaningType,
})

const planTargets = (options: Options, model: typeof PlanState.Type, planned: ReadonlyArray<CleaningTask>) => {
  const taken = model.repeat ? new Set<string>() : takenTargets(planned)
  const free = model.lots.filter(id => !taken.has(id))
  const freePlaces = model.places.filter(id => !taken.has(id))
  const blocked = [...model.lots, ...model.places].filter(id => taken.has(id))
  const resolved = (lotId: string | null): CleaningTemplate | undefined => {
    if (model.template === 'none') return undefined
    if (model.template) return options.templates.find(item => item.id === model.template)
    return templateFor(options.templates, model.type, lotId)
  }
  const lotOf = (id: string) => options.lots.find(lot => lot.id === id)
  const placeOf = (id: string) => options.places.find(place => place.id === id)
  const targets = [
    ...free.map(id => ({ label: 'Lot ' + (lotOf(id)?.number ?? '?'), template: resolved(id) })),
    ...freePlaces.map(id => ({ label: placeOf(id)?.name ?? '?', template: resolved(null) })),
  ]
  const groups = [...new Set(targets.map(target => target.template?.id ?? ''))].map(id => {
    return {
      id,
      template: options.templates.find(item => item.id === id),
      labels: targets.filter(target => (target.template?.id ?? '') === id).map(target => target.label),
    }
  })
  const names = blocked.map(id => {
    const lot = lotOf(id)
    return lot ? 'lot ' + lot.number : (placeOf(id)?.name ?? '?')
  })
  return { free, freePlaces, blocked: names, count: targets.length, groups }
}

export const PlanEditor = Html.component({
  name: 'CleaningPlanEditor',
  props: Schema.Struct({
    options: CleaningOptions,
    day: Schema.String,
    agentId: Schema.String,
    remembered: Schema.String,
    lotIds: Schema.Array(Schema.String),
    type: Schema.NullOr(CleaningType),
  }),
  model: Schema.Struct({
    ...PlanState.fields,
    agent: Schema.String,
    date: Schema.String,
    repeatDays: Schema.Array(Schema.Number),
    until: Schema.String,
    priority: Priority,
    note: Schema.String,
    points: Schema.Array(Point),
    lotSearch: Schema.String,
    placeSearch: Schema.String,
    error: Schema.String,
  }),
  message: PlanMessage,
  events: PlanEditorEvents,
  queries: {
    movements: {
      query: CleaningMovements,
      args: ({ model }) => (model.date ? { query: { day: model.date } } : undefined),
    },
    planned: {
      query: CleaningTasks,
      args: ({ model }) => (model.date ? { query: { from: model.date, to: model.date } } : undefined),
    },
  },
})
  .make({
    init: ({ props }) => {
      return {
        lots: [...props.lotIds],
        places: [],
        type: initialType(props.options, props.lotIds, props.type),
        agent: defaultAgent(props.options.agents, props.agentId, props.remembered),
        date: props.day,
        repeat: false,
        repeatDays: props.day ? [isoWeekday(props.day)] : [],
        until: props.day ? addDays(props.day, 27) : '',
        template: '',
        priority: 'normal' as const,
        note: '',
        points: [],
        lotSearch: '',
        placeSearch: '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedType: ($, { type }) => $.evolve({ type: CleaningType.literals.find(item => item === type) ?? 'routine' }),
      ChangedPriority: ($, { priority }) => {
        return $.evolve({ priority: Priority.literals.find(item => item === priority) ?? 'normal' })
      },
      ToggledLot: ($, { id, checked }) => $.evolve({ lots: toggled($.model.lots, id, checked) }),
      ToggledPlace: ($, { id, checked }) => $.evolve({ places: toggled($.model.places, id, checked) }),
      AddedLots: ($, { ids }) => {
        const active = new Set($.props.options.lots.map(lot => lot.id))
        return $.evolve({ lots: [...new Set([...$.model.lots, ...ids.filter(id => active.has(id))])] })
      },
      ClearedLots: $ => $.evolve({ lots: [] }),
      ToggledRepeat: ($, { repeat }) => $.evolve({ repeat }),
      ToggledWeekday: ($, { day }) => {
        const days = $.model.repeatDays
        return $.evolve({
          repeatDays: days.includes(day)
            ? days.filter(value => value !== day)
            : [...days, day].toSorted((a, b) => a - b),
        })
      },
      ChangedPoints: ($, { points }) => $.evolve({ points }),
      RequestedClose: $ => $.emit(PlanEditorEvents.Closed()),
      Submitted: $ => {
        const model = $.model
        const planned = AsyncResult.getOrElse($.queries.planned, () => [])
        const { free, freePlaces } = planTargets($.props.options, model, planned)
        return $.evolve({ error: '' }).run(
          CleaningCreate.make({
            payload: {
              type: model.type,
              lot_ids: free,
              place_ids: freePlaces,
              agent_id: model.agent,
              day: model.date,
              template_id: model.template,
              note: model.note,
              priority: model.priority,
              items: pointsOf(model.points),
              ...(model.repeat ? { repeat: { weekdays: model.repeatDays, until: model.until } } : {}),
            },
          }).pipe(
            Command.match({
              onSuccess: result => PlanMessage.Succeeded({ created: result.created, skipped: result.skipped }),
              onFailure: error => PlanMessage.Failed({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      Succeeded: ($, { created, skipped }) => {
        return $.run(WriteSetting.make({ key: AGENT_SETTING, value: $.model.agent }).pipe(Command.asNoop)).emit(
          PlanEditorEvents.Saved({ message: plannedMessage(created, skipped) }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { options } = h.props
      const planned = AsyncResult.getOrElse(h.queries.planned, () => [])
      const movements = AsyncResult.getOrElse(h.queries.movements, () => ({ departures: [], arrivals: [] }))
      const plan = planTargets(options, model, planned)
      const active = new Set(options.lots.map(lot => lot.id))
      const departures = movements.departures.filter(id => active.has(id))
      const arrivals = movements.arrivals.filter(id => active.has(id))
      const dirty = options.lots.filter(lot => lot.cleanliness === 'dirty' && !lot.occupied).map(lot => lot.id)
      const buildings = [...new Set(options.lots.map(lot => lot.building_name).filter(Boolean))]
      const occurrences = model.repeat ? occurrencesOf(model.date, model.until, model.repeatDays) : 1
      const count = plan.count * occurrences
      const quick = (key: string, label: string, ids: ReadonlyArray<string>, aria?: string) => {
        const button = ActionButton(h, {
          label,
          size: 'sm',
          disabled: !ids.length,
          onPress: PlanMessage.AddedLots({ ids }),
        }).key(key)
        return aria ? button.attr('aria-label', aria) : button
      }
      const row = hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })
      const incomplete = !count || !model.agent || !model.date
      return EditorDialog(h, {
        open: true,
        wide: true,
        title: 'Planifier un ménage',
        submitLabel: count > 1 ? 'Planifier ' + count + ' ménages' : 'Planifier',
        busy: h.isRunning(CleaningCreate),
        disabled: incomplete || (model.repeat && !model.until),
        error: model.error,
        onClose: PlanMessage.RequestedClose(),
        onSubmit: PlanMessage.Submitted(),
        children: [
          SelectField(h, {
            key: 'type',
            label: 'Type de ménage',
            value: model.type,
            options: cleaningTypeOptions,
            onUpdate: type => PlanMessage.ChangedType({ type }),
          }),
          h.section.class(stack({ gap: '3' })).children(
            Heading(h, 3).children('Lots'),
            h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
              quick('dirty', 'Lots sales (' + dirty.length + ')', dirty),
              quick('departures', 'Sorties du jour (' + departures.length + ')', departures),
              quick('arrivals', 'Entrées du jour (' + arrivals.length + ')', arrivals),
              buildings.length > 1
                ? buildings.map(building => {
                    return quick(
                      'building:' + building,
                      building,
                      options.lots.filter(lot => lot.building_name === building).map(lot => lot.id),
                      'Ajouter les lots du bâtiment ' + building,
                    )
                  })
                : null,
              model.lots.length
                ? ActionButton(h, {
                    label: 'Vider',
                    size: 'sm',
                    variant: 'ghost',
                    onPress: PlanMessage.ClearedLots(),
                  })
                : null,
            ),
            CheckboxList(h, {
              key: 'lots',
              label: 'Lots',
              description: model.lots.length
                ? plural(model.lots.length, 'lot choisi', 'lots choisis')
                : 'Aucun lot choisi',
              empty: 'Aucun lot actif.',
              options: options.lots.map(lot => {
                return {
                  value: lot.id,
                  label: lotLabel(lot) + ' · ' + (lot.occupied ? 'Occupé' : cleanlinessLabels[lot.cleanliness]),
                }
              }),
              value: model.lots,
              onToggle: (id, checked) => PlanMessage.ToggledLot({ id, checked }),
              search: {
                label: 'Rechercher un lot',
                value: model.lotSearch,
                onUpdate: value => PlanMessage.Updated({ field: 'lotSearch', value }),
              },
            }),
            options.places.length
              ? CheckboxList(h, {
                  key: 'places',
                  label: 'Parties communes',
                  optional: true,
                  description: 'Lieux gérés dans Technique : laverie, couloirs, cuisine partagée…',
                  options: options.places.map(place => {
                    return {
                      value: place.id,
                      label: place.name + (place.building_name ? ' · ' + place.building_name : ''),
                    }
                  }),
                  value: model.places,
                  onToggle: (id, checked) => PlanMessage.ToggledPlace({ id, checked }),
                  search: {
                    label: 'Rechercher un lieu',
                    value: model.placeSearch,
                    onUpdate: value => PlanMessage.Updated({ field: 'placeSearch', value }),
                  },
                })
              : null,
            plan.blocked.length
              ? Banner(
                  h,
                  'warning',
                  plural(plan.blocked.length, 'ménage déjà prévu', 'ménages déjà prévus') +
                    ' ce jour · ignorés : ' +
                    plan.blocked.join(', ') +
                    '.',
                )
              : null,
          ),
          h.section.class(stack({ gap: '3' })).children(
            Heading(h, 3).children('Qui et quand'),
            SelectField(h, {
              key: 'agent',
              label: 'Agent',
              value: model.agent,
              placeholder: 'Choisir un agent',
              options: agentOptions(options.agents),
              onUpdate: value => PlanMessage.Updated({ field: 'agent', value }),
            }),
            noCleaner(options.agents) ? Banner(h, 'warning', noCleanerText) : null,
            h.div.class(row).children(
              TextField(h, {
                key: 'date',
                label: model.repeat ? 'À partir du' : 'Jour',
                type: 'date',
                required: true,
                value: model.date,
                onUpdate: value => PlanMessage.Updated({ field: 'date', value }),
              }),
              SelectField(h, {
                key: 'priority',
                label: 'Priorité',
                value: model.priority,
                options: priorityOptions,
                onUpdate: priority => PlanMessage.ChangedPriority({ priority }),
              }),
            ),
            CheckboxField(h, {
              key: 'repeat',
              label: 'Répéter chaque semaine (un ménage par jour choisi, trois mois au plus)',
              checked: model.repeat,
              onToggle: repeat => PlanMessage.ToggledRepeat({ repeat }),
            }),
            model.repeat
              ? h.div.class(row).children(
                  h.div
                    .class(hstack({ gap: '1', flexWrap: 'wrap' }))
                    .attrs({ 'role': 'group', 'aria-label': 'Jours de répétition' })
                    .children(
                      weekdays.map(weekday => {
                        return ActionButton(h, {
                          label: weekday.short,
                          size: 'sm',
                          pressed: model.repeatDays.includes(weekday.value),
                          onPress: PlanMessage.ToggledWeekday({ day: weekday.value }),
                        })
                          .key(String(weekday.value))
                          .attrs({ 'aria-label': weekday.label, 'title': weekday.label })
                      }),
                    ),
                  TextField(h, {
                    key: 'until',
                    label: 'Jusqu’au',
                    type: 'date',
                    required: true,
                    value: model.until,
                    onUpdate: value => PlanMessage.Updated({ field: 'until', value }),
                  }),
                  Span(h, { tone: 'muted' }).children(plural(occurrences, 'jour', 'jours')),
                )
              : null,
          ),
          h.section.class(stack({ gap: '3' })).children(
            Heading(h, 3).children('Checklist'),
            SelectField(h, {
              key: 'template',
              label: 'Fiche de ménage',
              value: model.template || 'auto',
              options: [
                { value: 'auto', label: 'Fiche habituelle (type de ménage, puis lot)' },
                ...options.templates.map(item => ({ value: item.id, label: item.name })),
                { value: 'none', label: 'Aucune fiche : uniquement les points saisis ici' },
              ],
              onUpdate: value => PlanMessage.Updated({ field: 'template', value: value === 'auto' ? '' : value }),
            }),
            model.template === 'none'
              ? null
              : plan.groups.map(group => {
                  return h.div
                    .key('group:' + group.id)
                    .class(stack({ gap: '1' }))
                    .children(
                      Text(h, { bold: true }).children(group.template ? group.template.name : 'Sans fiche'),
                      Span(h, { tone: 'muted', size: 'xs' }).children(group.labels.join(', ')),
                      List(h, {
                        dividers: true,
                        children: group.template?.items.length
                          ? group.template.items.map((item, index) => {
                              return ListItem(h, {
                                key: String(index),
                                label: item.label,
                                description: kindTitles[item.kind],
                              })
                            })
                          : [
                              ListItem(h, {
                                key: 'empty',
                                label: group.template
                                  ? 'Cette fiche est vide.'
                                  : 'Aucune fiche par défaut : seuls les points ajoutés ci-dessous seront à cocher.',
                              }),
                            ],
                      }),
                    )
                }),
            Checklist(h, {
              key: 'extra',
              props: {
                points: [],
                description:
                  model.template === 'none'
                    ? 'Ce que l’agent coche à chaque ménage.'
                    : 'Points en plus de la fiche, pour ce ménage uniquement : la fiche n’est pas modifiée.',
              },
              onEmit: { Changed: ({ points }) => PlanMessage.ChangedPoints({ points }) },
            }),
          ),
          TextAreaField(h, {
            key: 'note',
            label: 'Consigne (information, sans case à cocher)',
            description: 'Affichée en tête de la tâche.',
            optional: true,
            maxLength: 1000,
            placeholder: 'Clés à l’accueil, départ à 10 h…',
            value: model.note,
            onUpdate: value => PlanMessage.Updated({ field: 'note', value }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(CleaningMovements.layer, CleaningTasks.layer, CleaningCreate.layer)))

export const BulkMode = Schema.Literals(['agent', 'day', 'priority', 'items'])
export type BulkMode = typeof BulkMode.Type
export const bulkTitles: Record<BulkMode, string> = {
  agent: 'Réaffecter',
  day: 'Changer le jour',
  priority: 'Changer la priorité',
  items: 'Ajouter des points',
}

export const bulkMessage = (updated: number, skipped: number) => {
  return (
    plural(updated, 'tâche modifiée', 'tâches modifiées') +
    (skipped
      ? ' ; ' + plural(skipped, 'tâche terminée ou annulée ignorée', 'tâches terminées ou annulées ignorées')
      : '') +
    '.'
  )
}

const BulkMessage = UiSchema.TaggedEnum({
  Updated: { field: Schema.Literals(['agent', 'day', 'priority']), value: Schema.String },
  ChangedPoints: { points: Schema.Array(Point) },
  RequestedClose: {},
  Submitted: {},
  Succeeded: { updated: Schema.Number, skipped: Schema.Number },
  Failed: { error: Schema.String },
})

export const BulkEditor = Html.component({
  name: 'CleaningBulkEditor',
  props: Schema.Struct({
    mode: BulkMode,
    tasks: Schema.Array(CleaningTask),
    options: CleaningOptions,
    remembered: Schema.String,
    today: Schema.String,
  }),
  model: Schema.Struct({
    agent: Schema.String,
    day: Schema.String,
    priority: Priority,
    points: Schema.Array(Point),
    error: Schema.String,
  }),
  message: BulkMessage,
  events: PlanEditorEvents,
})
  .make({
    init: ({ props }) => {
      return {
        agent: defaultAgent(props.options.agents, props.remembered),
        day: props.tasks[0]?.day ?? props.today,
        priority: 'normal' as const,
        points: [],
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => {
        if (field === 'priority') {
          return $.evolve({ priority: Priority.literals.find(item => item === value) ?? 'normal' })
        }
        return $.evolve({ [field]: value })
      },
      ChangedPoints: ($, { points }) => $.evolve({ points }),
      RequestedClose: $ => $.emit(PlanEditorEvents.Closed()),
      Submitted: $ => {
        const { agent, day, priority, points } = $.model
        const change = {
          agent: { agent_id: agent },
          day: { day },
          priority: { priority },
          items: { items: pointsOf(points).map(({ kind, label }) => ({ kind, label })) },
        }[$.props.mode]
        return $.evolve({ error: '' }).run(
          CleaningBulk.make({ payload: { task_ids: $.props.tasks.map(task => task.id), ...change } }).pipe(
            Command.match({
              onSuccess: result => BulkMessage.Succeeded({ updated: result.updated, skipped: result.skipped }),
              onFailure: error => BulkMessage.Failed({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      Succeeded: ($, { updated, skipped }) => {
        const saved = $.emit(PlanEditorEvents.Saved({ message: bulkMessage(updated, skipped) }))
        if ($.props.mode !== 'agent') return saved
        return saved.run(WriteSetting.make({ key: AGENT_SETTING, value: $.model.agent }).pipe(Command.asNoop))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { mode, tasks, options } = h.props
      const missing = {
        agent: !model.agent,
        day: !model.day,
        priority: false,
        items: !pointsOf(model.points).length,
      }[mode]
      const summary =
        tasks
          .slice(0, 12)
          .map(task => shortTarget(task) + ' (' + dateLabel(task.day) + ')')
          .join(', ') + (tasks.length > 12 ? '…' : '')
      return EditorDialog(h, {
        open: true,
        wide: mode === 'items',
        title: bulkTitles[mode] + ' · ' + plural(tasks.length, 'tâche', 'tâches'),
        submitLabel: bulkTitles[mode],
        busy: h.isRunning(CleaningBulk),
        disabled: missing,
        error: model.error,
        onClose: BulkMessage.RequestedClose(),
        onSubmit: BulkMessage.Submitted(),
        children: [
          Text(h, { tone: 'muted' }).children(summary),
          mode === 'agent'
            ? SelectField(h, {
                key: 'agent',
                label: 'Agent',
                value: model.agent,
                placeholder: 'Choisir un agent',
                options: agentOptions(options.agents),
                onUpdate: value => BulkMessage.Updated({ field: 'agent', value }),
              })
            : null,
          mode === 'agent' && noCleaner(options.agents) ? Banner(h, 'warning', noCleanerText) : null,
          mode === 'day'
            ? TextField(h, {
                key: 'day',
                label: 'Nouveau jour',
                type: 'date',
                required: true,
                value: model.day,
                onUpdate: value => BulkMessage.Updated({ field: 'day', value }),
              })
            : null,
          mode === 'day'
            ? Text(h, { tone: 'muted' }).children(
                'L’agent, la consigne et la checklist sont conservés ; l’ordre de passage est remis à zéro.',
              )
            : null,
          mode === 'priority'
            ? SelectField(h, {
                key: 'priority',
                label: 'Priorité',
                value: model.priority,
                options: priorityOptions,
                onUpdate: value => BulkMessage.Updated({ field: 'priority', value }),
              })
            : null,
          mode === 'items'
            ? Checklist(h, {
                key: 'items',
                props: {
                  points: [{ kind: 'task', label: '' }],
                  description:
                    'Ajoutés à la fin de la checklist de chaque tâche choisie ; les fiches ne sont pas modifiées.',
                },
                onEmit: { Changed: ({ points }) => BulkMessage.ChangedPoints({ points }) },
              })
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningBulk.layer))

const OrderMessage = UiSchema.TaggedEnum({
  Moved: { index: Schema.Number, offset: Schema.Number },
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
})

export const OrderEditor = Html.component({
  name: 'CleaningOrderEditor',
  props: Schema.Struct({ date: Schema.String, tasks: Schema.Array(CleaningTask) }),
  model: Schema.Struct({ list: Schema.Array(CleaningTask), error: Schema.String }),
  message: OrderMessage,
  events: PlanEditorEvents,
})
  .make({
    init: ({ props }) => ({ list: [...props.tasks], error: '' }),
    update: {
      Moved: ($, { index, offset }) => {
        const next = [...$.model.list]
        const [task] = next.splice(index, 1)
        if (!task) return $
        next.splice(index + offset, 0, task)
        return $.evolve({ list: next })
      },
      RequestedClose: $ => $.emit(PlanEditorEvents.Closed()),
      Submitted: $ => {
        return $.evolve({ error: '' }).run(
          CleaningOrder.make({
            payload: { day: $.props.date, task_ids: $.model.list.map(task => task.id) },
          }).pipe(
            Command.match({
              onSuccess: () => OrderMessage.Succeeded(),
              onFailure: error => OrderMessage.Failed({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      Succeeded: $ => {
        return $.emit(
          PlanEditorEvents.Saved({ message: 'Ordre de passage enregistré pour le ' + dayLabel($.props.date) + '.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const last = model.list.length - 1
      return EditorDialog(h, {
        open: true,
        title: 'Ordre de passage du ' + dayLabel(h.props.date),
        submitLabel: 'Enregistrer',
        busy: h.isRunning(CleaningOrder),
        error: model.error,
        onClose: OrderMessage.RequestedClose(),
        onSubmit: OrderMessage.Submitted(),
        children: [
          Text(h, { tone: 'muted' }).children(
            'Les ménages prévus s’affichent dans cet ordre pour les agents. Un ménage déplacé à un autre jour perd sa place.',
          ),
          List(h, {
            dividers: true,
            label: 'Ordre de passage',
            children: model.list.map((task, index) => {
              return ListItem(h, {
                key: task.id,
                label: index + 1 + '. ' + taskTarget(task),
                description: task.agent_name + ' · ' + (task.template_name || 'Sans fiche'),
                end: [
                  PriorityToken(h, task.priority),
                  ActionMenu(h, {
                    key: 'move:' + task.id,
                    props: {
                      label: 'Déplacer ' + taskTarget(task),
                      actions: [
                        ...(index > 0 ? [{ value: 'up', label: 'Avancer' }] : []),
                        ...(index < last ? [{ value: 'down', label: 'Reculer' }] : []),
                      ],
                    },
                    onEmit: {
                      Picked: ({ value }) => OrderMessage.Moved({ index, offset: value === 'up' ? -1 : 1 }),
                    },
                  }),
                ],
              })
            }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningOrder.layer))
