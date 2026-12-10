import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { Command, Component, UiSchema } from 'effect/ui'

import { Text } from '../../components/Text.ts'
import { errorMessage } from '../../effect/errors.ts'
import { monthLast } from '../../../src/domain/rules.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { SelectField, TextField } from '../../components/Fields.ts'
import { Meter, MeterKind, Reading } from '../../../src/domain/meters.ts'
import { dateLabel, decimalText, numberLabel, parseDecimal } from '../../lib/format.ts'
import { MetersCorrect, MetersCreate, MetersRecord, MetersUpdate } from '../../api/meters.ts'

export const kindLabels: Record<MeterKind, string> = { water: 'Eau', electricity: 'Électricité', gas: 'Gaz' }
export const unitLabel = (unit: string) => (unit === 'm3' ? 'm³' : 'kWh')
export const indexLabel = (value: number, unit: string) => `${numberLabel(value, 20)} ${unitLabel(unit)}`

const Unit = Schema.Literals(['m3', 'kWh'])

export const EditorEvents = UiSchema.TaggedEnum({ Closed: {}, Saved: { message: Schema.String } })

const MeterEditorMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  UpdatedLocation: { value: Schema.String },
  UpdatedReference: { value: Schema.String },
  UpdatedKind: { kind: MeterKind },
  UpdatedUnit: { unit: Unit },
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
})

