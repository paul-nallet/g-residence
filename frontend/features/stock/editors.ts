import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { Component, UiSchema } from 'effect/ui'

import { numberLabel } from '../../lib/format.ts'
import { Banner } from '../../components/Feedback.ts'
import { Span, Text } from '../../components/Text.ts'
import { ActionButton } from '../../components/Button.ts'
import { Segmented } from '../../components/Segmented.ts'
import { type Tone, Token } from '../../components/Token.ts'
import { EditorEvents, savedOr } from '../../effect/editor.ts'
import { hstack } from '../../../styled-system/patterns/index.js'
import { ConfirmDialog, EditorDialog } from '../../components/Dialog.ts'
import { CheckboxList, FieldRow, IntegerField, TextField } from '../../components/Fields.ts'
import {
  StockCreate,
  StockCreateView,
  StockMove,
  StockPrepare,
  StockRemove,
  StockRemoveView,
  StockThreshold,
  StockUpdate,
  StockUpdateView,
} from '../../api/stock.ts'
import {
  MAX_ITEM_CATEGORIES,
  MAX_QUANTITY,
  MovementKind,
  quantityAfter,
  StockProposal,
  StockCategory,
  StockItem,
  type StockLevel,
  StockView,
} from '../../../src/domain/stock.ts'

export const movementLabels: Record<MovementKind, string> = { in: 'Entrée', out: 'Sortie', count: 'Inventaire' }
const quantityLabels: Record<MovementKind, string> = {
  in: 'Quantité reçue',
  out: 'Quantité sortie',
  count: 'Quantité comptée',
}
const commentPlaceholders: Record<MovementKind, string> = {
  in: 'Livraison, fournisseur…',
  out: 'Lot 204, remplacement…',
  count: '',
}

export const amount = (value: number, unit: string) => numberLabel(value, 0) + (unit ? ' ' + unit : '')
export const levelOf = (quantity: number, threshold: number): StockLevel => {
  if (quantity === 0) return 'out'
  return quantity <= threshold ? 'low' : 'ok'
}
const levelTokens: Record<StockLevel, { readonly label: string; readonly tone: Tone } | null> = {
  out: { label: 'Rupture', tone: 'red' },
  low: { label: 'Stock faible', tone: 'orange' },
  ok: null,
}
export const LevelToken = <M>(h: Html.H<M>, level: StockLevel) => {
  const token = levelTokens[level]
  return token ? Token(h, token.label, token.tone) : Span(h, { tone: 'muted', size: 'xs' }).children('Suffisant')
}

const parseQuantity = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null)

const Common = {
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
} as const

const ItemField = Schema.Literals(['name', 'unit', 'threshold', 'initial', 'newCategory'])
const ItemEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: ItemField, value: Schema.String },
  ToggledCategory: { name: Schema.String, checked: Schema.Boolean },
  AddedCategory: {},
})

