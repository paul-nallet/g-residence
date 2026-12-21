import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { navigate } from '../../effect/browser.ts'
import { Span, Text } from '../../components/Text.ts'
import { EditorEvents } from '../../effect/editor.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { MultiPicker } from '../../components/Picker.ts'
import { ActionButton } from '../../components/Button.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { Banner, Loading } from '../../components/Feedback.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { parisDate, parisTime } from '../../../src/domain/rules.ts'
import { Priority, priorityLabels } from '../../../src/domain/priority.ts'
import { actionLabels, issueLabels, locationChoices, moveAction, workDestinations, workHref } from './shared.ts'
import {
  CheckboxField,
  IntegerField,
  SelectField,
  TextAreaField,
  TextField,
  FieldRow,
} from '../../components/Fields.ts'
import {
  Intervention,
  InterventionStatus,
  Issue,
  IssueStatus,
  MAX_LOCATIONS,
  MAX_SUPPLIERS,
  Place,
  Supplier,
  WorkActionKind,
  WorkDetail,
  WorkStatus,
  workStatusLabels,
} from '../../../src/domain/technical.ts'
import {
  TechnicalActWork,
  TechnicalAddNote,
  TechnicalCreateIntervention,
  TechnicalPrepareIntervention,
  TechnicalCreateIssue,
  TechnicalCreatePlace,
  TechnicalCreateSupplier,
  TechnicalCreateWork,
  TechnicalOptions,
  TechnicalUpdateIntervention,
  TechnicalUpdateIssue,
  TechnicalUpdatePlace,
  TechnicalUpdateSupplier,
  TechnicalUpdateWork,
  TechnicalWork,
} from '../../api/technical.ts'

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const failure = <A>(make: (options: { readonly error: string }) => A) => {
  return (error: unknown) => make({ error: errorMessage(error) })
}

export const priorityOptions = Priority.literals.map(value => ({ value, label: priorityLabels[value] }))

const PriorityField = <M>(h: Html.H<M>, value: Priority, onUpdate: (value: Priority) => M) => {
  return SelectField(h, {
    key: 'priority',
    label: 'Priorité',
    value,
    options: priorityOptions,
    onUpdate: next => onUpdate(next || value),
  })
}

export const CreatedPlace = Schema.Struct({ id: Schema.String, name: Schema.String, building: Schema.String })
export const CreatedSupplier = Schema.Struct({ id: Schema.String, name: Schema.String, trades: Schema.String })
export const PlaceEvents = UiSchema.TaggedEnum({ Closed: {}, Saved: { message: Schema.String, place: CreatedPlace } })
export const SupplierEvents = UiSchema.TaggedEnum({
  Closed: {},
  Saved: { message: Schema.String, supplier: CreatedSupplier },
})

const PlaceField = Schema.Literals(['name', 'building', 'description'])
const PlaceMessage = UiSchema.TaggedEnum({
  ...Common,
  Succeeded: { id: Schema.String },
  Updated: { field: PlaceField, value: Schema.String },
  ToggledArchived: { archived: Schema.Boolean },
})

