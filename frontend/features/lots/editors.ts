import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Text } from '../../components/Text.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Loading } from '../../components/Feedback.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { Lot, LotProposal } from '../../../src/domain/lots.ts'
import { EditorEvents, savedOr } from '../../effect/editor.ts'
import { parisDate, parisTime } from '../../../src/domain/rules.ts'
import { BuildingsCreate, BuildingsList } from '../../api/buildings.ts'
import { Inspection, Notice, Stay } from '../../../src/domain/stays.ts'
import { StaysAction, StaysCreate, StaysUpdate } from '../../api/stays.ts'
import { InspectionsCreate, InspectionsUpdate } from '../../api/inspections.ts'
import { NoticesCreate, NoticesUpdate, NoticesWithdraw } from '../../api/notices.ts'
import { IntegerField, SelectField, TextAreaField, TextField } from '../../components/Fields.ts'
import { LotsArchive, LotsCreate, LotsUpdate, LotsPrepare, LotsUsualType, LotsForgetTypes } from '../../api/lots.ts'

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const RetryBuildings = refetch('lots/RetryBuildings', BuildingsList)

const BuildingEditorMessage = UiSchema.TaggedEnum({ ...Common, UpdatedName: { value: Schema.String }, Retried: {} })

export const BuildingEditor = Html.component({
  name: 'BuildingEditor',
  props: Schema.Struct({}),
  model: Schema.Struct({ name: Schema.String, error: Schema.String }),
  message: BuildingEditorMessage,
  events: EditorEvents,
  queries: { buildings: { query: BuildingsList, args: () => ({}) } },
})
  .make({
    init: () => ({ name: '', error: '' }),
    update: {
      UpdatedName: ($, { value }) => $.evolve({ name: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        return $.evolve({ error: '' }).run(
          BuildingsCreate.make({ payload: { name: $.model.name } }).pipe(
            savedOr(
              () => BuildingEditorMessage.Succeeded(),
              error => BuildingEditorMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.evolve({ name: '' }).emit(EditorEvents.Saved({ message: 'Bâtiment ajouté.' })),
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $.run(RetryBuildings.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: 'Bâtiments de la résidence',
        submitLabel: 'Ajouter le bâtiment',
        busy: h.isRunning(BuildingsCreate),
        error: model.error,
        onClose: BuildingEditorMessage.RequestedClose(),
        onSubmit: BuildingEditorMessage.Submitted(),
        children: [
          AsyncResult.match(h.queries.buildings, {
            onInitial: () => Loading(h, { error: '', retry: BuildingEditorMessage.Retried() }),
            onFailure: () => {
              return Loading(h, { error: resultError(h.queries.buildings), retry: BuildingEditorMessage.Retried() })
            },
            onSuccess: ({ value }) => {
              return value.length
                ? List(h, {
                    label: 'Bâtiments',
                    dividers: true,
                    children: value.map(building => {
                      return ListItem(h, { key: building.id, label: building.name, dividers: true })
                    }),
                  })
                : Text(h).children('Créez un bâtiment avant d’ajouter des lots à la résidence.')
            },
          }),
          TextField(h, {
            key: 'name',
            label: 'Nom du nouveau bâtiment',
            value: model.name,
            required: true,
            autoFocus: true,
            onUpdate: value => BuildingEditorMessage.UpdatedName({ value }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(BuildingsList.layer), Component.provide(BuildingsCreate.layer))

const LotField = Schema.Literals(['number', 'floor', 'type', 'building_id'])
const LotEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  Submitted: { draft: Schema.Boolean },
  Prepared: {},
  RequestedForget: {},
  Forgotten: {},
  OnlyBuilding: { id: Schema.String },
  Updated: { field: LotField, value: Schema.String },
  Retried: {},
})

export const LotEditor = Html.component({
  name: 'LotEditor',
  props: Schema.Struct({ lot: Schema.NullOr(Lot), draft: Schema.optionalKey(LotProposal) }),
  model: Schema.Struct({
    number: Schema.String,
    floor: Schema.String,
    type: Schema.String,
    forgotten: Schema.Boolean,
    building_id: Schema.String,
    error: Schema.String,
  }),
  message: LotEditorMessage,
  events: EditorEvents,
  queries: {
    buildings: {
      query: BuildingsList,
      args: () => ({}),
      onChange: result => {
        const buildings = AsyncResult.getOrElse(result, () => [])
        return buildings.length === 1 && buildings[0]
          ? LotEditorMessage.OnlyBuilding({ id: buildings[0].id })
          : undefined
      },
    },
    usualType: {
      query: LotsUsualType,
      args: ({ props, model }) => (!props.lot && model.building_id ? { params: { id: model.building_id } } : undefined),
    },
  },
})
  .make({
    init: ({ props }) => {
      const lot = props.lot ?? props.draft
      return {
        number: lot?.number ?? '',
        floor: lot?.floor ?? '',
        type: lot?.type ?? '',
        forgotten: false,
        building_id: lot?.building_id ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      RequestedForget: $ => {
        return $.evolve({ error: '' }).run(
          LotsForgetTypes.make({}).pipe(
            savedOr(
              () => LotEditorMessage.Forgotten(),
              error => LotEditorMessage.Failed({ error }),
            ),
          ),
        )
      },
      Forgotten: $ => $.evolve({ forgotten: true }),
      OnlyBuilding: ($, { id }) => ($.model.building_id ? $ : $.evolve({ building_id: id })),
      Prepared: $ => {
        return $.emit(EditorEvents.Saved({ message: 'Brouillon enregistré. Vérifiez-le avant de créer le lot.' }))
      },
      Submitted: ($, { draft }) => {
        const buildings = AsyncResult.getOrElse($.queries.buildings, () => [])
        const building_id = $.model.building_id || (buildings.length === 1 ? (buildings[0]?.id ?? '') : '')
        const { number, floor, type } = $.model
        const payload = { number, floor, type, building_id }
        const lot = $.props.lot
        if (!lot && (draft || $.props.draft)) {
          const replaces = $.props.draft ? { replaces: $.props.draft.id } : {}
          return $.evolve({ error: '' }).run(
            LotsPrepare.make({ payload: { ...payload, ...replaces } }).pipe(
              savedOr(
                () => LotEditorMessage.Prepared(),
                error => LotEditorMessage.Failed({ error }),
              ),
            ),
          )
        }
        const result = savedOr(
          () => LotEditorMessage.Succeeded(),
          error => LotEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          lot
            ? LotsUpdate.make({ params: { id: lot.id }, payload }).pipe(result)
            : LotsCreate.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.lot ? 'Lot modifié.' : 'Lot ajouté.' })),
      Failed: ($, { error }) => $.evolve({ error }),
      Retried: $ => $.run(RetryBuildings.make().pipe(Command.asNoop)),
    },
    view: (h, model) => {
      const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
      const selected = model.building_id || (buildings.length === 1 ? (buildings[0]?.id ?? '') : '')
      const title = h.props.lot ? 'Modifier le lot' : 'Ajouter un lot'
      const busy = h.isRunning(LotsCreate) || h.isRunning(LotsUpdate) || h.isRunning(LotsPrepare)
      const suggestion = AsyncResult.getOrElse(h.queries.usualType, () => null)
      return EditorDialog(h, {
        open: true,
        title: h.props.draft ? 'Modifier le brouillon' : title,
        submitLabel: h.props.draft ? 'Mettre à jour le brouillon' : 'Enregistrer',
        busy,
        disabled: !selected,
        error: model.error,
        onClose: LotEditorMessage.RequestedClose(),
        onSubmit: LotEditorMessage.Submitted({ draft: !!h.props.draft }),
        children: [
          TextField(h, {
            key: 'number',
            label: 'Numéro du lot',
            value: model.number,
            required: true,
            autoFocus: true,
            onUpdate: value => LotEditorMessage.Updated({ field: 'number', value }),
          }),
          AsyncResult.match(h.queries.buildings, {
            onInitial: () => Loading(h, { error: '', retry: LotEditorMessage.Retried() }),
            onFailure: () => {
              return Loading(h, { error: resultError(h.queries.buildings), retry: LotEditorMessage.Retried() })
            },
            onSuccess: () => {
              return SelectField(h, {
                key: 'building',
                label: 'Bâtiment',
                value: selected,
                required: true,
                placeholder: 'Choisir un bâtiment',
                options: buildings.map(building => ({ value: building.id, label: building.name })),
                onUpdate: value => LotEditorMessage.Updated({ field: 'building_id', value }),
              })
            },
          }),
          TextField(h, {
            key: 'floor',
            label: 'Étage',
            optional: true,
            value: model.floor,
            onUpdate: value => LotEditorMessage.Updated({ field: 'floor', value }),
          }),
          TextField(h, {
            key: 'type',
            label: 'Type de logement',
            optional: true,
            placeholder: 'Studio, T1…',
            value: model.type,
            onUpdate: value => LotEditorMessage.Updated({ field: 'type', value }),
          }),
          model.forgotten
            ? Text(h).children('Types habituels oubliés pour tous les bâtiments de cette résidence.')
            : null,
          !model.forgotten && !model.type && suggestion
            ? Text(h).children(
                'Vos trois derniers lots dans ce bâtiment sont de type ' + suggestion + '. ',
                ActionButton(h, {
                  label: 'Reprendre ce type',
                  variant: 'link',
                  onPress: LotEditorMessage.Updated({ field: 'type', value: suggestion }),
                }),
                ActionButton(h, {
                  label: 'Oublier les types habituels de cette résidence',
                  variant: 'link',
                  disabled: h.isRunning(LotsForgetTypes),
                  onPress: LotEditorMessage.RequestedForget(),
                }),
              )
            : null,
          !h.props.draft && !h.props.lot
            ? ActionButton(h, {
                label: 'Garder en brouillon',
                disabled: busy || !selected || !model.number.trim(),
                onPress: LotEditorMessage.Submitted({ draft: true }),
              })
            : null,
        ],
      })
    },
  })
  .pipe(
    Component.provide(LotsPrepare.layer),
    Component.provide(LotsForgetTypes.layer),
    Component.provide(LotsUsualType.layer),
    Component.provide(BuildingsList.layer),
    Component.provide(LotsCreate.layer),
    Component.provide(LotsUpdate.layer),
  )

const StayField = Schema.Literals(['first_name', 'last_name', 'planned_start', 'planned_end'])
const StayEditorMessage = UiSchema.TaggedEnum({ ...Common, Updated: { field: StayField, value: Schema.String } })

export const StayEditor = Html.component({
  name: 'StayEditor',
  props: Schema.Struct({ lotId: Schema.String, stay: Schema.NullOr(Stay), today: Schema.String }),
  model: Schema.Struct({
    first_name: Schema.String,
    last_name: Schema.String,
    planned_start: Schema.String,
    planned_end: Schema.String,
    error: Schema.String,
  }),
  message: StayEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { stay, today } }) => {
      return {
        first_name: stay?.first_name ?? '',
        last_name: stay?.last_name ?? '',
        planned_start: stay?.planned_start ?? today,
        planned_end: stay?.planned_end ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { first_name, last_name, planned_start, planned_end } = $.model
        const payload = { first_name, last_name, planned_start, planned_end: planned_end || null }
        const { stay, lotId } = $.props
        const result = savedOr(
          () => StayEditorMessage.Succeeded(),
          error => StayEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          stay
            ? StaysUpdate.make({ params: { id: stay.id }, payload }).pipe(result)
            : StaysCreate.make({ params: { id: lotId }, payload }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.stay ? 'Séjour corrigé.' : 'Occupation prévue.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: h.props.stay ? 'Corriger le séjour' : 'Prévoir une occupation',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(StaysCreate) || h.isRunning(StaysUpdate),
        error: model.error,
        onClose: StayEditorMessage.RequestedClose(),
        onSubmit: StayEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'first',
            label: 'Prénom du résident',
            value: model.first_name,
            required: true,
            autoFocus: true,
            onUpdate: value => StayEditorMessage.Updated({ field: 'first_name', value }),
          }),
          TextField(h, {
            key: 'last',
            label: 'Nom du résident',
            value: model.last_name,
            required: true,
            onUpdate: value => StayEditorMessage.Updated({ field: 'last_name', value }),
          }),
          TextField(h, {
            key: 'start',
            label: 'Entrée prévue',
            type: 'date',
            value: model.planned_start,
            required: true,
            onUpdate: value => StayEditorMessage.Updated({ field: 'planned_start', value }),
          }),
          TextField(h, {
            key: 'end',
            label: 'Départ prévu',
            type: 'date',
            optional: true,
            value: model.planned_end,
            onUpdate: value => StayEditorMessage.Updated({ field: 'planned_end', value }),
          }),
          Text(h, { tone: 'muted' }).children(
            'L’entrée et la sortie réelles seront confirmées séparément. Un préavis actif porte la date de départ prévue.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(StaysCreate.layer), Component.provide(StaysUpdate.layer))

const StayActionKind = Schema.Literals(['entry', 'exit', 'cancel'])
const stayActionTitles = {
  entry: 'Confirmer ou corriger l’entrée réelle',
  exit: 'Confirmer ou corriger la sortie réelle',
  cancel: 'Annuler ce séjour',
} as const
const stayActionMessages = { entry: 'Entrée enregistrée.', exit: 'Sortie enregistrée.', cancel: 'Séjour annulé.' }
const StayActionMessage = UiSchema.TaggedEnum({ ...Common, UpdatedDate: { value: Schema.String } })

export const StayActionEditor = Html.component({
  name: 'StayActionEditor',
  props: Schema.Struct({ stay: Stay, action: StayActionKind, today: Schema.String }),
  model: Schema.Struct({ date: Schema.String, error: Schema.String }),
  message: StayActionMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { stay, action, today } }) => {
      return { date: (action === 'entry' ? stay.actual_start : stay.actual_end) ?? today, error: '' }
    },
    update: {
      UpdatedDate: ($, { value }) => $.evolve({ date: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { stay, action } = $.props
        return $.evolve({ error: '' }).run(
          StaysAction.make({ params: { id: stay.id }, payload: { action, date: $.model.date } }).pipe(
            savedOr(
              () => StayActionMessage.Succeeded(),
              error => StayActionMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: stayActionMessages[$.props.action] })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { stay, action, today } = h.props
      return EditorDialog(h, {
        open: true,
        title: stayActionTitles[action],
        submitLabel: action === 'cancel' ? 'Annuler le séjour' : 'Confirmer',
        danger: action === 'cancel',
        busy: h.isRunning(StaysAction),
        error: model.error,
        onClose: StayActionMessage.RequestedClose(),
        onSubmit: StayActionMessage.Submitted(),
        children: [
          Text(h).children(`${stay.first_name} ${stay.last_name}`),
          action === 'cancel'
            ? Text(h).children(
                'Les rendez-vous seront annulés et le préavis retiré. Le séjour restera dans l’historique.',
              )
            : TextField(h, {
                key: 'date',
                label: 'Date réelle',
                type: 'date',
                max: today,
                required: true,
                value: model.date,
                onUpdate: value => StayActionMessage.UpdatedDate({ value }),
              }),
        ],
      })
    },
  })
  .pipe(Component.provide(StaysAction.layer))

const NoticeField = Schema.Literals(['received_on', 'departure_on', 'comment'])
const NoticeEditorMessage = UiSchema.TaggedEnum({ ...Common, Updated: { field: NoticeField, value: Schema.String } })

export const NoticeEditor = Html.component({
  name: 'NoticeEditor',
  props: Schema.Struct({ stayId: Schema.String, notice: Schema.NullOr(Notice), today: Schema.String }),
  model: Schema.Struct({
    received_on: Schema.String,
    departure_on: Schema.String,
    comment: Schema.String,
    error: Schema.String,
  }),
  message: NoticeEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { notice, today } }) => {
      return {
        received_on: notice?.received_on ?? today,
        departure_on: notice?.departure_on ?? '',
        comment: notice?.comment ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { received_on, departure_on, comment } = $.model
        const payload = { received_on, departure_on, comment }
        const { notice, stayId } = $.props
        const result = savedOr(
          () => NoticeEditorMessage.Succeeded(),
          error => NoticeEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          notice
            ? NoticesUpdate.make({ params: { id: notice.id }, payload }).pipe(result)
            : NoticesCreate.make({ params: { id: stayId }, payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        return $.emit(EditorEvents.Saved({ message: $.props.notice ? 'Préavis corrigé.' : 'Préavis enregistré.' }))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: h.props.notice ? 'Corriger le préavis' : 'Enregistrer un préavis',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(NoticesCreate) || h.isRunning(NoticesUpdate),
        error: model.error,
        onClose: NoticeEditorMessage.RequestedClose(),
        onSubmit: NoticeEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'received',
            label: 'Réception du préavis',
            type: 'date',
            max: h.props.today,
            required: true,
            value: model.received_on,
            onUpdate: value => NoticeEditorMessage.Updated({ field: 'received_on', value }),
          }),
          TextField(h, {
            key: 'departure',
            label: 'Départ prévu',
            type: 'date',
            required: true,
            value: model.departure_on,
            onUpdate: value => NoticeEditorMessage.Updated({ field: 'departure_on', value }),
          }),
          TextAreaField(h, {
            key: 'comment',
            label: 'Commentaire',
            optional: true,
            maxLength: 2000,
            value: model.comment,
            onUpdate: value => NoticeEditorMessage.Updated({ field: 'comment', value }),
          }),
          Text(h, { tone: 'muted' }).children(
            'Cette date remplace le départ prévu du séjour. Aucun délai n’est calculé automatiquement.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(NoticesCreate.layer), Component.provide(NoticesUpdate.layer))

const InspectionKind = Schema.Literals(['entry', 'exit'])
const InspectionStatus = Schema.Literals(['planned', 'done', 'cancelled'])
const InspectionField = Schema.Literals(['local_start', 'duration', 'completed_on', 'comment'])
const InspectionEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: InspectionField, value: Schema.String },
  UpdatedKind: { kind: InspectionKind },
  UpdatedStatus: { status: InspectionStatus },
})

export const InspectionEditor = Html.component({
  name: 'InspectionEditor',
  props: Schema.Struct({ stayId: Schema.String, inspection: Schema.NullOr(Inspection), today: Schema.String }),
  model: Schema.Struct({
    kind: InspectionKind,
    local_start: Schema.String,
    duration: Schema.String,
    status: InspectionStatus,
    completed_on: Schema.String,
    comment: Schema.String,
    error: Schema.String,
  }),
  message: InspectionEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { inspection, today } }) => {
      return {
        kind: inspection?.kind ?? 'entry',
        local_start: inspection
          ? `${parisDate(inspection.starts_at)}T${parisTime(inspection.starts_at)}`
          : today + 'T10:00',
        duration: String(inspection?.duration ?? 30),
        status: inspection?.status ?? 'planned',
        completed_on: inspection?.completed_on ?? today,
        comment: inspection?.comment ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      UpdatedKind: ($, { kind }) => $.evolve({ kind }),
      UpdatedStatus: ($, { status }) => $.evolve({ status }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { kind, local_start, duration, status, completed_on, comment } = $.model
        const payload = {
          kind,
          local_start,
          duration: Number(duration),
          status,
          completed_on: status === 'done' ? completed_on : null,
          comment,
        }
        const { inspection, stayId } = $.props
        const result = savedOr(
          () => InspectionEditorMessage.Succeeded(),
          error => InspectionEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          inspection
            ? InspectionsUpdate.make({ params: { id: inspection.id }, payload }).pipe(result)
            : InspectionsCreate.make({ params: { id: stayId }, payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        const message = $.props.inspection ? 'État des lieux modifié.' : 'État des lieux planifié.'
        return $.emit(EditorEvents.Saved({ message }))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const duration = Number(model.duration)
      return EditorDialog(h, {
        open: true,
        title: h.props.inspection ? 'Modifier l’état des lieux' : 'Planifier un état des lieux',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(InspectionsCreate) || h.isRunning(InspectionsUpdate),
        disabled: !Number.isInteger(duration) || duration < 5 || duration > 480,
        error: model.error,
        onClose: InspectionEditorMessage.RequestedClose(),
        onSubmit: InspectionEditorMessage.Submitted(),
        children: [
          SelectField(h, {
            key: 'kind',
            label: 'Type',
            value: model.kind,
            options: [
              { value: 'entry' as const, label: 'Entrée' },
              { value: 'exit' as const, label: 'Sortie' },
            ],
            onUpdate: kind => InspectionEditorMessage.UpdatedKind({ kind: kind || 'entry' }),
          }),
          TextField(h, {
            key: 'start',
            label: 'Rendez-vous · heure de Paris',
            type: 'datetime-local',
            required: true,
            value: model.local_start,
            onUpdate: value => InspectionEditorMessage.Updated({ field: 'local_start', value }),
          }),
          IntegerField(h, {
            key: 'duration',
            label: 'Durée (min)',
            min: 5,
            max: 480,
            required: true,
            value: model.duration,
            onUpdate: value => InspectionEditorMessage.Updated({ field: 'duration', value }),
          }),
          SelectField(h, {
            key: 'status',
            label: 'État du rendez-vous',
            value: model.status,
            options: [
              { value: 'planned' as const, label: 'Prévu' },
              { value: 'done' as const, label: 'Réalisé' },
              { value: 'cancelled' as const, label: 'Annulé' },
            ],
            onUpdate: status => InspectionEditorMessage.UpdatedStatus({ status: status || 'planned' }),
          }),
          model.status === 'done'
            ? TextField(h, {
                key: 'completed',
                label: 'Date de réalisation',
                type: 'date',
                max: h.props.today,
                required: true,
                value: model.completed_on,
                onUpdate: value => InspectionEditorMessage.Updated({ field: 'completed_on', value }),
              })
            : null,
          TextAreaField(h, {
            key: 'comment',
            label: 'Commentaire',
            optional: true,
            maxLength: 2000,
            value: model.comment,
            onUpdate: value => InspectionEditorMessage.Updated({ field: 'comment', value }),
          }),
          Text(h, { tone: 'muted' }).children(
            'La réalisation du rendez-vous ne confirme pas automatiquement le mouvement du résident.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(InspectionsCreate.layer), Component.provide(InspectionsUpdate.layer))

const ConfirmMessage = UiSchema.TaggedEnum(Common)

export const ArchiveEditor = Html.component({
  name: 'ArchiveEditor',
  props: Schema.Struct({ lot: Lot }),
  model: Schema.Struct({ error: Schema.String }),
  message: ConfirmMessage,
  events: EditorEvents,
})
  .make({
    init: () => ({ error: '' }),
    update: {
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { lot } = $.props
        return $.evolve({ error: '' }).run(
          LotsArchive.make({ params: { id: lot.id }, payload: { archived: !lot.archived } }).pipe(
            savedOr(
              () => ConfirmMessage.Succeeded(),
              error => ConfirmMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.lot.archived ? 'Lot restauré.' : 'Lot archivé.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const archived = Boolean(h.props.lot.archived)
      return EditorDialog(h, {
        open: true,
        title: archived ? 'Restaurer le lot' : 'Archiver le lot',
        submitLabel: archived ? 'Restaurer' : 'Archiver',
        busy: h.isRunning(LotsArchive),
        error: model.error,
        onClose: ConfirmMessage.RequestedClose(),
        onSubmit: ConfirmMessage.Submitted(),
        children: [
          Text(h).children(
            'L’historique sera conservé. Un lot avec un séjour en cours ou prévu ne peut pas être archivé.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(LotsArchive.layer))

export const WithdrawEditor = Html.component({
  name: 'WithdrawEditor',
  props: Schema.Struct({ notice: Notice }),
  model: Schema.Struct({ error: Schema.String }),
  message: ConfirmMessage,
  events: EditorEvents,
})
  .make({
    init: () => ({ error: '' }),
    update: {
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        return $.evolve({ error: '' }).run(
          NoticesWithdraw.make({ params: { id: $.props.notice.id } }).pipe(
            savedOr(
              () => ConfirmMessage.Succeeded(),
              error => ConfirmMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Préavis retiré.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: 'Retirer le préavis',
        submitLabel: 'Retirer le préavis',
        danger: true,
        busy: h.isRunning(NoticesWithdraw),
        error: model.error,
        onClose: ConfirmMessage.RequestedClose(),
        onSubmit: ConfirmMessage.Submitted(),
        children: [
          Text(h).children(
            'Le départ prévu avant ce préavis sera rétabli, si cela ne crée pas de conflit avec un autre séjour. ' +
              'Le retrait restera dans l’historique.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(NoticesWithdraw.layer))
