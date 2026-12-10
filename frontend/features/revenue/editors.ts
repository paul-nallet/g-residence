import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { Component, UiSchema } from 'effect/ui'

import { Text } from '../../components/Text.ts'
import { Banner } from '../../components/Feedback.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { EditorEvents, savedOr } from '../../effect/editor.ts'
import { hstack } from '../../../styled-system/patterns/index.js'
import { SelectField, TextField } from '../../components/Fields.ts'
import { centsText, euroLabel, monthLabel, monthYearLabel, parseCents } from '../../lib/format.ts'
import { RevenueCorrect, RevenueCreate, RevenueRecord, RevenueUpdate } from '../../api/revenue.ts'
import {
  DEFAULT_VAT_RATE,
  RevenueEntry,
  RevenueSource,
  vatBreakdown,
  vatLabel,
  VatMode,
  VatRate,
  vatRates,
} from '../../../src/domain/revenue.ts'

export const amountLabel = (cents: number, mode: VatMode | null) => euroLabel(cents) + (mode === 'ht' ? ' HT' : ' TTC')

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const SourceEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  UpdatedName: { value: Schema.String },
  UpdatedDescription: { value: Schema.String },
  UpdatedMode: { mode: VatMode },
  UpdatedRate: { rate: VatRate },
})

const rateOptions = vatRates.map(rate => ({ value: String(rate), label: vatLabel('ttc', rate).slice(4) }))

export const SourceEditor = Html.component({
  name: 'SourceEditor',
  props: Schema.Struct({ source: Schema.NullOr(RevenueSource) }),
  model: Schema.Struct({
    name: Schema.String,
    description: Schema.String,
    mode: VatMode,
    rate: VatRate,
    error: Schema.String,
  }),
  message: SourceEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { source } }) => {
      return {
        name: source?.name ?? '',
        description: source?.description ?? '',
        mode: source?.vat_mode ?? 'ttc',
        rate: vatRates.find(rate => rate === source?.vat_rate) ?? DEFAULT_VAT_RATE,
        error: '',
      }
    },
    update: {
      UpdatedName: ($, { value }) => $.evolve({ name: value }),
      UpdatedDescription: ($, { value }) => $.evolve({ description: value }),
      UpdatedMode: ($, { mode }) => $.evolve({ mode }),
      UpdatedRate: ($, { rate }) => $.evolve({ rate }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { name, description, mode, rate } = $.model
        const payload = { name, description, vat_mode: mode, vat_rate: mode === 'ttc' ? rate : null }
        const source = $.props.source
        const result = savedOr(
          () => SourceEditorMessage.Succeeded(),
          error => SourceEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          source
            ? RevenueUpdate.make({ params: { id: source.id }, payload }).pipe(result)
            : RevenueCreate.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.source ? 'Source modifiée.' : 'Source ajoutée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: h.props.source ? 'Modifier la source' : 'Ajouter une source de prestation',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(RevenueCreate) || h.isRunning(RevenueUpdate),
        error: model.error,
        onClose: SourceEditorMessage.RequestedClose(),
        onSubmit: SourceEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom de la source',
            value: model.name,
            required: true,
            autoFocus: true,
            placeholder: 'Café, snacks, laverie, impressions…',
            onUpdate: value => SourceEditorMessage.UpdatedName({ value }),
          }),
          TextField(h, {
            key: 'description',
            label: 'Description',
            optional: true,
            value: model.description,
            onUpdate: value => SourceEditorMessage.UpdatedDescription({ value }),
          }),
          SelectField(h, {
            key: 'mode',
            label: 'Saisie des montants',
            value: model.mode,
            options: [
              { value: 'ttc' as const, label: 'TTC, avec taux de TVA' },
              { value: 'ht' as const, label: 'HT, sans taux' },
            ],
            onUpdate: mode => SourceEditorMessage.UpdatedMode({ mode: mode || 'ttc' }),
          }),
          model.mode === 'ttc'
            ? SelectField(h, {
                key: 'rate',
                label: 'Taux de TVA',
                value: String(model.rate),
                options: rateOptions,
                onUpdate: value => {
                  return SourceEditorMessage.UpdatedRate({
                    rate: vatRates.find(rate => String(rate) === value) ?? DEFAULT_VAT_RATE,
                  })
                },
              })
            : null,
          h.props.source
            ? Text(h, { tone: 'muted' }).children(
                'Les mois déjà saisis gardent leur nature et leur taux ; une correction reprend ceux-ci.',
              )
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(RevenueCreate.layer), Component.provide(RevenueUpdate.layer))

