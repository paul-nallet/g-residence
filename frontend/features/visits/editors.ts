import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { refetch } from '../../effect/queries.ts'
import { navigate } from '../../effect/browser.ts'
import { Span, Text } from '../../components/Text.ts'
import { EditorEvents } from '../../effect/editor.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { ActionButton } from '../../components/Button.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { Banner, Loading } from '../../components/Feedback.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { SelectField, TextAreaField, TextField } from '../../components/Fields.ts'
import {
  pointStateLabels,
  VisitFrequency,
  VisitPoint,
  VisitPointState,
  VisitTemplateSummary,
} from '../../../src/domain/visits.ts'
import {
  VisitsAct,
  VisitsCreate,
  VisitsCreateDirect,
  VisitsPlan,
  VisitsPoint,
  VisitsTemplate,
  VisitsUpdateTemplate,
} from '../../api/visits.ts'
import {
  addPoint,
  frequencyOptions,
  MAX_POINTS,
  patchPoint,
  Point,
  PointField,
  PointsFields,
  pointsValid,
  removePoint,
  startingPoints,
  visitHref,
} from './points.ts'

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const failed = (error: unknown) => errorMessage(error)
const RetryBuildings = refetch('visits/RetryBuildings', BuildingsList)

const NewVisitField = Schema.Literals(['building', 'name', 'day'])
const NewVisitMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: NewVisitField, value: Schema.String },
  ChangedFrequency: { frequency: VisitFrequency },
  ChangedStep: { step: Schema.Number },
  UpdatedPoint: { index: Schema.Number, field: PointField, value: Schema.String },
  RemovedPoint: { index: Schema.Number },
  AddedPoint: {},
  Created: { id: Schema.String },
  Retried: {},
})

