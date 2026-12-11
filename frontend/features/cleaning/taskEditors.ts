import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { plural } from './status.ts'
import { dateLabel } from '../../lib/format.ts'
import { Span, Text } from '../../components/Text.ts'
import { Banner } from '../../components/Feedback.ts'
import { NewCleaningOp } from '../../lib/cleaningOps.ts'
import { StockList, StockMove } from '../../api/stock.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { priorityOptions } from '../technical/editors.ts'
import { Priority } from '../../../src/domain/priority.ts'
import { Checklist, type Point, pointsOf } from './checklist.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { CheckboxList, SelectField, TextAreaField, TextField } from '../../components/Fields.ts'
import { agentOptions, cleaningTypeOptions, kinds, kindTitles, pointsSummary, shortTarget } from './labels.ts'
import {
  CleaningItem,
  CleaningItemKind,
  CleaningOptions,
  CleaningTask,
  CleaningType,
} from '../../../src/domain/cleaning.ts'
import {
  CleaningChecklist,
  CleaningComment,
  CleaningCreateTemplate,
  CleaningItem as SetItem,
  CleaningReview,
  CleaningStatus,
  CleaningUpdate,
} from '../../api/cleaning.ts'

export const TaskEditorEvents = UiSchema.TaggedEnum({
  Closed: {},
  Saved: { message: Schema.String },
  Queued: { op: NewCleaningOp, message: Schema.String },
  Created: { id: Schema.String },
})

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const outcome = <A, B>(succeeded: A, failed: (options: { readonly error: string }) => B) => {
  return Command.match({
    onSuccess: () => succeeded,
    onFailure: (error: unknown) => failed({ error: errorMessage(error) }),
  })
}

const TaskField = Schema.Literals(['agent', 'type', 'day', 'note', 'priority'])
const TaskMessage = UiSchema.TaggedEnum({ ...Common, Updated: { field: TaskField, value: Schema.String } })