export const ItemEditor = Html.component({
  name: 'StockItemEditor',
  props: Schema.Struct({
    item: Schema.NullOr(StockItem),
    categories: Schema.Array(Schema.String),
    initialCategories: Schema.Array(Schema.String),
  }),
  model: Schema.Struct({
    name: Schema.String,
    unit: Schema.String,
    threshold: Schema.String,
    initial: Schema.String,
    categories: Schema.Array(Schema.String),
    created: Schema.Array(Schema.String),
    newCategory: Schema.String,
    error: Schema.String,
  }),
  message: ItemEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { item, initialCategories } }) => {
      return {
        name: item?.name ?? '',
        unit: item?.unit ?? '',
        threshold: String(item?.threshold ?? 0),
        initial: '0',
        categories: item?.categories ?? initialCategories,
        created: [],
        newCategory: '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ToggledCategory: ($, { name, checked }) => {
        const current = $.model.categories.filter(item => item !== name)
        return $.evolve({ categories: checked ? [...current, name] : current })
      },
      AddedCategory: $ => {
        const name = $.model.newCategory.trim()
        if (!name) return $
        return $.evolve({
          created: [...$.model.created, name],
          categories: [...new Set([...$.model.categories, name])],
          newCategory: '',
        })
      },
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const threshold = parseQuantity($.model.threshold)
        const initial = parseQuantity($.model.initial)
        if (threshold === null || initial === null) return $
        const base = { name: $.model.name, categories: $.model.categories, unit: $.model.unit, threshold }
        const item = $.props.item
        const result = savedOr(
          () => ItemEditorMessage.Succeeded(),
          error => ItemEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          item
            ? StockUpdate.make({ params: { id: item.id }, payload: base }).pipe(result)
            : StockCreate.make({ payload: { ...base, initial } }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.item ? 'Article modifié.' : 'Article ajouté.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { item, categories } = h.props
      const options = [...new Set([...categories, ...model.categories, ...model.created])]
      const threshold = parseQuantity(model.threshold)
      const initial = parseQuantity(model.initial)
      const tooMany = model.categories.length > MAX_ITEM_CATEGORIES
      return EditorDialog(h, {
        open: true,
        title: item ? 'Modifier l’article' : 'Ajouter un article',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(StockCreate) || h.isRunning(StockUpdate),
        disabled: !model.name.trim() || threshold === null || initial === null || tooMany,
        error: model.error,
        onClose: ItemEditorMessage.RequestedClose(),
        onSubmit: ItemEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom de l’article',
            value: model.name,
            required: true,
            autoFocus: true,
            placeholder: 'Couette, tabouret, brosse à toilette…',
            onUpdate: value => ItemEditorMessage.Updated({ field: 'name', value }),
          }),
          CheckboxList(h, {
            key: 'categories',
            label: 'Catégories',
            optional: true,
            description:
              'Un article peut appartenir à plusieurs catégories, par exemple Stock commun et Stock Coworking.',
            empty: 'Aucune catégorie : créez la première ci-dessous.',
            options: options.map(name => ({ value: name, label: name })),
            value: model.categories,
            onToggle: (name, checked) => ItemEditorMessage.ToggledCategory({ name, checked }),
          }),
          tooMany ? Banner(h, 'error', `${MAX_ITEM_CATEGORIES} catégories au plus par article.`) : null,
          FieldRow(h).children(
            TextField(h, {
              key: 'new-category',
              label: 'Nouvelle catégorie',
              optional: true,
              value: model.newCategory,
              onUpdate: value => ItemEditorMessage.Updated({ field: 'newCategory', value }),
            }),
            ActionButton(h, {
              label: 'Ajouter la catégorie',
              disabled: !model.newCategory.trim(),
              onPress: ItemEditorMessage.AddedCategory(),
            }),
          ),
          TextField(h, {
            key: 'unit',
            label: 'Unité',
            optional: true,
            placeholder: 'pièces, rouleaux, lots…',
            value: model.unit,
            onUpdate: value => ItemEditorMessage.Updated({ field: 'unit', value }),
          }),
          IntegerField(h, {
            key: 'threshold',
            label: 'Seuil d’alerte',
            description: 'L’article est signalé en stock faible lorsque la quantité atteint ce seuil.',
            min: 0,
            max: MAX_QUANTITY,
            value: model.threshold,
            error: threshold === null ? 'Saisissez un nombre entier positif ou nul.' : undefined,
            onUpdate: value => ItemEditorMessage.Updated({ field: 'threshold', value }),
          }),
          item
            ? null
            : IntegerField(h, {
                key: 'initial',
                label: 'Quantité en stock aujourd’hui',
                min: 0,
                max: MAX_QUANTITY,
                value: model.initial,
                error: initial === null ? 'Saisissez un nombre entier positif ou nul.' : undefined,
                onUpdate: value => ItemEditorMessage.Updated({ field: 'initial', value }),
              }),
        ],
      })
    },
  })
  .pipe(Component.provide(StockCreate.layer), Component.provide(StockUpdate.layer))

const MovementField = Schema.Literals(['quantity', 'date', 'comment'])
const MovementEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  Updated: { field: MovementField, value: Schema.String },
  ChangedKind: { kind: MovementKind },
  Submitted: { draft: Schema.Boolean },
  Prepared: {},
})