export const PlaceEditor = Html.component({
  name: 'PlaceEditor',
  props: Schema.Struct({ place: Schema.NullOr(Place) }),
  model: Schema.Struct({
    name: Schema.String,
    building: Schema.String,
    description: Schema.String,
    archived: Schema.Boolean,
    error: Schema.String,
  }),
  message: PlaceMessage,
  events: PlaceEvents,
  queries: { buildings: { query: BuildingsList, args: () => ({}) } },
})
  .make({
    init: ({ props: { place } }) => {
      return {
        name: place?.name ?? '',
        building: place?.building_id ?? '',
        description: place?.description ?? '',
        archived: place?.archived ?? false,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ToggledArchived: ($, { archived }) => $.evolve({ archived }),
      RequestedClose: $ => $.emit(PlaceEvents.Closed()),
      Submitted: $ => {
        const { name, building, description, archived } = $.model
        const payload = { name, building_id: building, description, archived }
        const place = $.props.place
        const result = Command.match({
          onSuccess: (saved: { readonly id: string }) => PlaceMessage.Succeeded({ id: saved.id }),
          onFailure: failure(PlaceMessage.Failed),
        })
        return $.evolve({ error: '' }).run(
          place
            ? TechnicalUpdatePlace.make({ params: { id: place.id }, payload }).pipe(result)
            : TechnicalCreatePlace.make({ payload }).pipe(result),
        )
      },
      Succeeded: ($, { id }) => {
        const buildings = AsyncResult.getOrElse($.queries.buildings, () => [])
        const building = buildings.find(item => item.id === $.model.building)?.name ?? ''
        return $.emit(
          PlaceEvents.Saved({
            message: $.props.place ? 'Lieu modifié.' : 'Lieu ajouté.',
            place: { id, name: $.model.name.trim(), building },
          }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const place = h.props.place
      const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
      return EditorDialog(h, {
        open: true,
        title: place ? 'Modifier le lieu' : 'Ajouter un lieu',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(TechnicalCreatePlace) || h.isRunning(TechnicalUpdatePlace),
        disabled: !model.name.trim(),
        error: model.error,
        onClose: PlaceMessage.RequestedClose(),
        onSubmit: PlaceMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom',
            value: model.name,
            required: true,
            autoFocus: true,
            maxLength: 80,
            placeholder: 'Hall, chaufferie, toiture…',
            onUpdate: value => PlaceMessage.Updated({ field: 'name', value }),
          }),
          SelectField(h, {
            key: 'building',
            label: 'Bâtiment',
            optional: true,
            value: model.building,
            placeholder: 'Aucun bâtiment',
            options: buildings.map(item => ({ value: item.id, label: item.name })),
            onUpdate: value => PlaceMessage.Updated({ field: 'building', value }),
          }),
          TextAreaField(h, {
            key: 'description',
            label: 'Description',
            optional: true,
            maxLength: 500,
            value: model.description,
            onUpdate: value => PlaceMessage.Updated({ field: 'description', value }),
          }),
          place
            ? CheckboxField(h, {
                key: 'archived',
                label: 'Lieu archivé : il n’est plus proposé mais reste visible sur l’historique des travaux.',
                checked: model.archived,
                onToggle: archived => PlaceMessage.ToggledArchived({ archived }),
              })
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(BuildingsList.layer, TechnicalCreatePlace.layer, TechnicalUpdatePlace.layer)))

const SupplierField = Schema.Literals(['name', 'trades', 'contact', 'phone', 'email', 'notes'])
const supplierInputTypes: Partial<Record<typeof SupplierField.Type, 'email' | 'tel'>> = { email: 'email', phone: 'tel' }
const SupplierMessage = UiSchema.TaggedEnum({
  ...Common,
  Succeeded: { id: Schema.String },
  Updated: { field: SupplierField, value: Schema.String },
  ToggledArchived: { archived: Schema.Boolean },
})

export const SupplierEditor = Html.component({
  name: 'SupplierEditor',
  props: Schema.Struct({ supplier: Schema.NullOr(Supplier) }),
  model: Schema.Struct({
    name: Schema.String,
    trades: Schema.String,
    contact: Schema.String,
    phone: Schema.String,
    email: Schema.String,
    notes: Schema.String,
    archived: Schema.Boolean,
    error: Schema.String,
  }),
  message: SupplierMessage,
  events: SupplierEvents,
})
  .make({
    init: ({ props: { supplier } }) => {
      return {
        name: supplier?.name ?? '',
        trades: supplier?.trades ?? '',
        contact: supplier?.contact ?? '',
        phone: supplier?.phone ?? '',
        email: supplier?.email ?? '',
        notes: supplier?.notes ?? '',
        archived: supplier?.archived ?? false,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ToggledArchived: ($, { archived }) => $.evolve({ archived }),
      RequestedClose: $ => $.emit(SupplierEvents.Closed()),
      Submitted: $ => {
        const { error: _error, ...payload } = $.model
        const supplier = $.props.supplier
        const result = Command.match({
          onSuccess: (saved: { readonly id: string }) => SupplierMessage.Succeeded({ id: saved.id }),
          onFailure: failure(SupplierMessage.Failed),
        })
        return $.evolve({ error: '' }).run(
          supplier
            ? TechnicalUpdateSupplier.make({ params: { id: supplier.id }, payload }).pipe(result)
            : TechnicalCreateSupplier.make({ payload }).pipe(result),
        )
      },
      Succeeded: ($, { id }) => {
        return $.emit(
          SupplierEvents.Saved({
            message: $.props.supplier ? 'Fournisseur modifié.' : 'Fournisseur ajouté.',
            supplier: { id, name: $.model.name.trim(), trades: $.model.trades.trim() },
          }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const supplier = h.props.supplier
      const text = (field: typeof SupplierField.Type, label: string, extra: { readonly placeholder?: string } = {}) => {
        return TextField(h, {
          key: field,
          label,
          optional: field !== 'name',
          required: field === 'name',
          autoFocus: field === 'name',
          type: supplierInputTypes[field] ?? 'text',
          value: model[field],
          ...extra,
          onUpdate: value => SupplierMessage.Updated({ field, value }),
        })
      }
      return EditorDialog(h, {
        open: true,
        title: supplier ? 'Modifier le fournisseur' : 'Ajouter un fournisseur',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(TechnicalCreateSupplier) || h.isRunning(TechnicalUpdateSupplier),
        disabled: !model.name.trim(),
        error: model.error,
        onClose: SupplierMessage.RequestedClose(),
        onSubmit: SupplierMessage.Submitted(),
        children: [
          text('name', 'Nom'),
          text('trades', 'Métiers', { placeholder: 'Plomberie, électricité…' }),
          text('contact', 'Contact'),
          FieldRow(h).children(text('phone', 'Téléphone'), text('email', 'Email')),
          TextAreaField(h, {
            key: 'notes',
            label: 'Notes',
            optional: true,
            maxLength: 2000,
            value: model.notes,
            onUpdate: value => SupplierMessage.Updated({ field: 'notes', value }),
          }),
          supplier
            ? CheckboxField(h, {
                key: 'archived',
                label: 'Fournisseur archivé : il n’est plus proposé mais reste visible sur les travaux passés.',
                checked: model.archived,
                onToggle: archived => SupplierMessage.ToggledArchived({ archived }),
              })
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(TechnicalCreateSupplier.layer, TechnicalUpdateSupplier.layer)))

const Nested = Schema.NullOr(Schema.Literals(['place', 'supplier']))
const CreatedOptions = Schema.Struct({
  locations: Schema.Array(Schema.Struct({ ref: Schema.String, label: Schema.String, group: Schema.String })),
  suppliers: Schema.Array(CreatedSupplier),
})
const noneCreated = { locations: [], suppliers: [] }
const placeOption = (place: typeof CreatedPlace.Type) => {
  return { ref: 'place:' + place.id, label: place.name, group: place.building ? 'Lieu · ' + place.building : 'Lieu' }
}

const IssueField = Schema.Literals(['title', 'description', 'reported', 'location'])
const IssueMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: IssueField, value: Schema.String },
  ChangedPriority: { priority: Priority },
  ChangedStatus: { status: IssueStatus },
  OpenedPlace: {},
  ClosedPlace: {},
  CreatedPlace: { place: CreatedPlace },
  Retried: {},
})

export const IssueEditor = Html.component({
  name: 'IssueEditor',
  props: Schema.Struct({ issue: Schema.NullOr(Issue), today: Schema.String, initialLocation: Schema.String }),
  model: Schema.Struct({
    title: Schema.String,
    description: Schema.String,
    priority: Priority,
    reported: Schema.String,
    location: Schema.String,
    status: IssueStatus,
    created: CreatedOptions,
    nested: Nested,
    error: Schema.String,
  }),
  message: IssueMessage,
  events: EditorEvents,
  queries: { options: { query: TechnicalOptions, args: () => ({}) } },
})
  .make({
    init: ({ props: { issue, today, initialLocation } }) => {
      return {
        title: issue?.title ?? '',
        description: issue?.description ?? '',
        priority: issue?.priority ?? 'normal',
        reported: issue?.reported_on ?? today,
        location: issue ? (issue.location?.ref ?? '') : initialLocation,
        status: issue?.status ?? 'open',
        created: noneCreated,
        nested: null,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedPriority: ($, { priority }) => $.evolve({ priority }),
      ChangedStatus: ($, { status }) => $.evolve({ status }),
      OpenedPlace: $ => $.evolve({ nested: 'place' }),
      ClosedPlace: $ => $.evolve({ nested: null }),
      CreatedPlace: ($, { place }) => {
        const created = $.model.created
        return $.evolve({
          nested: null,
          created: { ...created, locations: [...created.locations, placeOption(place)] },
          location: 'place:' + place.id,
        })
      },
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { title, description, reported, location, status, priority } = $.model
        const payload = { title, description, reported_on: reported, location, status, priority }
        const issue = $.props.issue
        const result = Command.match({
          onSuccess: () => IssueMessage.Succeeded(),
          onFailure: failure(IssueMessage.Failed),
        })
        return $.evolve({ error: '' }).run(
          issue
            ? TechnicalUpdateIssue.make({ params: { id: issue.id }, payload }).pipe(result)
            : TechnicalCreateIssue.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({ message: $.props.issue ? 'Signalement modifié.' : 'Signalement enregistré.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $,
    },
    view: (h, model) => {
      const { issue, today } = h.props
      const options = AsyncResult.getOrElse(h.queries.options, () => null)
      const all = {
        locations: [...(options?.locations ?? []), ...model.created.locations],
        suppliers: [],
      }
      return h.div.children(
        EditorDialog(h, {
          open: model.nested === null,
          title: issue ? 'Modifier le signalement' : 'Signaler un problème',
          submitLabel: 'Enregistrer',
          busy: h.isRunning(TechnicalCreateIssue) || h.isRunning(TechnicalUpdateIssue),
          disabled: !model.title.trim() || !model.reported,
          error: model.error || resultError(h.queries.options),
          onClose: IssueMessage.RequestedClose(),
          onSubmit: IssueMessage.Submitted(),
          children: [
            TextField(h, {
              key: 'title',
              label: 'Titre',
              value: model.title,
              required: true,
              autoFocus: true,
              placeholder: 'Capot manquant, trace au mur, fuite…',
              onUpdate: value => IssueMessage.Updated({ field: 'title', value }),
            }),
            TextAreaField(h, {
              key: 'description',
              label: 'Description',
              optional: true,
              maxLength: 2000,
              value: model.description,
              onUpdate: value => IssueMessage.Updated({ field: 'description', value }),
            }),
            PriorityField(h, model.priority, priority => IssueMessage.ChangedPriority({ priority })),
            TextField(h, {
              key: 'reported',
              label: 'Constaté le',
              type: 'date',
              max: today,
              required: true,
              value: model.reported,
              onUpdate: value => IssueMessage.Updated({ field: 'reported', value }),
            }),
            SelectField(h, {
              key: 'location',
              label: 'Lieu',
              description: 'Sans lieu, le signalement concerne les parties communes en général.',
              value: model.location,
              placeholder: 'Parties communes (général)',
              options: locationChoices(all, issue?.location ? [issue.location] : []),
              onUpdate: value => IssueMessage.Updated({ field: 'location', value }),
            }),
            h.div.children(
              ActionButton(h, {
                label: 'Nouveau lieu',
                variant: 'ghost',
                size: 'sm',
                onPress: IssueMessage.OpenedPlace(),
              }),
            ),
            issue
              ? SelectField(h, {
                  key: 'status',
                  label: 'État',
                  value: model.status,
                  options: IssueStatus.literals.map(value => ({ value, label: issueLabels[value] })),
                  onUpdate: status => IssueMessage.ChangedStatus({ status: status || model.status }),
                })
              : null,
          ],
        }),
        model.nested === 'place'
          ? PlaceEditor(h, {
              key: 'place',
              props: { place: null },
              onEmit: {
                Closed: () => IssueMessage.ClosedPlace(),
                Saved: ({ place }) => IssueMessage.CreatedPlace({ place }),
              },
            })
          : null,
      )
    },
  })
  .pipe(
    Component.provide(Layer.mergeAll(TechnicalOptions.layer, TechnicalCreateIssue.layer, TechnicalUpdateIssue.layer)),
  )

const WorkField = Schema.Literals(['title', 'description', 'start', 'end'])
const WorkMessage = UiSchema.TaggedEnum({
  ...Common,
  Created: { id: Schema.String },
  Updated: { field: WorkField, value: Schema.String },
  ChangedPriority: { priority: Priority },
  ToggledLocation: { ref: Schema.String, checked: Schema.Boolean },
  ToggledSupplier: { id: Schema.String, checked: Schema.Boolean },
  OpenedNested: { nested: Schema.Literals(['place', 'supplier']) },
  ClosedNested: {},
  CreatedPlace: { place: CreatedPlace },
  CreatedSupplier: { supplier: CreatedSupplier },
})

const toggled = (values: ReadonlyArray<string>, value: string, checked: boolean) => {
  const rest = values.filter(item => item !== value)
  return checked ? [...rest, value] : rest
}

const workTitle = (work: WorkDetail | null, issue: Issue | null) => {
  if (work) return 'Modifier le chantier'
  return issue ? 'Créer des travaux depuis le signalement' : 'Nouveau chantier'
}

export const WorkEditor = Html.component({
  name: 'WorkEditor',
  props: Schema.Struct({ work: Schema.NullOr(WorkDetail), issue: Schema.NullOr(Issue) }),
  model: Schema.Struct({
    title: Schema.String,
    description: Schema.String,
    priority: Priority,
    locations: Schema.Array(Schema.String),
    suppliers: Schema.Array(Schema.String),
    start: Schema.String,
    end: Schema.String,
    created: CreatedOptions,
    nested: Nested,
    error: Schema.String,
  }),
  message: WorkMessage,
  events: EditorEvents,
  queries: { options: { query: TechnicalOptions, args: () => ({}) } },
})
  .make({
    init: ({ props: { work, issue } }) => {
      const issueLocations = issue?.location ? [issue.location.ref] : []
      return {
        title: work?.title ?? issue?.title ?? '',
        description: work?.description ?? issue?.description ?? '',
        priority: work?.priority ?? issue?.priority ?? 'normal',
        locations: work ? work.locations.map(location => location.ref) : issueLocations,
        suppliers: work ? work.suppliers.map(supplier => supplier.id) : [],
        start: work?.planned_start ?? '',
        end: work?.planned_end ?? '',
        created: noneCreated,
        nested: null,
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedPriority: ($, { priority }) => $.evolve({ priority }),
      ToggledLocation: ($, { ref, checked }) => $.evolve({ locations: toggled($.model.locations, ref, checked) }),
      ToggledSupplier: ($, { id, checked }) => $.evolve({ suppliers: toggled($.model.suppliers, id, checked) }),
      OpenedNested: ($, { nested }) => $.evolve({ nested }),
      ClosedNested: $ => $.evolve({ nested: null }),
      CreatedPlace: ($, { place }) => {
        const created = $.model.created
        return $.evolve({
          nested: null,
          created: { ...created, locations: [...created.locations, placeOption(place)] },
          locations: [...$.model.locations, 'place:' + place.id],
        })
      },
      CreatedSupplier: ($, { supplier }) => {
        const created = $.model.created
        return $.evolve({
          nested: null,
          created: { ...created, suppliers: [...created.suppliers, supplier] },
          suppliers: [...$.model.suppliers, supplier.id],
        })
      },
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { title, description, priority, locations, suppliers, start, end } = $.model
        const payload = {
          title,
          description,
          priority,
          locations,
          supplier_ids: suppliers,
          planned_start: start || null,
          planned_end: end || null,
        }
        const { work, issue } = $.props
        const onFailure = failure(WorkMessage.Failed)
        if (work) {
          return $.evolve({ error: '' }).run(
            TechnicalUpdateWork.make({ params: { id: work.id }, payload }).pipe(
              Command.match({ onSuccess: () => WorkMessage.Succeeded(), onFailure }),
            ),
          )
        }
        return $.evolve({ error: '' }).run(
          TechnicalCreateWork.make({ payload: issue ? { ...payload, issue_id: issue.id } : payload }).pipe(
            Command.match({ onSuccess: created => WorkMessage.Created({ id: created.id }), onFailure }),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Chantier enregistré.' })),
      Created: ($, { id }) => $.emit(EditorEvents.Closed()).run(navigate(workHref(id))),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { work, issue } = h.props
      const options = AsyncResult.getOrElse(h.queries.options, () => null)
      const locations = [...(options?.locations ?? []), ...model.created.locations]
      const suppliers = [
        ...(options?.suppliers ?? []),
        ...model.created.suppliers.filter(item => !options?.suppliers.some(known => known.id === item.id)),
      ].toSorted((a, b) => a.name.localeCompare(b.name, 'fr'))
      const archivedSuppliers = (work?.suppliers ?? []).filter(item => !suppliers.some(known => known.id === item.id))
      const tooMany = model.locations.length > MAX_LOCATIONS || model.suppliers.length > MAX_SUPPLIERS
      return h.div.children(
        EditorDialog(h, {
          open: model.nested === null,
          wide: true,
          title: workTitle(work, issue),
          submitLabel: work ? 'Enregistrer' : 'Créer le chantier',
          busy: h.isRunning(TechnicalCreateWork) || h.isRunning(TechnicalUpdateWork),
          disabled: !model.title.trim() || !model.locations.length || tooMany,
          error: model.error || resultError(h.queries.options),
          onClose: WorkMessage.RequestedClose(),
          onSubmit: WorkMessage.Submitted(),
          children: [
            TextField(h, {
              key: 'title',
              label: 'Titre',
              value: model.title,
              required: true,
              autoFocus: true,
              placeholder: 'Remplacer le siphon, reprendre la peinture du hall…',
              onUpdate: value => WorkMessage.Updated({ field: 'title', value }),
            }),
            TextAreaField(h, {
              key: 'description',
              label: 'Description',
              optional: true,
              maxLength: 4000,
              value: model.description,
              onUpdate: value => WorkMessage.Updated({ field: 'description', value }),
            }),
            PriorityField(h, model.priority, priority => WorkMessage.ChangedPriority({ priority })),
            MultiPicker(h, {
              key: 'locations',
              label: `Lieux concernés (${model.locations.length})`,
              description: 'Les lots actifs sont des lieux ; ajoutez une partie commune si elle manque.',
              empty: 'Aucun lieu trouvé.',
              options: locationChoices({ locations, suppliers: [] }, work?.locations ?? []),
              value: model.locations,
              placeholder: 'Rechercher un lot ou un lieu',
              onToggle: (ref, checked) => WorkMessage.ToggledLocation({ ref, checked }),
            }),
            h.div.children(
              ActionButton(h, {
                label: 'Nouveau lieu',
                variant: 'ghost',
                size: 'sm',
                onPress: WorkMessage.OpenedNested({ nested: 'place' }),
              }),
            ),
            MultiPicker(h, {
              key: 'suppliers',
              label: `Fournisseurs (${model.suppliers.length})`,
              optional: true,
              description: 'Facultatif tant que le chantier est à planifier.',
              empty: 'Aucun fournisseur trouvé.',
              options: [
                ...suppliers.map(item => {
                  return { value: item.id, label: item.name + (item.trades ? ' · ' + item.trades : '') }
                }),
                ...archivedSuppliers.map(item => ({ value: item.id, label: item.name + ' (archivé)' })),
              ],
              value: model.suppliers,
              placeholder: 'Rechercher un fournisseur',
              onToggle: (id, checked) => WorkMessage.ToggledSupplier({ id, checked }),
            }),
            h.div.children(
              ActionButton(h, {
                label: 'Nouveau fournisseur',
                variant: 'ghost',
                size: 'sm',
                onPress: WorkMessage.OpenedNested({ nested: 'supplier' }),
              }),
            ),
            tooMany ? Banner(h, 'error', `${MAX_LOCATIONS} lieux et ${MAX_SUPPLIERS} fournisseurs au maximum.`) : null,
            FieldRow(h).children(
              TextField(h, {
                key: 'start',
                label: 'Début prévu',
                type: 'date',
                optional: true,
                value: model.start,
                onUpdate: value => WorkMessage.Updated({ field: 'start', value }),
              }),
              TextField(h, {
                key: 'end',
                label: 'Fin prévue',
                type: 'date',
                optional: true,
                value: model.end,
                onUpdate: value => WorkMessage.Updated({ field: 'end', value }),
              }),
            ),
            Span(h, { tone: 'muted', size: 'sm' }).children(
              'Un chantier avec une date de début prévue passe de « À planifier » à « Planifié ».',
            ),
          ],
        }),
        model.nested === 'place'
          ? PlaceEditor(h, {
              key: 'place',
              props: { place: null },
              onEmit: {
                Closed: () => WorkMessage.ClosedNested(),
                Saved: ({ place }) => WorkMessage.CreatedPlace({ place }),
              },
            })
          : null,
        model.nested === 'supplier'
          ? SupplierEditor(h, {
              key: 'supplier',
              props: { supplier: null },
              onEmit: {
                Closed: () => WorkMessage.ClosedNested(),
                Saved: ({ supplier }) => WorkMessage.CreatedSupplier({ supplier }),
              },
            })
          : null,
      )
    },
  })
  .pipe(Component.provide(Layer.mergeAll(TechnicalOptions.layer, TechnicalCreateWork.layer, TechnicalUpdateWork.layer)))

const ActMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedDate: { date: Schema.String },
  ChangedComment: { comment: Schema.String },
})

export const WorkActionEditor = Html.component({
  name: 'WorkActionEditor',
  props: Schema.Struct({
    workId: Schema.String,
    title: Schema.String,
    openIssues: Schema.Boolean,
    action: WorkActionKind,
    today: Schema.String,
  }),
  model: Schema.Struct({ date: Schema.String, comment: Schema.String, error: Schema.String }),
  message: ActMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props }) => ({ date: props.today, comment: '', error: '' }),
    update: {
      ChangedDate: ($, { date }) => $.evolve({ date }),
      ChangedComment: ($, { comment }) => $.evolve({ comment }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { action, workId } = $.props
        const dated = action === 'start' || action === 'finish'
        return $.evolve({ error: '' }).run(
          TechnicalActWork.make({
            params: { id: workId },
            payload: { action, date: dated ? $.model.date : null, comment: $.model.comment },
          }).pipe(Command.match({ onSuccess: () => ActMessage.Succeeded(), onFailure: failure(ActMessage.Failed) })),
        )
      },
      Succeeded: $ => {
        return $.emit(EditorEvents.Saved({ message: actionLabels[$.props.action].success }))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { action, title, today, openIssues } = h.props
      const dated = action === 'start' || action === 'finish'
      return EditorDialog(h, {
        open: true,
        title: actionLabels[action].title,
        description: title,
        submitLabel: actionLabels[action].label,
        cancelLabel: 'Retour',
        danger: action === 'cancel',
        busy: h.isRunning(TechnicalActWork),
        disabled: dated && !model.date,
        error: model.error,
        onClose: ActMessage.RequestedClose(),
        onSubmit: ActMessage.Submitted(),
        children: [
          dated
            ? TextField(h, {
                key: 'date',
                label: action === 'start' ? 'Début réel' : 'Fin réelle',
                type: 'date',
                max: today,
                required: true,
                value: model.date,
                onUpdate: date => ActMessage.ChangedDate({ date }),
              })
            : null,
          action === 'finish' && openIssues
            ? Banner(h, 'info', 'Les signalements ouverts liés à ce chantier seront marqués résolus.')
            : null,
          TextAreaField(h, {
            key: 'comment',
            label: 'Commentaire pour le journal',
            optional: true,
            maxLength: 2000,
            value: model.comment,
            onUpdate: comment => ActMessage.ChangedComment({ comment }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(TechnicalActWork.layer))

const NoteKindInput = Schema.Literals(['note', 'problem'])
const NoteMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedKind: { kind: NoteKindInput },
  ChangedBody: { body: Schema.String },
})

export const NoteEditor = Html.component({
  name: 'WorkNoteEditor',
  props: Schema.Struct({ workId: Schema.String }),
  model: Schema.Struct({ kind: NoteKindInput, body: Schema.String, error: Schema.String }),
  message: NoteMessage,
  events: EditorEvents,
})
  .make({
    init: () => ({ kind: 'note', body: '', error: '' }),
    update: {
      ChangedKind: ($, { kind }) => $.evolve({ kind }),
      ChangedBody: ($, { body }) => $.evolve({ body }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { kind, body } = $.model
        return $.evolve({ error: '' }).run(
          TechnicalAddNote.make({ params: { id: $.props.workId }, payload: { kind, body } }).pipe(
            Command.match({ onSuccess: () => NoteMessage.Succeeded(), onFailure: failure(NoteMessage.Failed) }),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Journal complété.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: 'Ajouter au journal',
        description: 'Le journal est daté et signé ; une entrée ne peut plus être modifiée.',
        submitLabel: 'Ajouter',
        busy: h.isRunning(TechnicalAddNote),
        disabled: !model.body.trim(),
        error: model.error,
        onClose: NoteMessage.RequestedClose(),
        onSubmit: NoteMessage.Submitted(),
        children: [
          SelectField(h, {
            key: 'kind',
            label: 'Type',
            value: model.kind,
            options: [
              { value: 'note', label: 'Note d’avancement' },
              { value: 'problem', label: 'Problème rencontré' },
            ],
            onUpdate: kind => NoteMessage.ChangedKind({ kind: kind || 'note' }),
          }),
          TextAreaField(h, {
            key: 'body',
            label: 'Texte',
            required: true,
            autoFocus: true,
            maxLength: 2000,
            value: model.body,
            onUpdate: body => NoteMessage.ChangedBody({ body }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(TechnicalAddNote.layer))

const InterventionField = Schema.Literals(['start', 'duration', 'supplier', 'report'])
const InterventionMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: InterventionField, value: Schema.String },
  ChangedStatus: { status: InterventionStatus },
})
const interventionStates = [
  { value: 'planned', label: 'Prévue' },
  { value: 'done', label: 'Réalisée' },
  { value: 'cancelled', label: 'Annulée' },
] as const
const parseDuration = (text: string) => {
  const value = Number(text.trim())
  return Number.isInteger(value) && value >= 5 && value <= 720 ? value : null
}

export const InterventionEditor = Html.component({
  name: 'InterventionEditor',
  props: Schema.Struct({ work: WorkDetail, intervention: Schema.NullOr(Intervention), today: Schema.String }),
  model: Schema.Struct({
    replaces: Schema.NullOr(Schema.String),
    start: Schema.String,
    duration: Schema.String,
    supplier: Schema.String,
    status: InterventionStatus,
    report: Schema.String,
    error: Schema.String,
  }),
  message: InterventionMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { work, intervention, today } }) => {
      const day = work.planned_start && work.planned_start > today ? work.planned_start : today
      const draft = intervention ? null : work.proposal
      const current = intervention ?? draft
      const available = work.suppliers.filter(item => !item.archived)
      const suggested = work.usual_supplier_id ?? (available.length === 1 ? available[0]?.id : undefined)
      return {
        replaces: draft?.id ?? null,
        start: current ? `${parisDate(current.starts_at)}T${parisTime(current.starts_at)}` : day + 'T09:00',
        duration: String(current?.duration ?? work.usual_duration ?? 60),
        supplier: current ? (current.supplier_id ?? '') : (suggested ?? ''),
        status: intervention?.status ?? 'planned',
        report: current?.report ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedStatus: ($, { status }) => $.evolve({ status }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const duration = parseDuration($.model.duration)
        if (duration === null) return $
        const { start, supplier, status, report } = $.model
        const payload = { local_start: start, duration, supplier_id: supplier, status, report }
        const intervention = $.props.intervention
        const result = Command.match({
          onSuccess: () => InterventionMessage.Succeeded(),
          onFailure: failure(InterventionMessage.Failed),
        })
        if (!intervention && status === 'planned') {
          const { replaces } = $.model
          return $.evolve({ error: '' }).run(
            TechnicalPrepareIntervention.make({
              params: { id: $.props.work.id },
              payload: {
                local_start: start,
                duration,
                supplier_id: supplier,
                report,
                ...(replaces ? { replaces } : {}),
              },
            }).pipe(result),
          )
        }
        return $.evolve({ error: '' }).run(
          intervention
            ? TechnicalUpdateIntervention.make({ params: { id: intervention.id }, payload }).pipe(result)
            : TechnicalCreateIntervention.make({ params: { id: $.props.work.id }, payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({
            message:
              !$.props.intervention && $.model.status === 'planned'
                ? 'Proposition enregistrée. Vérifiez-la pour confirmer le rendez-vous.'
                : 'Intervention enregistrée.',
          }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { work, intervention } = h.props
      const duration = parseDuration(model.duration)
      const hasDefaults = work.usual_duration || work.usual_supplier_id
      const title = model.replaces ? 'Modifier la proposition' : 'Planifier une intervention'
      return EditorDialog(h, {
        open: true,
        title: intervention ? 'Modifier l’intervention' : title,
        description: work.title,
        submitLabel: !intervention && model.status === 'planned' ? 'Préparer la proposition' : 'Enregistrer',
        busy:
          h.isRunning(TechnicalPrepareIntervention) ||
          h.isRunning(TechnicalCreateIntervention) ||
          h.isRunning(TechnicalUpdateIntervention),
        disabled: !model.start || duration === null,
        error: model.error,
        onClose: InterventionMessage.RequestedClose(),
        onSubmit: InterventionMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'start',
            label: 'Rendez-vous · heure de Paris',
            type: 'datetime-local',
            required: true,
            value: model.start,
            onUpdate: value => InterventionMessage.Updated({ field: 'start', value }),
          }),
          !intervention && !model.replaces && hasDefaults
            ? Span(h, { tone: 'muted' }).children(
                'Vos habitudes sur les trois dernières interventions ont servi au préremplissage. Vérifiez la durée et le fournisseur.',
              )
            : null,
          IntegerField(h, {
            key: 'duration',
            label: 'Durée en minutes',
            min: 5,
            max: 720,
            required: true,
            value: model.duration,
            error: duration === null ? 'Entre 5 et 720 minutes.' : undefined,
            onUpdate: value => InterventionMessage.Updated({ field: 'duration', value }),
          }),
          SelectField(h, {
            key: 'supplier',
            label: 'Fournisseur',
            description: 'Parmi les fournisseurs rattachés au chantier.',
            value: model.supplier,
            placeholder: 'Aucun fournisseur',
            options: work.suppliers.map(item => {
              return { value: item.id, label: item.name + (item.archived ? ' (archivé)' : '') }
            }),
            onUpdate: value => InterventionMessage.Updated({ field: 'supplier', value }),
          }),
          model.replaces
            ? null
            : SelectField(h, {
                key: 'status',
                label: 'État',
                value: model.status,
                options: interventionStates,
                onUpdate: status => InterventionMessage.ChangedStatus({ status: status || 'planned' }),
              }),
          TextAreaField(h, {
            key: 'report',
            label: 'Compte rendu',
            optional: true,
            maxLength: 4000,
            value: model.report,
            onUpdate: value => InterventionMessage.Updated({ field: 'report', value }),
          }),
          !intervention && model.status === 'planned'
            ? Span(h, { tone: 'muted' }).children(
                'Vous pourrez reprendre cette proposition sur le chantier. Le calendrier restera inchangé jusqu’à votre confirmation.',
              )
            : null,
          model.status !== 'planned' && intervention?.status !== model.status
            ? Span(h, { tone: 'muted', size: 'sm' }).children(
                'Le changement d’état sera inscrit au journal du chantier.',
              )
            : null,
        ],
      })
    },
  })
  .pipe(
    Component.provide(
      Layer.mergeAll(
        TechnicalPrepareIntervention.layer,
        TechnicalCreateIntervention.layer,
        TechnicalUpdateIntervention.layer,
      ),
    ),
  )

const MoveMessage = UiSchema.TaggedEnum({
  ...Common,
  ChangedDate: { date: Schema.String },
  ChangedComment: { comment: Schema.String },
  Retried: {},
})

const moveActionOf = (closed: boolean, target: WorkStatus) => {
  if (closed || target === 'in_progress' || target === 'done' || target === 'cancelled')
    return moveAction(closed, target)
  return null
}
const dateLabels: Partial<Record<WorkActionKind | 'plan', string>> = { start: 'Début réel', finish: 'Fin réelle' }

const moveTitle = (work: WorkDetail, target: WorkStatus) => {
  const closed = work.status === 'done' || work.status === 'cancelled'
  if (closed || target === 'in_progress' || target === 'done' || target === 'cancelled')
    return actionLabels[moveAction(closed, target)].title
  return 'Déplacer vers « ' + workStatusLabels[target] + ' »'
}

export const WorkMoveEditor = Html.component({
  name: 'WorkMoveEditor',
  props: Schema.Struct({ id: Schema.String, target: WorkStatus, today: Schema.String }),
  model: Schema.Struct({ date: Schema.String, comment: Schema.String, error: Schema.String }),
  message: MoveMessage,
  events: EditorEvents,
  queries: { work: { query: TechnicalWork, args: ({ props }) => ({ params: { id: props.id } }) } },
})
  .make({
    init: ({ props }) => ({ date: props.today, comment: '', error: '' }),
    update: {
      ChangedDate: ($, { date }) => $.evolve({ date }),
      ChangedComment: ($, { comment }) => $.evolve({ comment }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const work = AsyncResult.getOrElse($.queries.work, () => null)
        const { target, id } = $.props
        if (!work || !workDestinations(work).includes(target)) return $
        const closed = work.status === 'done' || work.status === 'cancelled'
        const result = Command.match({
          onSuccess: () => MoveMessage.Succeeded(),
          onFailure: failure(MoveMessage.Failed),
        })
        if (closed || target === 'in_progress' || target === 'done' || target === 'cancelled') {
          const action = moveAction(closed, target)
          const dated = action === 'start' || action === 'finish'
          return $.evolve({ error: '' }).run(
            TechnicalActWork.make({
              params: { id },
              payload: { action, date: dated ? $.model.date : null, comment: $.model.comment },
            }).pipe(result),
          )
        }
        return $.evolve({ error: '' }).run(
          TechnicalUpdateWork.make({
            params: { id },
            payload: {
              title: work.title,
              priority: work.priority,
              description: work.description,
              locations: work.locations.map(location => location.ref),
              supplier_ids: work.suppliers.map(supplier => supplier.id),
              planned_start: target === 'planned' ? $.model.date : null,
              planned_end: work.planned_end,
            },
          }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Chantier déplacé.' })),
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $,
    },
    view: (h, model) => {
      const { target, today } = h.props
      const work = AsyncResult.getOrElse(h.queries.work, () => null)
      const valid = work !== null && workDestinations(work).includes(target)
      const closed = work?.status === 'done' || work?.status === 'cancelled'
      const action = moveActionOf(closed, target)
      const dated = action === 'start' || action === 'finish' || target === 'planned'
      const content = () => {
        if (!work) return [Loading(h, { error: resultError(h.queries.work), retry: MoveMessage.Retried() })]
        if (!valid)
          return [Text(h).children('Le statut de ce chantier a changé. Fermez cette fenêtre et actualisez le tableau.')]
        return [
          dated
            ? TextField(h, {
                key: 'date',
                label: dateLabels[action ?? 'plan'] ?? 'Début prévu',
                type: 'date',
                required: true,
                ...(action ? { max: today } : {}),
                value: model.date,
                onUpdate: date => MoveMessage.ChangedDate({ date }),
              })
            : null,
          target === 'to_plan' && !action
            ? Text(h).children('La date de début prévue sera retirée. La date de fin prévue est conservée.')
            : null,
          action === 'finish' && work.issues.some(issue => issue.status === 'open')
            ? Banner(h, 'info', 'Les signalements ouverts liés à ce chantier seront marqués résolus.')
            : null,
          action
            ? TextAreaField(h, {
                key: 'comment',
                label: 'Commentaire pour le journal',
                optional: true,
                maxLength: 2000,
                value: model.comment,
                onUpdate: comment => MoveMessage.ChangedComment({ comment }),
              })
            : null,
        ]
      }
      return EditorDialog(h, {
        open: true,
        title: work ? moveTitle(work, target) : 'Déplacer le chantier',
        ...(work ? { description: work.title } : {}),
        submitLabel: action ? actionLabels[action].label : 'Confirmer le déplacement',
        cancelLabel: 'Retour',
        busy: h.isRunning(TechnicalActWork) || h.isRunning(TechnicalUpdateWork),
        disabled: !valid || (dated && !model.date),
        error: model.error,
        onClose: MoveMessage.RequestedClose(),
        onSubmit: MoveMessage.Submitted(),
        children: content(),
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(TechnicalWork.layer, TechnicalActWork.layer, TechnicalUpdateWork.layer)))
