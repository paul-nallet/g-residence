import { Html } from 'effect/ui/html'
import { Layer, Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { Span, Text } from '../../components/Text.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { TechnicalOptions } from '../../api/technical.ts'
import { navigate, setCrumb } from '../../effect/browser.ts'
import { Banner, Loading } from '../../components/Feedback.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { VisitFrequency, VisitTemplate } from '../../../src/domain/visits.ts'
import { CheckboxField, SelectField, TextField } from '../../components/Fields.ts'
import { VisitsCreateTemplate, VisitsTemplate, VisitsUpdateTemplate } from '../../api/visits.ts'
import {
  addPoint,
  frequencyOptions,
  MAX_POINTS,
  patchPoint,
  Point,
  PointField,
  PointsFields,
  pointsValid,
  raisePoint,
  removePoint,
  startingPoints,
} from './points.ts'

const TemplateField = Schema.Literals(['name', 'building', 'firstDue'])
export const TemplateFormMessage = UiSchema.TaggedEnum({
  Updated: { field: TemplateField, value: Schema.String },
  ChangedFrequency: { frequency: VisitFrequency },
  ToggledArchived: { archived: Schema.Boolean },
  UpdatedPoint: { index: Schema.Number, field: PointField, value: Schema.String },
  ChangedLocation: { index: Schema.Number, location: Schema.String },
  RaisedPoint: { index: Schema.Number },
  RemovedPoint: { index: Schema.Number },
  AddedPoint: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
})

export const TemplateForm = Html.component({
  name: 'VisitTemplateForm',
  props: Schema.Struct({ template: Schema.NullOr(VisitTemplate), today: Schema.String }),
  model: Schema.Struct({
    name: Schema.String,
    building: Schema.String,
    frequency: VisitFrequency,
    firstDue: Schema.String,
    archived: Schema.Boolean,
    points: Schema.Array(Point),
    error: Schema.String,
  }),
  message: TemplateFormMessage,
  queries: {
    buildings: { query: BuildingsList, args: () => ({}) },
    options: { query: TechnicalOptions, args: () => ({}) },
  },
})
  .make({
    init: ({ props: { template, today } }) => {
      return {
        name: template?.name ?? '',
        building: template?.building_id ?? '',
        frequency: template?.frequency ?? 'monthly',
        firstDue: template?.first_due ?? today,
        archived: template?.archived ?? false,
        points: template?.points ?? startingPoints,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedFrequency: ($, { frequency }) => $.evolve({ frequency }),
      ToggledArchived: ($, { archived }) => $.evolve({ archived }),
      UpdatedPoint: ($, { index, field, value }) => {
        return $.evolve({ points: patchPoint($.model.points, index, { [field]: value }) })
      },
      ChangedLocation: ($, { index, location }) => {
        return $.evolve({ points: patchPoint($.model.points, index, { location: location || null }) })
      },
      RaisedPoint: ($, { index }) => $.evolve({ points: raisePoint($.model.points, index) }),
      RemovedPoint: ($, { index }) => $.evolve({ points: removePoint($.model.points, index) }),
      AddedPoint: $ => $.evolve({ points: addPoint($.model.points) }),
      Submitted: $ => {
        const { name, building, frequency, firstDue, archived, points } = $.model
        const payload = {
          name,
          building_id: building,
          frequency,
          first_due: frequency === 'once' ? null : firstDue,
          archived,
          points,
        }
        const template = $.props.template
        const result = Command.match({
          onSuccess: () => TemplateFormMessage.Succeeded(),
          onFailure: (error: unknown) => TemplateFormMessage.Failed({ error: errorMessage(error) }),
        })
        return $.evolve({ error: '' }).run(
          template
            ? VisitsUpdateTemplate.make({ params: { id: template.id }, payload }).pipe(result)
            : VisitsCreateTemplate.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => $.run(navigate('#visits/templates')),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const template = h.props.template
      const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
      const locations = AsyncResult.getOrElse(h.queries.options, () => null)?.locations ?? []
      const busy = h.isRunning(VisitsCreateTemplate) || h.isRunning(VisitsUpdateTemplate)
      const hasDue = model.frequency === 'once' || Boolean(model.firstDue)
      const valid = Boolean(model.name.trim() && model.building) && hasDue && pointsValid(model.points)
      const save = (label: string) => {
        return ActionButton(h, {
          label,
          variant: 'primary',
          busy,
          disabled: !valid,
          onPress: TemplateFormMessage.Submitted(),
        })
      }
      return Page(h, {
        title: template ? template.name : 'Nouveau modèle de visite',
        description: 'Bâtiment, fréquence et points à contrôler lors des prochaines visites.',
        actions: [LinkButton(h, { label: 'Annuler', href: '#visits/templates' }), save('Enregistrer le modèle')],
        children: [
          model.error ? Banner(h, 'error', model.error) : null,
          Card(h, {
            title: 'Organisation',
            description: 'Le modèle reste facultatif. Les visites déjà créées conservent leur checklist.',
            children: [
              h.div.class(stack({ gap: '4', maxWidth: 'xl' })).children(
                TextField(h, {
                  key: 'name',
                  label: 'Nom du modèle',
                  value: model.name,
                  required: true,
                  maxLength: 100,
                  onUpdate: value => TemplateFormMessage.Updated({ field: 'name', value }),
                }),
                SelectField(h, {
                  key: 'building',
                  label: 'Bâtiment',
                  value: model.building,
                  required: true,
                  disabled: template !== null,
                  placeholder: 'Choisir un bâtiment',
                  options: buildings.map(building => ({ value: building.id, label: building.name })),
                  onUpdate: value => TemplateFormMessage.Updated({ field: 'building', value }),
                }),
                AsyncResult.isSuccess(h.queries.buildings) && !buildings.length
                  ? Text(h).children('Ajoutez d’abord un bâtiment depuis Lots et mouvements.')
                  : null,
                SelectField(h, {
                  key: 'frequency',
                  label: 'Fréquence',
                  value: model.frequency,
                  options: frequencyOptions,
                  onUpdate: frequency => {
                    return TemplateFormMessage.ChangedFrequency({ frequency: frequency || model.frequency })
                  },
                }),
                model.frequency === 'once'
                  ? null
                  : TextField(h, {
                      key: 'first-due',
                      label: 'Première échéance',
                      type: 'date',
                      value: model.firstDue,
                      required: true,
                      onUpdate: value => TemplateFormMessage.Updated({ field: 'firstDue', value }),
                    }),
                template
                  ? CheckboxField(h, {
                      key: 'archived',
                      label: 'Archiver ce modèle',
                      checked: model.archived,
                      onToggle: archived => TemplateFormMessage.ToggledArchived({ archived }),
                    })
                  : null,
              ),
            ],
          }),
          Card(h, {
            title: 'Points à contrôler',
            description: `Organisez les points par zone, dans l’ordre de la tournée. ${model.points.length}/${MAX_POINTS} points.`,
            actions: [
              ActionButton(h, {
                label: 'Ajouter un point',
                disabled: model.points.length >= MAX_POINTS,
                onPress: TemplateFormMessage.AddedPoint(),
              }),
            ],
            children: [
              h.div.class(stack({ gap: '4' })).children(
                PointsFields(h, {
                  points: model.points,
                  verb: 'à vérifier',
                  locations: locations.map(location => {
                    return { value: location.ref, label: location.label + ' · ' + location.group }
                  }),
                  onUpdate: (index, field, value) => TemplateFormMessage.UpdatedPoint({ index, field, value }),
                  onLocation: (index, location) => TemplateFormMessage.ChangedLocation({ index, location }),
                  onRaise: index => TemplateFormMessage.RaisedPoint({ index }),
                  onRemove: index => TemplateFormMessage.RemovedPoint({ index }),
                }),
              ),
              AsyncResult.isFailure(h.queries.options)
                ? Span(h, { tone: 'muted', size: 'sm' }).children(resultError(h.queries.options))
                : null,
            ],
          }),
          h.div.children(save('Enregistrer le modèle')),
        ],
      })
    },
  })
  .pipe(
    Component.provide(
      Layer.mergeAll(
        BuildingsList.layer,
        TechnicalOptions.layer,
        VisitsCreateTemplate.layer,
        VisitsUpdateTemplate.layer,
      ),
    ),
  )

const NewTemplateMessage = UiSchema.TaggedEnum({ Ignored: {} })

export const NewVisitTemplate = Html.component({
  name: 'NewVisitTemplate',
  props: Schema.Struct({ today: Schema.String }),
  model: Schema.Struct({}),
  message: NewTemplateMessage,
}).make({
  init: $ => $.set({}).run(setCrumb('Nouveau modèle')),
  update: { Ignored: $ => $ },
  view: h => TemplateForm(h, { key: 'new', props: { template: null, today: h.props.today } }),
})

export const EditTemplateMessage = UiSchema.TaggedEnum({
  LoadedTemplate: { name: Schema.String },
  RequestedRetry: {},
})
const RetryTemplate = refetch('visits/RetryTemplateForm', VisitsTemplate)

export const EditVisitTemplateNoDeps = Html.component({
  name: 'EditVisitTemplate',
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({}),
  message: EditTemplateMessage,
  queries: {
    template: {
      query: VisitsTemplate,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: template => EditTemplateMessage.LoadedTemplate({ name: template.name }),
        })
      },
    },
  },
}).make({
  init: () => ({}),
  update: {
    LoadedTemplate: ($, { name }) => $.run(setCrumb(name)),
    RequestedRetry: $ => $.run(RetryTemplate.make().pipe(Command.asNoop)),
  },
  view: h => {
    const retry = EditTemplateMessage.RequestedRetry()
    return AsyncResult.match(h.queries.template, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.template), retry }),
      onSuccess: ({ value: template }) => {
        return TemplateForm(h, { key: template.id, props: { template, today: h.props.today } })
      },
    })
  },
})

export const EditVisitTemplate = EditVisitTemplateNoDeps.pipe(Component.provide(VisitsTemplate.layer))