const EntryField = Schema.Literals(['year', 'month', 'amount', 'comment'])
const EntryEditorMessage = UiSchema.TaggedEnum({ ...Common, Updated: { field: EntryField, value: Schema.String } })
const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'))

export const EntryEditor = Html.component({
  name: 'EntryEditor',
  props: Schema.Struct({
    source: RevenueSource,
    entry: Schema.NullOr(RevenueEntry),
    period: Schema.String,
    today: Schema.String,
  }),
  model: Schema.Struct({
    year: Schema.String,
    month: Schema.String,
    amount: Schema.String,
    comment: Schema.String,
    error: Schema.String,
  }),
  message: EntryEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { entry, period, today } }) => {
      const current = today.slice(0, 7)
      const initial = entry?.period ?? (period > current ? current : period)
      return {
        year: initial.slice(0, 4),
        month: initial.slice(5, 7),
        amount: entry ? centsText(entry.amount_cents) : '',
        comment: entry?.comment ?? '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const cents = parseCents($.model.amount)
        if (cents === null) return $
        const { source, entry } = $.props
        const payload = { period: `${$.model.year}-${$.model.month}`, amount_cents: cents, comment: $.model.comment }
        const result = savedOr(
          () => EntryEditorMessage.Succeeded(),
          error => EntryEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          entry
            ? RevenueCorrect.make({ params: { id: source.id, entryId: entry.id }, payload }).pipe(result)
            : RevenueRecord.make({ params: { id: source.id }, payload }).pipe(result),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({ message: $.props.entry ? 'Saisie corrigée.' : 'Chiffre d’affaires enregistré.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { source, entry, today } = h.props
      const current = today.slice(0, 7)
      const cents = parseCents(model.amount)
      const future = `${model.year}-${model.month}` > current
      const years = Array.from({ length: 6 }, (_, index) => String(Number(current.slice(0, 4)) - index))
      if (!years.includes(model.year)) years.push(model.year)
      const breakdown = cents === null ? null : vatBreakdown(cents, 'ttc', source.vat_rate)
      return EditorDialog(h, {
        open: true,
        title: entry ? 'Corriger la saisie' : 'Saisir le chiffre d’affaires',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(RevenueRecord) || h.isRunning(RevenueCorrect),
        disabled: cents === null || future,
        error: model.error,
        onClose: EntryEditorMessage.RequestedClose(),
        onSubmit: EntryEditorMessage.Submitted(),
        children: [
          Text(h).children(source.name),
          h.div.class(hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
            SelectField(h, {
              key: 'month',
              label: 'Mois',
              value: model.month,
              options: months.map(value => ({ value, label: monthLabel(`2026-${value}`) })),
              onUpdate: value => EntryEditorMessage.Updated({ field: 'month', value }),
            }),
            SelectField(h, {
              key: 'year',
              label: 'Année',
              value: model.year,
              options: years.map(value => ({ value, label: value })),
              onUpdate: value => EntryEditorMessage.Updated({ field: 'year', value }),
            }),
          ),
          future ? Banner(h, 'error', 'Le mois saisi ne peut pas être dans le futur.') : null,
          TextField(h, {
            key: 'amount',
            label: `Chiffre d’affaires du mois (€ ${source.vat_mode === 'ht' ? 'HT' : 'TTC'})`,
            description: 'Saisie ' + vatLabel(source.vat_mode, source.vat_rate) + '.',
            value: model.amount,
            required: true,
            autoFocus: true,
            inputMode: 'decimal',
            placeholder: 'Ex. 1 234,50',
            error:
              model.amount && cents === null
                ? 'Saisissez un montant positif ou nul, avec au plus deux décimales.'
                : undefined,
            onUpdate: value => EntryEditorMessage.Updated({ field: 'amount', value }),
          }),
          breakdown && source.vat_mode === 'ttc'
            ? Text(h, { tone: 'muted' }).children(
                `Soit ${euroLabel(breakdown.net_cents)} HT et ${euroLabel(breakdown.vat_cents ?? 0)} de TVA.`,
              )
            : null,
          TextField(h, {
            key: 'comment',
            label: 'Commentaire',
            optional: true,
            value: model.comment,
            onUpdate: value => EntryEditorMessage.Updated({ field: 'comment', value }),
          }),
          !entry && source.latest_period && source.latest_amount !== null
            ? Text(h, { tone: 'muted' }).children(
                `Dernière saisie : ${amountLabel(source.latest_amount, source.latest_vat_mode)} en ${monthYearLabel(source.latest_period)}.`,
              )
            : null,
        ],
      })
    },
  })
  .pipe(Component.provide(RevenueRecord.layer), Component.provide(RevenueCorrect.layer))