export const NewVisitEditor = Html.component({
  name: 'NewVisitEditor',
  props: Schema.Struct({ building: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    step: Schema.Number,
    building: Schema.String,
    name: Schema.String,
    frequency: VisitFrequency,
    day: Schema.String,
    points: Schema.Array(Point),
    error: Schema.String,
  }),
  message: NewVisitMessage,
  events: EditorEvents,
  queries: { buildings: { query: BuildingsList, args: () => ({}) } },
})
  .make({
    init: ({ props }) => {
      return {
        step: 0,
        building: props.building,
        name: 'Visite technique',
        frequency: 'monthly',
        day: props.today,
        points: startingPoints,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedFrequency: ($, { frequency }) => $.evolve({ frequency }),
      ChangedStep: ($, { step }) => $.evolve({ step, error: '' }),
      UpdatedPoint: ($, { index, field, value }) => {
        return $.evolve({ points: patchPoint($.model.points, index, { [field]: value }) })
      },
      RemovedPoint: ($, { index }) => $.evolve({ points: removePoint($.model.points, index) }),
      AddedPoint: $ => $.evolve({ points: addPoint($.model.points) }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        if ($.model.step === 0) return $.evolve({ step: 1 })
        const { name, building, frequency, day, points } = $.model
        return $.evolve({ error: '' }).run(
          VisitsCreateDirect.make({
            payload: { name, building_id: building, frequency, scheduled_on: day, points },
          }).pipe(
            Command.match({
              onSuccess: visit => NewVisitMessage.Created({ id: visit.id }),
              onFailure: error => NewVisitMessage.Failed({ error: failed(error) }),
            }),
          ),
        )
      },
      Created: ($, { id }) => $.emit(EditorEvents.Closed()).run(navigate(visitHref(id))),
      Succeeded: $ => $,
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $.run(RetryBuildings.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
      const basics = Boolean(model.building && model.day && model.name.trim())
      const first = model.step === 0
      return EditorDialog(h, {
        open: true,
        wide: !first,
        title: first ? 'Planifier une visite' : 'Points à contrôler',
        submitLabel: first ? 'Choisir les points' : 'Planifier la visite',
        busy: h.isRunning(VisitsCreateDirect),
        disabled: first ? !basics : !basics || !pointsValid(model.points),
        error: model.error,
        onClose: NewVisitMessage.RequestedClose(),
        onSubmit: NewVisitMessage.Submitted(),
        children: first
          ? [
              AsyncResult.match(h.queries.buildings, {
                onInitial: () => Loading(h, { error: '', retry: NewVisitMessage.Retried() }),
                onFailure: () => {
                  return Loading(h, { error: resultError(h.queries.buildings), retry: NewVisitMessage.Retried() })
                },
                onSuccess: () => {
                  if (!buildings.length)
                    return Text(h).children('Ajoutez d’abord un bâtiment depuis Lots et mouvements.')
                  return SelectField(h, {
                    key: 'building',
                    label: 'Bâtiment à visiter',
                    value: model.building,
                    required: true,
                    placeholder: 'Choisir un bâtiment',
                    options: buildings.map(building => ({ value: building.id, label: building.name })),
                    onUpdate: value => NewVisitMessage.Updated({ field: 'building', value }),
                  })
                },
              }),
              TextField(h, {
                key: 'name',
                label: 'Titre de la visite',
                value: model.name,
                required: true,
                onUpdate: value => NewVisitMessage.Updated({ field: 'name', value }),
              }),
              TextField(h, {
                key: 'day',
                label: 'Jour prévu',
                type: 'date',
                value: model.day,
                required: true,
                onUpdate: value => NewVisitMessage.Updated({ field: 'day', value }),
              }),
              SelectField(h, {
                key: 'frequency',
                label: 'Fréquence',
                value: model.frequency,
                description: 'Mensuelle par défaut. Une visite ponctuelle convient après un incident ou des travaux.',
                options: frequencyOptions,
                onUpdate: frequency => {
                  return NewVisitMessage.ChangedFrequency({ frequency: frequency || model.frequency })
                },
              }),
            ]
          : [
              h.div.children(
                ActionButton(h, {
                  label: 'Modifier le bâtiment ou la date',
                  variant: 'ghost',
                  onPress: NewVisitMessage.ChangedStep({ step: 0 }),
                }),
              ),
              Text(h).children(
                'Une liste de départ pour les observations visuelles. Adaptez-la au bâtiment ; ' +
                  'elle sera reprise aux visites suivantes.',
              ),
              ...PointsFields(h, {
                points: model.points,
                verb: 'à contrôler',
                onUpdate: (index, field, value) => NewVisitMessage.UpdatedPoint({ index, field, value }),
                onRemove: index => NewVisitMessage.RemovedPoint({ index }),
              }),
              h.div.children(
                ActionButton(h, {
                  label: 'Ajouter un point',
                  disabled: model.points.length >= MAX_POINTS,
                  onPress: NewVisitMessage.AddedPoint(),
                }),
              ),
            ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(BuildingsList.layer, VisitsCreateDirect.layer)))

const ScheduleMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedFrequency: { frequency: VisitFrequency },
  Retried: {},
})
const RetryTemplate = refetch('visits/RetryTemplate', VisitsTemplate)

export const ScheduleEditor = Html.component({
  name: 'VisitScheduleEditor',
  props: Schema.Struct({ template: VisitTemplateSummary, today: Schema.String }),
  model: Schema.Struct({ frequency: VisitFrequency, error: Schema.String }),
  message: ScheduleMessage,
  events: EditorEvents,
  queries: { template: { query: VisitsTemplate, args: ({ props }) => ({ params: { id: props.template.id } }) } },
})
  .make({
    init: ({ props }) => ({ frequency: props.template.frequency, error: '' }),
    update: {
      ChangedFrequency: ($, { frequency }) => $.evolve({ frequency }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const existing = AsyncResult.getOrElse($.queries.template, () => null)
        if (!existing) return $
        return $.evolve({ error: '' }).run(
          VisitsUpdateTemplate.make({
            params: { id: existing.id },
            payload: {
              name: existing.name,
              building_id: existing.building_id,
              frequency: $.model.frequency,
              first_due: existing.first_due ?? $.props.today,
              archived: false,
              points: existing.points,
            },
          }).pipe(
            Command.match({
              onSuccess: () => ScheduleMessage.Succeeded(),
              onFailure: error => ScheduleMessage.Failed({ error: failed(error) }),
            }),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Fréquence modifiée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $.run(RetryTemplate.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      const { template } = h.props
      return EditorDialog(h, {
        open: true,
        title: 'Fréquence des prochaines visites',
        description: template.name + ' · ' + template.building,
        submitLabel: 'Enregistrer',
        busy: h.isRunning(VisitsUpdateTemplate),
        disabled: !AsyncResult.isSuccess(h.queries.template),
        error: model.error,
        onClose: ScheduleMessage.RequestedClose(),
        onSubmit: ScheduleMessage.Submitted(),
        children: [
          AsyncResult.isFailure(h.queries.template)
            ? Loading(h, { error: resultError(h.queries.template), retry: ScheduleMessage.Retried() })
            : null,
          SelectField(h, {
            key: 'frequency',
            label: 'Fréquence',
            value: model.frequency,
            description: 'Les visites déjà planifiées gardent leur date. Ponctuelle arrête les échéances récurrentes.',
            options: frequencyOptions,
            onUpdate: frequency => {
              return ScheduleMessage.ChangedFrequency({ frequency: frequency || model.frequency })
            },
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(VisitsTemplate.layer, VisitsUpdateTemplate.layer)))

export const PlannedVisit = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  building: Schema.String,
  scheduled_on: Schema.String,
})

const PlanMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedDay: { day: Schema.String },
  Created: { id: Schema.String },
})

const failPlan = (error: unknown) => PlanMessage.Failed({ error: failed(error) })

export const PlanEditor = Html.component({
  name: 'VisitPlanEditor',
  props: Schema.Struct({
    template: Schema.NullOr(VisitTemplateSummary),
    visit: Schema.NullOr(PlannedVisit),
    today: Schema.String,
  }),
  model: Schema.Struct({ day: Schema.String, error: Schema.String }),
  message: PlanMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props }) => ({ day: props.visit?.scheduled_on ?? props.template?.next_due ?? props.today, error: '' }),
    update: {
      ChangedDay: ($, { day }) => $.evolve({ day }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { visit, template } = $.props
        if (visit)
          return $.evolve({ error: '' }).run(
            VisitsPlan.make({ params: { id: visit.id }, payload: { scheduled_on: $.model.day } }).pipe(
              Command.match({ onSuccess: () => PlanMessage.Succeeded(), onFailure: failPlan }),
            ),
          )
        if (!template) return $
        return $.evolve({ error: '' }).run(
          VisitsCreate.make({ payload: { template_id: template.id, scheduled_on: $.model.day } }).pipe(
            Command.match({ onSuccess: created => PlanMessage.Created({ id: created.id }), onFailure: failPlan }),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Visite reportée.' })),
      Created: ($, { id }) => $.emit(EditorEvents.Closed()).run(navigate(visitHref(id))),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { visit, template } = h.props
      return EditorDialog(h, {
        open: true,
        title: visit ? 'Reporter la visite' : 'Planifier la prochaine visite',
        description: (visit?.name ?? template?.name ?? '') + ' · ' + (visit?.building ?? template?.building ?? ''),
        submitLabel: visit ? 'Reporter' : 'Planifier',
        busy: h.isRunning(VisitsPlan) || h.isRunning(VisitsCreate),
        disabled: !model.day,
        error: model.error,
        onClose: PlanMessage.RequestedClose(),
        onSubmit: PlanMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'day',
            label: 'Jour prévu',
            type: 'date',
            value: model.day,
            required: true,
            autoFocus: true,
            onUpdate: day => PlanMessage.ChangedDay({ day }),
          }),
          template
            ? Span(h, { tone: 'muted', size: 'sm' }).children(
                'Les mêmes points seront repris, sans les constats de la dernière visite.',
              )
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(VisitsPlan.layer, VisitsCreate.layer)))

const PointMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedState: { state: VisitPointState },
  ChangedNote: { note: Schema.String },
})
const needsNote = (state: VisitPointState) => state === 'issue' || state === 'not_verified'
const stateOptions = Object.entries(pointStateLabels).map(([value, label]) => {
  return { value: value as VisitPointState, label }
})

export const PointEditor = Html.component({
  name: 'VisitPointEditor',
  props: Schema.Struct({ visitId: Schema.String, point: VisitPoint }),
  model: Schema.Struct({ state: VisitPointState, note: Schema.String, error: Schema.String }),
  message: PointMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { point } }) => ({ state: point.state, note: point.note, error: '' }),
    update: {
      ChangedState: ($, { state }) => $.evolve({ state }),
      ChangedNote: ($, { note }) => $.evolve({ note }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { state, note } = $.model
        return $.evolve({ error: '' }).run(
          VisitsPoint.make({
            params: { id: $.props.visitId, pointId: $.props.point.id },
            payload: { state, note },
          }).pipe(
            Command.match({
              onSuccess: () => PointMessage.Succeeded(),
              onFailure: error => PointMessage.Failed({ error: failed(error) }),
            }),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Constat enregistré.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { point } = h.props
      return EditorDialog(h, {
        open: true,
        title: point.zone + ' · ' + point.label,
        submitLabel: 'Enregistrer le constat',
        busy: h.isRunning(VisitsPoint),
        disabled: needsNote(model.state) && !model.note.trim(),
        error: model.error,
        onClose: PointMessage.RequestedClose(),
        onSubmit: PointMessage.Submitted(),
        children: [
          SelectField(h, {
            key: 'state',
            label: 'Constat',
            value: model.state,
            options: stateOptions,
            onUpdate: state => PointMessage.ChangedState({ state: state || model.state }),
          }),
          TextAreaField(h, {
            key: 'note',
            label: model.state === 'not_verified' ? 'Pourquoi ce point n’a pas été vérifié' : 'Observation',
            value: model.note,
            required: needsNote(model.state),
            optional: !needsNote(model.state),
            maxLength: 2000,
            onUpdate: note => PointMessage.ChangedNote({ note }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(VisitsPoint.layer))

export const VisitAct = Schema.Literals(['finish', 'cancel'])
export type VisitAct = typeof VisitAct.Type

const ActMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedDay: { day: Schema.String },
  ChangedReport: { report: Schema.String },
})

export const ActEditor = Html.component({
  name: 'VisitActEditor',
  props: Schema.Struct({ visitId: Schema.String, action: VisitAct, today: Schema.String }),
  model: Schema.Struct({ day: Schema.String, report: Schema.String, error: Schema.String }),
  message: ActMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props }) => ({ day: props.today, report: '', error: '' }),
    update: {
      ChangedDay: ($, { day }) => $.evolve({ day }),
      ChangedReport: ($, { report }) => $.evolve({ report }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { action, visitId } = $.props
        return $.evolve({ error: '' }).run(
          VisitsAct.make({
            params: { id: visitId },
            payload: { action, completed_on: action === 'finish' ? $.model.day : null, report: $.model.report },
          }).pipe(
            Command.match({
              onSuccess: () => ActMessage.Succeeded(),
              onFailure: error => ActMessage.Failed({ error: failed(error) }),
            }),
          ),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({ message: $.props.action === 'finish' ? 'Visite terminée.' : 'Visite annulée.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const finish = h.props.action === 'finish'
      return EditorDialog(h, {
        open: true,
        title: finish ? 'Terminer la visite' : 'Annuler la visite',
        submitLabel: finish ? 'Confirmer la réalisation' : 'Confirmer l’annulation',
        cancelLabel: 'Retour',
        danger: !finish,
        busy: h.isRunning(VisitsAct),
        disabled: finish && !model.day,
        error: model.error,
        onClose: ActMessage.RequestedClose(),
        onSubmit: ActMessage.Submitted(),
        children: [
          finish
            ? TextField(h, {
                key: 'day',
                label: 'Date réelle de visite',
                type: 'date',
                value: model.day,
                max: h.props.today,
                required: true,
                onUpdate: day => ActMessage.ChangedDay({ day }),
              })
            : null,
          Banner(
            h,
            'info',
            finish
              ? 'Les constats seront conservés en lecture seule. Les anomalies pourront créer des signalements.'
              : 'Cette visite sera conservée dans l’historique et ne repoussera pas la prochaine échéance.',
          ),
          TextAreaField(h, {
            key: 'report',
            label: 'Compte rendu',
            optional: true,
            value: model.report,
            maxLength: 4000,
            onUpdate: report => ActMessage.ChangedReport({ report }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(VisitsAct.layer))