export const TaskEditor = Html.component({
  name: 'CleaningTaskEditor',
  props: Schema.Struct({ task: CleaningTask, options: CleaningOptions }),
  model: Schema.Struct({
    agent: Schema.String,
    type: CleaningType,
    day: Schema.String,
    note: Schema.String,
    priority: Priority,
    error: Schema.String,
  }),
  message: TaskMessage,
  events: TaskEditorEvents,
})
  .make({
    init: ({ props: { task } }) => {
      return {
        agent: task.agent_id,
        type: task.type,
        day: task.day,
        note: task.note,
        priority: task.priority,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => {
        if (field === 'type')
          return $.evolve({ type: CleaningType.literals.find(item => item === value) ?? $.model.type })
        if (field === 'priority') {
          return $.evolve({ priority: Priority.literals.find(item => item === value) ?? $.model.priority })
        }
        return $.evolve({ [field]: value })
      },
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        const { agent, day, note, priority, type } = $.model
        return $.evolve({ error: '' }).run(
          CleaningUpdate.make({
            params: { id: $.props.task.id },
            payload: { agent_id: agent, day, note, priority, type },
          }).pipe(outcome(TaskMessage.Succeeded(), TaskMessage.Failed)),
        )
      },
      Succeeded: $ => $.emit(TaskEditorEvents.Saved({ message: 'Tâche modifiée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const agents = h.props.options.agents
      return EditorDialog(h, {
        open: true,
        title: 'Modifier la tâche',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(CleaningUpdate),
        disabled: !model.agent || !model.day,
        error: model.error,
        onClose: TaskMessage.RequestedClose(),
        onSubmit: TaskMessage.Submitted(),
        children: [
          SelectField(h, {
            key: 'type',
            label: 'Type de ménage',
            value: model.type,
            options: cleaningTypeOptions,
            onUpdate: value => TaskMessage.Updated({ field: 'type', value }),
          }),
          SelectField(h, {
            key: 'agent',
            label: 'Agent',
            value: model.agent,
            placeholder: 'Choisir un agent',
            options: agentOptions(agents),
            onUpdate: value => TaskMessage.Updated({ field: 'agent', value }),
          }),
          agents.some(agent => agent.role === 'cleaner')
            ? null
            : Banner(
                h,
                'warning',
                'Aucun agent de ménage : invitez un compte de rôle Ménage depuis Équipe, ou choisissez un autre membre.',
              ),
          TextField(h, {
            key: 'day',
            label: 'Jour',
            type: 'date',
            required: true,
            value: model.day,
            onUpdate: value => TaskMessage.Updated({ field: 'day', value }),
          }),
          SelectField(h, {
            key: 'priority',
            label: 'Priorité',
            value: model.priority,
            options: priorityOptions,
            onUpdate: value => TaskMessage.Updated({ field: 'priority', value }),
          }),
          TextAreaField(h, {
            key: 'note',
            label: 'Consigne pour l’agent',
            optional: true,
            maxLength: 1000,
            value: model.note,
            onUpdate: value => TaskMessage.Updated({ field: 'note', value }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningUpdate.layer))

const ChecklistMessage = UiSchema.TaggedEnum({ ...Common, Changed: { points: Schema.Array(Schema.Unknown) } })

export const TaskChecklistEditor = Html.component({
  name: 'CleaningTaskChecklistEditor',
  props: Schema.Struct({ taskId: Schema.String, items: Schema.Array(CleaningItem) }),
  model: Schema.Struct({
    points: Schema.Array(
      Schema.Struct({ id: Schema.optionalKey(Schema.String), kind: CleaningItemKind, label: Schema.String }),
    ),
    error: Schema.String,
  }),
  message: ChecklistMessage,
  events: TaskEditorEvents,
})
  .make({
    init: ({ props: { items } }) => ({ points: items.map(({ id, kind, label }) => ({ id, kind, label })), error: '' }),
    update: {
      Changed: ($, { points }) => $.evolve({ points: points as ReadonlyArray<Point> }),
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        return $.evolve({ error: '' }).run(
          CleaningChecklist.make({
            params: { id: $.props.taskId },
            payload: { items: pointsOf($.model.points) },
          }).pipe(outcome(ChecklistMessage.Succeeded(), ChecklistMessage.Failed)),
        )
      },
      Succeeded: $ => $.emit(TaskEditorEvents.Saved({ message: 'Checklist enregistrée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        wide: true,
        title: 'Modifier la checklist',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(CleaningChecklist),
        error: model.error,
        onClose: ChecklistMessage.RequestedClose(),
        onSubmit: ChecklistMessage.Submitted(),
        children: [
          Checklist(h, {
            key: 'checklist',
            props: {
              points: h.props.items.map(({ id, kind, label }) => ({ id, kind, label })),
              description:
                'Pour cette tâche uniquement. Les points déjà cochés gardent leur état, sauf s’ils changent de section.',
            },
            onEmit: { Changed: ({ points }) => ChecklistMessage.Changed({ points }) },
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningChecklist.layer))

const TemplateMessage = UiSchema.TaggedEnum({
  ...Common,
  Succeeded: { id: Schema.String },
  Updated: { name: Schema.String },
})

export const SaveAsTemplate = Html.component({
  name: 'CleaningSaveAsTemplate',
  props: Schema.Struct({ items: Schema.Array(CleaningItem) }),
  model: Schema.Struct({ name: Schema.String, error: Schema.String }),
  message: TemplateMessage,
  events: TaskEditorEvents,
})
  .make({
    init: () => ({ name: '', error: '' }),
    update: {
      Updated: ($, { name }) => $.evolve({ name }),
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        const items = kinds.flatMap(kind => {
          return $.props.items.filter(item => item.kind === kind).map(({ label }) => ({ kind, label }))
        })
        return $.evolve({ error: '' }).run(
          CleaningCreateTemplate.make({ payload: { name: $.model.name, is_default: false, items, lot_ids: [] } }).pipe(
            Command.match({
              onSuccess: saved => TemplateMessage.Succeeded({ id: saved.id }),
              onFailure: error => TemplateMessage.Failed({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      Succeeded: ($, { id }) => $.emit(TaskEditorEvents.Created({ id })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: 'Enregistrer comme fiche',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(CleaningCreateTemplate),
        disabled: !model.name.trim(),
        error: model.error,
        onClose: TemplateMessage.RequestedClose(),
        onSubmit: TemplateMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom de la fiche',
            required: true,
            autoFocus: true,
            maxLength: 80,
            value: model.name,
            onUpdate: name => TemplateMessage.Updated({ name }),
          }),
          Text(h, { tone: 'muted' }).children(
            pointsSummary(h.props.items) + ', repris de cette tâche. Aucun lot n’y est rattaché.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningCreateTemplate.layer))

const NoteMode = Schema.Literals(['issue', 'finish', 'comment'])
type NoteMode = typeof NoteMode.Type
const NoteMessage = UiSchema.TaggedEnum({ ...Common, Updated: { text: Schema.String } })

const noteTitle = (mode: NoteMode, task: CleaningTask, item: CleaningItem | null) => {
  if (mode === 'issue') return (item?.kind === 'task' ? 'Non fait' : 'Anomalie') + ' · ' + (item?.label ?? '')
  return (mode === 'finish' ? 'Terminer le ménage · ' : 'Commenter le ménage · ') + shortTarget(task)
}

const noteSubmit = (mode: NoteMode, item: CleaningItem | null) => {
  if (mode === 'issue') return item?.kind === 'task' ? 'Marquer non fait' : 'Signaler'
  return mode === 'finish' ? 'Marquer comme terminé' : 'Ajouter'
}

const noteMessages: Record<NoteMode, string> = { issue: '', finish: 'Ménage terminé.', comment: 'Commentaire ajouté.' }

const noteOp = (mode: NoteMode, taskId: string, item: CleaningItem | null, text: string): NewCleaningOp => {
  if (mode === 'issue') return { kind: 'item', taskId, itemId: item?.id ?? '', state: 'issue', note: text }
  if (mode === 'finish') return { kind: 'finish', taskId, report: text }
  return { kind: 'comment', taskId, body: text.trim() }
}

const noteCommand = (mode: NoteMode, taskId: string, item: CleaningItem | null, text: string) => {
  const result = outcome(NoteMessage.Succeeded(), NoteMessage.Failed)
  if (mode === 'issue') {
    return SetItem.make({ params: { id: item?.id ?? '' }, payload: { state: 'issue', note: text } }).pipe(result)
  }
  if (mode === 'finish') {
    return CleaningStatus.make({ params: { id: taskId }, payload: { status: 'done', report: text } }).pipe(result)
  }
  return CleaningComment.make({ params: { id: taskId }, payload: { body: text } }).pipe(result)
}

const finishSummary = (task: CleaningTask, handled: number, issues: number) => {
  if (!task.total) return 'Cette tâche n’a pas de checklist.'
  return (
    handled +
    '/' +
    task.total +
    ' points traités' +
    (issues ? ', dont ' + plural(issues, 'signalé', 'signalés') : '') +
    '.'
  )
}

const noteLabel = (mode: NoteMode, item: CleaningItem | null) => {
  if (mode !== 'issue') return 'Commentaire'
  return item?.kind === 'task' ? 'Pourquoi ?' : 'Qu’avez-vous constaté ?'
}

const notePlaceholder = (mode: NoteMode, item: CleaningItem | null) => {
  if (mode === 'comment') return 'Chambre faite, cuisine demain matin…'
  if (mode === 'finish') return undefined
  return item?.kind === 'task' ? 'Produit manquant, accès impossible…' : 'Ampoule grillée, trace au mur…'
}

export const NoteEditor = Html.component({
  name: 'CleaningNoteEditor',
  props: Schema.Struct({
    mode: NoteMode,
    task: CleaningTask,
    item: Schema.NullOr(CleaningItem),
    handled: Schema.Number,
    issues: Schema.Number,
    offline: Schema.Boolean,
  }),
  model: Schema.Struct({ text: Schema.String, error: Schema.String }),
  message: NoteMessage,
  events: TaskEditorEvents,
})
  .make({
    init: ({ props: { mode, item } }) => {
      return { text: mode === 'issue' && item?.state === 'issue' ? item.note : '', error: '' }
    },
    update: {
      Updated: ($, { text }) => $.evolve({ text }),
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        const { mode, task, item, offline } = $.props
        if (offline) {
          return $.emit(
            TaskEditorEvents.Queued({ op: noteOp(mode, task.id, item, $.model.text), message: noteMessages[mode] }),
          )
        }
        return $.evolve({ error: '' }).run(noteCommand(mode, task.id, item, $.model.text))
      },
      Succeeded: $ => $.emit(TaskEditorEvents.Saved({ message: noteMessages[$.props.mode] })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { mode, task, item } = h.props
      return EditorDialog(h, {
        open: true,
        title: noteTitle(mode, task, item),
        submitLabel: noteSubmit(mode, item),
        busy: h.isRunning(SetItem) || h.isRunning(CleaningStatus) || h.isRunning(CleaningComment),
        disabled: mode === 'comment' && !model.text.trim(),
        error: model.error,
        onClose: NoteMessage.RequestedClose(),
        onSubmit: NoteMessage.Submitted(),
        children: [
          mode === 'finish' ? Text(h).children(finishSummary(task, h.props.handled, h.props.issues)) : null,
          mode === 'comment'
            ? Text(h, { tone: 'muted' }).children('Visible par l’équipe. La checklist et le statut ne changent pas.')
            : null,
          TextAreaField(h, {
            key: 'text',
            label: noteLabel(mode, item),
            optional: mode !== 'comment',
            required: mode === 'comment',
            autoFocus: true,
            maxLength: mode === 'issue' ? 500 : 1000,
            placeholder: notePlaceholder(mode, item),
            value: model.text,
            onUpdate: text => NoteMessage.Updated({ text }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(SetItem.layer, CleaningStatus.layer, CleaningComment.layer)))

const ReviewField = Schema.Literals(['comment', 'day'])
const ReviewMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: ReviewField, value: Schema.String },
  ToggledItem: { id: Schema.String, checked: Schema.Boolean },
})

export const ReviewEditor = Html.component({
  name: 'CleaningReviewEditor',
  props: Schema.Struct({
    task: CleaningTask,
    items: Schema.Array(CleaningItem),
    decision: Schema.Literals(['approved', 'revision']),
    today: Schema.String,
  }),
  model: Schema.Struct({
    comment: Schema.String,
    day: Schema.String,
    redo: Schema.Array(Schema.String),
    error: Schema.String,
  }),
  message: ReviewMessage,
  events: TaskEditorEvents,
})
  .make({
    init: ({ props: { task, today: current } }) => {
      return { comment: '', day: task.day > current ? task.day : current, redo: [], error: '' }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ToggledItem: ($, { id, checked }) => {
        const redo = $.model.redo.filter(item => item !== id)
        return $.evolve({ redo: checked ? [...redo, id] : redo })
      },
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        const { decision, task } = $.props
        const { comment, day, redo } = $.model
        return $.evolve({ error: '' }).run(
          CleaningReview.make({
            params: { id: task.id },
            payload: decision === 'revision' ? { decision, comment, day, item_ids: redo } : { decision, comment },
          }).pipe(outcome(ReviewMessage.Succeeded(), ReviewMessage.Failed)),
        )
      },
      Succeeded: $ => {
        const { decision, task } = $.props
        return $.emit(
          TaskEditorEvents.Saved({
            message: decision === 'approved' ? 'Ménage validé.' : 'Reprise demandée à ' + task.agent_name + '.',
          }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { task, items } = h.props
      const revision = h.props.decision === 'revision'
      return EditorDialog(h, {
        open: true,
        title: (revision ? 'Faire reprendre le ménage du lot ' : 'Valider le ménage du lot ') + task.lot_number,
        submitLabel: revision ? 'Demander la reprise' : 'Valider',
        busy: h.isRunning(CleaningReview),
        disabled: revision && (!model.comment.trim() || !model.day),
        error: model.error,
        onClose: ReviewMessage.RequestedClose(),
        onSubmit: ReviewMessage.Submitted(),
        children: [
          Text(h, { tone: 'muted' }).children(
            revision
              ? task.agent_name + ' retrouvera ce ménage dans sa journée, avec votre commentaire.'
              : 'Le ménage sera marqué comme validé. Rouvrez-le si vous devez revenir dessus.',
          ),
          TextAreaField(h, {
            key: 'comment',
            label: revision ? 'Ce qu’il faut reprendre' : 'Commentaire',
            required: revision,
            optional: !revision,
            autoFocus: true,
            maxLength: 1000,
            placeholder: revision ? 'Traces sur le miroir, poussière sous le lit…' : undefined,
            value: model.comment,
            onUpdate: value => ReviewMessage.Updated({ field: 'comment', value }),
          }),
          revision
            ? TextField(h, {
                key: 'day',
                label: 'Jour de la reprise',
                type: 'date',
                required: true,
                value: model.day,
                onUpdate: value => ReviewMessage.Updated({ field: 'day', value }),
              })
            : null,
          revision && items.length
            ? CheckboxList(h, {
                key: 'redo',
                label: 'Points à refaire',
                description: 'Ces points repassent à faire, avec votre commentaire. Les autres restent cochés.',
                optional: true,
                value: model.redo,
                options: items.map(item => ({ value: item.id, label: kindTitles[item.kind] + ' · ' + item.label })),
                onToggle: (id, checked) => ReviewMessage.ToggledItem({ id, checked }),
              })
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(CleaningReview.layer))

const SupplyField = Schema.Literals(['search', 'item', 'quantity', 'comment'])
const SupplyMessage = UiSchema.TaggedEnum({ ...Common, Updated: { field: SupplyField, value: Schema.String } })

const supplyDay = (task: CleaningTask, current: string) => (task.day > current ? current : task.day)

export const SupplyEditor = Html.component({
  name: 'CleaningSupplyEditor',
  props: Schema.Struct({ task: CleaningTask, comment: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    search: Schema.String,
    item: Schema.String,
    quantity: Schema.String,
    comment: Schema.String,
    error: Schema.String,
  }),
  message: SupplyMessage,
  events: TaskEditorEvents,
  queries: {
    stock: {
      query: StockList,
      debounce: '300 millis',
      args: ({ model }) => ({ query: model.search.trim() ? { q: model.search.trim() } : {} }),
    },
  },
})
  .make({
    init: ({ props: { task, comment } }) => {
      return {
        search: '',
        item: '',
        quantity: '1',
        comment: shortTarget(task) + ' · ménage du ' + dateLabel(task.day) + (comment ? ' · ' + comment : ''),
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      RequestedClose: $ => $.emit(TaskEditorEvents.Closed()),
      Submitted: $ => {
        const { task, today: current } = $.props
        return $.evolve({ error: '' }).run(
          StockMove.make({
            params: { id: $.model.item },
            payload: {
              kind: 'out',
              quantity: Number($.model.quantity),
              occurred_on: supplyDay(task, current),
              comment: $.model.comment,
              cleaning_task_id: task.id,
            },
          }).pipe(outcome(SupplyMessage.Succeeded(), SupplyMessage.Failed)),
        )
      },
      Succeeded: $ => $.emit(TaskEditorEvents.Saved({ message: 'Sortie de stock enregistrée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { task } = h.props
      const items = AsyncResult.getOrElse(h.queries.stock, () => null)?.items ?? []
      const chosen = items.find(item => item.id === model.item)
      const quantity = Number(model.quantity)
      const valid = Number.isInteger(quantity) && quantity >= 1
      const short = chosen !== undefined && quantity > chosen.quantity
      return EditorDialog(h, {
        open: true,
        title: 'Sortie de stock · ' + shortTarget(task),
        submitLabel: 'Enregistrer la sortie',
        busy: h.isRunning(StockMove),
        disabled: !model.item || !valid || short,
        error: model.error || resultError(h.queries.stock),
        onClose: SupplyMessage.RequestedClose(),
        onSubmit: SupplyMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'search',
            label: 'Rechercher un article',
            type: 'search',
            optional: true,
            autoFocus: true,
            placeholder: 'Papier toilette, éponge…',
            value: model.search,
            onUpdate: value => SupplyMessage.Updated({ field: 'search', value }),
          }),
          SelectField(h, {
            key: 'item',
            label: 'Article',
            required: true,
            value: model.item,
            placeholder: items.length ? 'Choisir un article' : 'Aucun article trouvé',
            options: items.map(item => {
              return {
                value: item.id,
                label: item.name + ' · en stock : ' + item.quantity + (item.unit ? ' ' + item.unit : ''),
              }
            }),
            onUpdate: value => SupplyMessage.Updated({ field: 'item', value }),
          }),
          TextField(h, {
            key: 'quantity',
            label: 'Quantité sortie' + (chosen?.unit ? ' (' + chosen.unit + ')' : ''),
            type: 'number',
            inputMode: 'numeric',
            min: '1',
            required: true,
            value: model.quantity,
            onUpdate: value => SupplyMessage.Updated({ field: 'quantity', value }),
          }),
          short ? Banner(h, 'error', 'Stock insuffisant : ' + chosen.quantity + ' disponible(s).') : null,
          TextField(h, {
            key: 'comment',
            label: 'Commentaire',
            optional: true,
            maxLength: 500,
            value: model.comment,
            onUpdate: value => SupplyMessage.Updated({ field: 'comment', value }),
          }),
          Span(h, { tone: 'muted' }).children(
            'Datée du ' + dateLabel(supplyDay(task, h.props.today)) + ' et rattachée à ce ménage.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(StockList.layer, StockMove.layer)))