export const MeterEditor = Html.component({
  name: 'MeterEditor',
  props: Schema.Struct({ meter: Schema.NullOr(Meter) }),
  model: Schema.Struct({
    name: Schema.String,
    location: Schema.String,
    reference: Schema.String,
    kind: MeterKind,
    unit: Unit,
    error: Schema.String,
  }),
  message: MeterEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { meter } }) => {
      return {
        name: meter?.name ?? '',
        location: meter?.location ?? '',
        reference: meter?.reference ?? '',
        kind: meter?.kind ?? 'electricity',
        unit: meter?.unit ?? 'kWh',
        error: '',
      }
    },
    update: {
      UpdatedName: ($, { value }) => $.evolve({ name: value }),
      UpdatedLocation: ($, { value }) => $.evolve({ location: value }),
      UpdatedReference: ($, { value }) => $.evolve({ reference: value }),
      UpdatedKind: ($, { kind }) => $.evolve({ kind, unit: kind === 'electricity' ? 'kWh' : 'm3' }),
      UpdatedUnit: ($, { unit }) => $.evolve({ unit }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { name, location, reference, kind, unit } = $.model
        const payload = { name, location, reference, kind, unit }
        const meter = $.props.meter
        const result = Command.match({
          onSuccess: () => MeterEditorMessage.Succeeded(),
          onFailure: (error: unknown) => MeterEditorMessage.Failed({ error: errorMessage(error) }),
        })
        return $.evolve({ error: '' }).run(
          meter
            ? MetersUpdate.make({ params: { id: meter.id }, payload }).pipe(result)
            : MetersCreate.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.meter ? 'Compteur modifié.' : 'Compteur ajouté.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { meter } = h.props
      const locked = Boolean(meter?.latest_date)
      return EditorDialog(h, {
        open: true,
        title: meter ? 'Modifier le compteur' : 'Ajouter un compteur des communs',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(MetersCreate) || h.isRunning(MetersUpdate),
        error: model.error,
        onClose: MeterEditorMessage.RequestedClose(),
        onSubmit: MeterEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom du compteur',
            value: model.name,
            required: true,
            autoFocus: true,
            placeholder: 'Électricité des communs — Bâtiment A',
            onUpdate: value => MeterEditorMessage.UpdatedName({ value }),
          }),
          TextField(h, {
            key: 'location',
            label: 'Emplacement',
            value: model.location,
            required: true,
            placeholder: 'Local technique, sous-sol…',
            onUpdate: value => MeterEditorMessage.UpdatedLocation({ value }),
          }),
          TextField(h, {
            key: 'reference',
            label: 'Référence ou numéro du compteur',
            optional: true,
            value: model.reference,
            onUpdate: value => MeterEditorMessage.UpdatedReference({ value }),
          }),
          locked
            ? Text(h, { tone: 'muted' }).children(
                `${kindLabels[model.kind]} · ${unitLabel(model.unit)}. L’énergie et l’unité ne peuvent plus changer après un premier relevé.`,
              )
            : SelectField(h, {
                key: 'kind',
                label: 'Énergie ou fluide',
                value: model.kind,
                options: MeterKind.literals.map(kind => ({ value: kind, label: kindLabels[kind] })),
                onUpdate: kind => MeterEditorMessage.UpdatedKind({ kind: kind || 'electricity' }),
              }),
          !locked && model.kind === 'gas'
            ? SelectField(h, {
                key: 'unit',
                label: 'Unité affichée sur le compteur',
                value: model.unit,
                options: [
                  { value: 'm3' as const, label: 'm³' },
                  { value: 'kWh' as const, label: 'kWh' },
                ],
                onUpdate: unit => MeterEditorMessage.UpdatedUnit({ unit: unit || 'm3' }),
              })
            : null,
          !locked && model.kind !== 'gas' ? Text(h).children(`Unité : ${unitLabel(model.unit)}`) : null,
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(MetersCreate.layer, MetersUpdate.layer)))

const ReadingEditorMessage = UiSchema.TaggedEnum({
  UpdatedDate: { value: Schema.String },
  UpdatedValue: { value: Schema.String },
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
})

const defaultDay = (today: string, month: string | null) => {
  if (!month || month >= today.slice(0, 7)) return today
  return monthLast(month + '-01')
}

export const ReadingEditor = Html.component({
  name: 'ReadingEditor',
  props: Schema.Struct({
    meter: Meter,
    reading: Schema.NullOr(Reading),
    month: Schema.NullOr(Schema.String),
    today: Schema.String,
  }),
  model: Schema.Struct({ date: Schema.String, value: Schema.String, error: Schema.String }),
  message: ReadingEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props }) => {
      return {
        date: props.reading?.observed_on ?? defaultDay(props.today, props.month),
        value: props.reading ? decimalText(props.reading.value) : '',
        error: '',
      }
    },
    update: {
      UpdatedDate: ($, { value }) => $.evolve({ date: value }),
      UpdatedValue: ($, { value }) => $.evolve({ value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const value = parseDecimal($.model.value)
        if (value === null || value < 0 || !$.model.date) return $.model
        const payload = { observed_on: $.model.date, value }
        const { meter, reading } = $.props
        const result = Command.match({
          onSuccess: () => ReadingEditorMessage.Succeeded(),
          onFailure: (error: unknown) => ReadingEditorMessage.Failed({ error: errorMessage(error) }),
        })
        return $.evolve({ error: '' }).run(
          reading
            ? MetersCorrect.make({ params: { id: meter.id, readingId: reading.id }, payload }).pipe(result)
            : MetersRecord.make({ params: { id: meter.id }, payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        return $.emit(EditorEvents.Saved({ message: $.props.reading ? 'Relevé corrigé.' : 'Relevé enregistré.' }))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { meter, reading, today } = h.props
      const parsed = parseDecimal(model.value)
      const valid = parsed !== null && parsed >= 0 && parsed <= 1e12
      return EditorDialog(h, {
        open: true,
        title: reading ? 'Corriger le relevé' : 'Saisir un relevé',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(MetersRecord) || h.isRunning(MetersCorrect),
        disabled: !valid || !model.date,
        error: model.error,
        onClose: ReadingEditorMessage.RequestedClose(),
        onSubmit: ReadingEditorMessage.Submitted(),
        children: [
          Text(h).children(`${meter.name} · ${meter.location}`),
          TextField(h, {
            key: 'date',
            label: 'Date de constat',
            type: 'date',
            max: today,
            required: true,
            value: model.date,
            onUpdate: value => ReadingEditorMessage.UpdatedDate({ value }),
          }),
          TextField(h, {
            key: 'value',
            label: `Index du compteur (${unitLabel(meter.unit)})`,
            inputMode: 'decimal',
            required: true,
            autoFocus: true,
            placeholder: 'Ex. 12345,67',
            value: model.value,
            description: 'Recopiez l’index total affiché sur le compteur. Il ne s’agit pas de la consommation du mois.',
            error:
              model.value && !valid
                ? 'Saisissez un index positif ou nul, avec une virgule ou un point pour les décimales.'
                : undefined,
            onUpdate: value => ReadingEditorMessage.UpdatedValue({ value }),
          }),
          !reading && meter.latest_value !== null
            ? Text(h).children(
                `Dernier index : ${indexLabel(meter.latest_value, meter.unit)} le ${dateLabel(meter.latest_date ?? '')}.`,
              )
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(MetersRecord.layer, MetersCorrect.layer)))