const isValidMovement = (kind: MovementKind, quantity: number | null, after: number | null) => {
  if (quantity === null || after === null) return false
  if (quantity > MAX_QUANTITY || after > MAX_QUANTITY || after < 0) return false
  return kind === 'count' || quantity >= 1
}

export const MovementEditor = Html.component({
  name: 'StockMovementEditor',
  props: Schema.Struct({
    item: StockItem.mapFields(({ id, name, unit, quantity }) => ({ id, name, unit, quantity })),
    kind: MovementKind,
    today: Schema.String,
    draft: Schema.optionalKey(StockProposal),
  }),
  model: Schema.Struct({
    kind: MovementKind,
    quantity: Schema.String,
    date: Schema.String,
    comment: Schema.String,
    error: Schema.String,
  }),
  message: MovementEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { item, kind, today, draft } }) => {
      if (draft)
        return {
          kind: draft.kind,
          quantity: String(draft.quantity),
          date: draft.occurred_on,
          comment: draft.comment,
          error: '',
        }
      return { kind, quantity: String(kind === 'count' ? item.quantity : 1), date: today, comment: '', error: '' }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ChangedKind: ($, { kind }) => {
        return $.evolve({ kind, quantity: String(kind === 'count' ? $.props.item.quantity : 1) })
      },
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Prepared: $ => $.emit(EditorEvents.Saved({ message: 'Mouvement préparé. Le stock reste inchangé.' })),
      Submitted: ($, { draft }) => {
        const quantity = parseQuantity($.model.quantity)
        if (quantity === null) return $
        const { kind, date, comment } = $.model
        const payload = { kind, quantity, occurred_on: date, comment }
        if (draft || $.props.draft) {
          const replaces = $.props.draft ? { replaces: $.props.draft.id } : {}
          return $.evolve({ error: '' }).run(
            StockPrepare.make({ params: { id: $.props.item.id }, payload: { ...payload, ...replaces } }).pipe(
              savedOr(
                () => MovementEditorMessage.Prepared(),
                error => MovementEditorMessage.Failed({ error }),
              ),
            ),
          )
        }
        return $.evolve({ error: '' }).run(
          StockMove.make({
            params: { id: $.props.item.id },
            payload,
          }).pipe(
            savedOr(
              () => MovementEditorMessage.Succeeded(),
              error => MovementEditorMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({ message: $.model.kind === 'count' ? 'Stock mis à jour.' : 'Mouvement enregistré.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { item, today } = h.props
      const quantity = parseQuantity(model.quantity)
      const after = quantity === null ? null : quantityAfter(item.quantity, model.kind, quantity)
      const invalid = !isValidMovement(model.kind, quantity, after)
      const gap = after !== null && model.kind === 'count' && after !== item.quantity
      return EditorDialog(h, {
        open: true,
        title:
          model.kind === 'count'
            ? 'Mettre à jour le stock'
            : 'Enregistrer une ' + movementLabels[model.kind].toLowerCase(),
        submitLabel: h.props.draft ? 'Mettre à jour la proposition' : 'Enregistrer',
        busy: h.isRunning(StockMove) || h.isRunning(StockPrepare),
        disabled: invalid || !model.date,
        error: model.error,
        onClose: MovementEditorMessage.RequestedClose(),
        onSubmit: MovementEditorMessage.Submitted({ draft: !!h.props.draft }),
        children: [
          Text(h).children(`${item.name} · en stock : ${amount(item.quantity, item.unit)}`),
          Segmented(h, {
            key: 'kind',
            label: 'Type de mouvement',
            value: model.kind,
            options: [
              { value: 'in', label: 'Entrée' },
              { value: 'out', label: 'Sortie' },
              { value: 'count', label: 'Inventaire' },
            ],
            onUpdate: kind => MovementEditorMessage.ChangedKind({ kind }),
          }),
          IntegerField(h, {
            key: 'quantity',
            label: quantityLabels[model.kind] + (item.unit ? ` (${item.unit})` : ''),
            min: model.kind === 'count' ? 0 : 1,
            max: MAX_QUANTITY,
            required: true,
            autoFocus: true,
            value: model.quantity,
            onUpdate: value => MovementEditorMessage.Updated({ field: 'quantity', value }),
          }),
          after !== null && after > MAX_QUANTITY
            ? Banner(h, 'error', 'Le stock ne peut pas dépasser 1 000 000.')
            : null,
          after !== null && after < 0
            ? Banner(h, 'error', 'Stock insuffisant : ' + amount(item.quantity, item.unit) + ' disponible(s).')
            : Text(h, { tone: 'muted' }).children(
                after === null
                  ? 'Saisissez un nombre entier.'
                  : `Stock après enregistrement : ${amount(after, item.unit)}` +
                      (gap ? ` (écart de ${after > item.quantity ? '+' : ''}${after - item.quantity})` : '') +
                      '.',
              ),
          TextField(h, {
            key: 'date',
            label: 'Date',
            type: 'date',
            max: today,
            required: true,
            value: model.date,
            onUpdate: value => MovementEditorMessage.Updated({ field: 'date', value }),
          }),
          TextField(h, {
            key: 'comment',
            label: 'Commentaire',
            optional: true,
            placeholder: commentPlaceholders[model.kind],
            value: model.comment,
            onUpdate: value => MovementEditorMessage.Updated({ field: 'comment', value }),
          }),
          h.props.draft
            ? null
            : ActionButton(h, {
                label: 'Préparer sans appliquer',
                disabled: invalid || !model.date || h.isRunning(StockMove) || h.isRunning(StockPrepare),
                onPress: MovementEditorMessage.Submitted({ draft: true }),
              }),
        ],
      })
    },
  })
  .pipe(Component.provide(StockMove.layer), Component.provide(StockPrepare.layer))

const ThresholdMessage = UiSchema.TaggedEnum({ ...Common, Updated: { value: Schema.String } })

export const ThresholdEditor = Html.component({
  name: 'StockThresholdEditor',
  props: Schema.Struct({ item: StockItem }),
  model: Schema.Struct({ threshold: Schema.String, error: Schema.String }),
  message: ThresholdMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { item } }) => ({ threshold: String(item.threshold), error: '' }),
    update: {
      Updated: ($, { value }) => $.evolve({ threshold: value }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const threshold = parseQuantity($.model.threshold)
        if (threshold === null) return $
        return $.evolve({ error: '' }).run(
          StockThreshold.make({ params: { id: $.props.item.id }, payload: { threshold } }).pipe(
            savedOr(
              () => ThresholdMessage.Succeeded(),
              error => ThresholdMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => {
        return $.emit(EditorEvents.Saved({ message: `Seuil de « ${$.props.item.name} » fixé à ${$.model.threshold}.` }))
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { item } = h.props
      const threshold = parseQuantity(model.threshold)
      return EditorDialog(h, {
        open: true,
        title: 'Seuil d’alerte · ' + item.name,
        submitLabel: 'Enregistrer',
        busy: h.isRunning(StockThreshold),
        disabled: threshold === null || threshold > MAX_QUANTITY,
        error: model.error,
        onClose: ThresholdMessage.RequestedClose(),
        onSubmit: ThresholdMessage.Submitted(),
        children: [
          IntegerField(h, {
            key: 'threshold',
            label: 'Seuil d’alerte' + (item.unit ? ` (${item.unit})` : ''),
            description: 'L’article est signalé en stock faible lorsque la quantité atteint ce seuil.',
            min: 0,
            max: MAX_QUANTITY,
            autoFocus: true,
            value: model.threshold,
            onUpdate: value => ThresholdMessage.Updated({ value }),
          }),
          h.div
            .class(hstack({ gap: '2' }))
            .children(
              Text(h).children('En stock : ' + amount(item.quantity, item.unit)),
              LevelToken(h, levelOf(item.quantity, threshold ?? item.threshold)),
            ),
        ],
      })
    },
  })
  .pipe(Component.provide(StockThreshold.layer))

const ConfirmMessage = UiSchema.TaggedEnum(Common)

export const DeleteItemDialog = Html.component({
  name: 'StockDeleteItem',
  props: Schema.Struct({ item: StockItem }),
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
          StockRemove.make({ params: { id: $.props.item.id } }).pipe(
            savedOr(
              () => ConfirmMessage.Succeeded(),
              error => ConfirmMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: `« ${$.props.item.name} » supprimé.` })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return ConfirmDialog(h, {
        open: true,
        title: `Supprimer « ${h.props.item.name} » ?`,
        message:
          'L’article et tout son historique de mouvements seront définitivement supprimés. Cette action est irréversible.',
        submitLabel: 'Supprimer définitivement',
        danger: true,
        busy: h.isRunning(StockRemove),
        error: model.error,
        onClose: ConfirmMessage.RequestedClose(),
        onSubmit: ConfirmMessage.Submitted(),
      })
    },
  })
  .pipe(Component.provide(StockRemove.layer))

const ViewEditorMessage = UiSchema.TaggedEnum({
  ...Common,
  UpdatedName: { value: Schema.String },
  ToggledCategory: { id: Schema.String, checked: Schema.Boolean },
})

export const ViewEditor = Html.component({
  name: 'StockViewEditor',
  props: Schema.Struct({ view: Schema.NullOr(StockView), categories: Schema.Array(StockCategory) }),
  model: Schema.Struct({ name: Schema.String, ids: Schema.Array(Schema.String), error: Schema.String }),
  message: ViewEditorMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { view } }) => ({ name: view?.name ?? '', ids: view?.categories ?? [], error: '' }),
    update: {
      UpdatedName: ($, { value }) => $.evolve({ name: value }),
      ToggledCategory: ($, { id, checked }) => {
        const current = $.model.ids.filter(item => item !== id)
        return $.evolve({ ids: checked ? [...current, id] : current })
      },
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const payload = { name: $.model.name, categories: $.model.ids }
        const view = $.props.view
        const result = savedOr(
          () => ViewEditorMessage.Succeeded(),
          error => ViewEditorMessage.Failed({ error }),
        )
        return $.evolve({ error: '' }).run(
          view
            ? StockUpdateView.make({ params: { id: view.id }, payload }).pipe(result)
            : StockCreateView.make({ payload }).pipe(result),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: $.props.view ? 'Vue modifiée.' : 'Vue créée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return EditorDialog(h, {
        open: true,
        title: h.props.view ? 'Modifier la vue' : 'Nouvelle vue',
        submitLabel: 'Enregistrer',
        busy: h.isRunning(StockCreateView) || h.isRunning(StockUpdateView),
        disabled: !model.name.trim() || !model.ids.length,
        error: model.error,
        onClose: ViewEditorMessage.RequestedClose(),
        onSubmit: ViewEditorMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom de la vue',
            value: model.name,
            required: true,
            autoFocus: true,
            placeholder: 'Coworking',
            onUpdate: value => ViewEditorMessage.UpdatedName({ value }),
          }),
          CheckboxList(h, {
            key: 'categories',
            label: 'Catégories regroupées',
            description: 'La vue affiche les articles qui appartiennent à au moins une de ces catégories.',
            empty: 'Créez d’abord une catégorie depuis un article.',
            options: h.props.categories.map(category => ({ value: category.id, label: category.name })),
            value: model.ids,
            onToggle: (id, checked) => ViewEditorMessage.ToggledCategory({ id, checked }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(StockCreateView.layer), Component.provide(StockUpdateView.layer))

export const DeleteViewDialog = Html.component({
  name: 'StockDeleteView',
  props: Schema.Struct({ view: StockView }),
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
          StockRemoveView.make({ params: { id: $.props.view.id } }).pipe(
            savedOr(
              () => ConfirmMessage.Succeeded(),
              error => ConfirmMessage.Failed({ error }),
            ),
          ),
        )
      },
      Succeeded: $ => $.emit(EditorEvents.Saved({ message: 'Vue supprimée.' })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      return ConfirmDialog(h, {
        open: true,
        title: `Supprimer la vue « ${h.props.view.name} » ?`,
        message: 'Seul l’onglet disparaît : les articles et leurs catégories sont conservés.',
        submitLabel: 'Supprimer la vue',
        danger: true,
        busy: h.isRunning(StockRemoveView),
        error: model.error,
        onClose: ConfirmMessage.RequestedClose(),
        onSubmit: ConfirmMessage.Submitted(),
      })
    },
  })
  .pipe(Component.provide(StockRemoveView.layer))
