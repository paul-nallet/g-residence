import { Html } from 'effect/ui/html'
import { Layer, Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { DataTable } from '../../components/Table.ts'
import { Link, Text } from '../../components/Text.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { navigate, setCrumb } from '../../effect/browser.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { Checklist, type Point, pointsOf } from './checklist.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { ConfirmDialog, EditorDialog } from '../../components/Dialog.ts'
import { Banner, Feedback, Loading } from '../../components/Feedback.ts'
import { CheckboxField, CheckboxList, SelectField, TextField } from '../../components/Fields.ts'
import { cleaningTypeLabels, cleaningTypeOptions, kinds, kindTitles, lotLabel, pointsSummary } from './labels.ts'
import {
  CleaningCreateTemplate,
  CleaningOptions,
  CleaningRemoveTemplate,
  CleaningUpdateTemplate,
} from '../../api/cleaning.ts'
import {
  CleaningOptions as OptionsData,
  CleaningTemplate,
  CleaningType,
  CleaningItemKind,
} from '../../../src/domain/cleaning.ts'

type Options = typeof OptionsData.Type

const templateHref = (id: string) => '#cleaning/fiches/' + id
const TemplateEvents = UiSchema.TaggedEnum({ Closed: {}, Saved: { id: Schema.String } })
const TemplateField = Schema.Literals(['name', 'defaultType', 'lotSearch'])
const TemplateMessage = UiSchema.TaggedEnum({
  Updated: { field: TemplateField, value: Schema.String },
  ToggledDefault: { isDefault: Schema.Boolean },
  ToggledLot: { id: Schema.String, checked: Schema.Boolean },
  ChangedPoints: { points: Schema.Array(Schema.Struct({ kind: CleaningItemKind, label: Schema.String })) },
  RequestedClose: {},
  Submitted: {},
  Succeeded: { id: Schema.String },
  Failed: { error: Schema.String },
})

const editorTitle = (template: CleaningTemplate | null, source: CleaningTemplate | null) => {
  if (template) return 'Modifier la fiche'
  return source ? 'Dupliquer la fiche' : 'Nouvelle fiche de ménage'
}

const initialName = (template: CleaningTemplate | null, source: CleaningTemplate | null) => {
  if (template) return template.name
  return source ? source.name + ' (copie)' : ''
}

export const TemplateEditor = Html.component({
  name: 'CleaningTemplateEditor',
  props: Schema.Struct({
    template: Schema.NullOr(CleaningTemplate),
    source: Schema.NullOr(CleaningTemplate),
    options: OptionsData,
  }),
  model: Schema.Struct({
    name: Schema.String,
    isDefault: Schema.Boolean,
    defaultType: Schema.String,
    points: Schema.Array(Schema.Struct({ kind: CleaningItemKind, label: Schema.String })),
    lots: Schema.Array(Schema.String),
    lotSearch: Schema.String,
    error: Schema.String,
  }),
  message: TemplateMessage,
  events: TemplateEvents,
})
  .make({
    init: ({ props: { template, source, options } }) => {
      return {
        name: initialName(template, source),
        isDefault: template?.is_default ?? !options.templates.some(item => item.is_default),
        defaultType: template?.default_type ?? '',
        points: pointsOf((template ?? source)?.items ?? []),
        lots: [...(template?.lot_ids ?? [])],
        lotSearch: '',
        error: '',
      }
    },
    update: {
      Updated: ($, { field, value }) => $.evolve({ [field]: value }),
      ToggledDefault: ($, { isDefault }) => $.evolve({ isDefault }),
      ToggledLot: ($, { id, checked }) => {
        const lots = $.model.lots.filter(lot => lot !== id)
        return $.evolve({ lots: checked ? [...lots, id] : lots })
      },
      ChangedPoints: ($, { points }) => $.evolve({ points }),
      RequestedClose: $ => $.emit(TemplateEvents.Closed()),
      Submitted: $ => {
        const { name, isDefault, defaultType, points, lots } = $.model
        const payload = {
          name,
          is_default: isDefault,
          default_type: CleaningType.literals.find(type => type === defaultType) ?? null,
          items: points.map(({ kind, label }) => ({ kind, label })),
          lot_ids: lots,
        }
        const result = Command.match({
          onSuccess: (saved: { readonly id: string }) => TemplateMessage.Succeeded({ id: saved.id }),
          onFailure: (error: unknown) => TemplateMessage.Failed({ error: errorMessage(error) }),
        })
        const template = $.props.template
        return $.evolve({ error: '' }).run(
          template
            ? CleaningUpdateTemplate.make({ params: { id: template.id }, payload }).pipe(result)
            : CleaningCreateTemplate.make({ payload }).pipe(result),
        )
      },
      Succeeded: ($, { id }) => $.emit(TemplateEvents.Saved({ id })),
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { template, source, options } = h.props
      const elsewhere = (lotId: string) => {
        return options.templates.find(item => item.id !== template?.id && item.lot_ids.includes(lotId))
      }
      return EditorDialog(h, {
        open: true,
        wide: true,
        title: editorTitle(template, source),
        submitLabel: 'Enregistrer',
        busy: h.isRunning(CleaningCreateTemplate) || h.isRunning(CleaningUpdateTemplate),
        disabled: !model.name.trim(),
        error: model.error,
        onClose: TemplateMessage.RequestedClose(),
        onSubmit: TemplateMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'name',
            label: 'Nom de la fiche',
            value: model.name,
            required: true,
            autoFocus: true,
            maxLength: 80,
            placeholder: 'Ménage standard, remise en état après départ…',
            onUpdate: value => TemplateMessage.Updated({ field: 'name', value }),
          }),
          CheckboxField(h, {
            key: 'default',
            label: 'Fiche par défaut : appliquée à tous les lots qui n’ont pas de fiche spécifique.',
            checked: model.isDefault,
            onToggle: isDefault => TemplateMessage.ToggledDefault({ isDefault }),
          }),
          SelectField(h, {
            key: 'default-type',
            label: 'Fiche habituelle d’un type de ménage',
            description: 'Prioritaire sur la fiche du lot quand ce type est planifié. Une seule fiche par type.',
            value: model.defaultType,
            placeholder: 'Aucun type',
            options: cleaningTypeOptions.map(option => {
              const other = options.templates.find(
                item => item.id !== template?.id && item.default_type === option.value,
              )
              return { ...option, label: option.label + (other ? ' · actuellement : ' + other.name : '') }
            }),
            onUpdate: value => TemplateMessage.Updated({ field: 'defaultType', value }),
          }),
          Checklist(h, {
            key: 'checklist',
            props: { points: model.points as ReadonlyArray<Point>, description: '' },
            onEmit: { Changed: ({ points }) => TemplateMessage.ChangedPoints({ points }) },
          }),
          CheckboxList(h, {
            key: 'lots',
            label: 'Lots utilisant cette fiche',
            description: 'Un lot n’a qu’une fiche spécifique : le choisir ici le retire de son ancienne fiche.',
            optional: true,
            empty: 'Aucun lot actif.',
            value: model.lots,
            options: options.lots.map(lot => {
              const other = elsewhere(lot.id)
              return { value: lot.id, label: lotLabel(lot) + (other ? ' (actuellement : ' + other.name + ')' : '') }
            }),
            search: {
              label: 'Rechercher un lot',
              value: model.lotSearch,
              onUpdate: value => TemplateMessage.Updated({ field: 'lotSearch', value }),
            },
            onToggle: (id, checked) => TemplateMessage.ToggledLot({ id, checked }),
          }),
          Text(h, { tone: 'muted' }).children(
            'Les modifications s’appliquent aux prochains ménages planifiés ; les tâches existantes gardent leur checklist.',
          ),
        ],
      })
    },
  })
  .pipe(Component.provide(Layer.mergeAll(CleaningCreateTemplate.layer, CleaningUpdateTemplate.layer)))

const RetryOptions = refetch('cleaning/RetryTemplates', CleaningOptions)

const templateLots = (isDefault: boolean, numbers: ReadonlyArray<string>) => {
  if (isDefault) return 'Tous les lots sans fiche spécifique' + (numbers.length ? ' et ' + numbers.join(', ') : '')
  return numbers.length ? numbers.join(', ') : 'Aucun lot'
}

const lotNumbers = (options: Options, ids: ReadonlyArray<string>) => {
  return ids.flatMap(id => {
    const lot = options.lots.find(item => item.id === id)
    return lot ? [lot.number] : []
  })
}

const TemplatesMessage = UiSchema.TaggedEnum({
  RequestedCreate: {},
  ClosedEditor: {},
  Saved: { id: Schema.String },
  RequestedRetry: {},
})

export const CleaningTemplatesNoDeps = Html.component({
  name: 'CleaningTemplates',
  props: Schema.Struct({}),
  model: Schema.Struct({ creating: Schema.Boolean }),
  message: TemplatesMessage,
  queries: { options: { query: CleaningOptions, args: () => ({}) } },
}).make({
  init: () => ({ creating: false }),
  update: {
    RequestedCreate: $ => $.evolve({ creating: true }),
    ClosedEditor: $ => $.evolve({ creating: false }),
    Saved: ($, { id }) => $.evolve({ creating: false }).run(navigate(templateHref(id))),
    RequestedRetry: $ => $.run(RetryOptions.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const options = AsyncResult.getOrElse(h.queries.options, () => null)
    const content = (data: Options) => {
      if (!data.templates.length) {
        return Text(h).children(
          'Aucune fiche. Créez une fiche par défaut, par exemple « Ménage standard », avec ses tâches à faire et ses points à vérifier : elle sera appliquée automatiquement aux lots planifiés.',
        )
      }
      return DataTable(h, {
        label: 'Fiches de ménage',
        rows: data.templates,
        rowKey: row => row.id,
        columns: [
          {
            key: 'name',
            header: 'Fiche',
            cell: row => {
              return [Link(h, templateHref(row.id), [row.name]), row.is_default ? Token(h, 'Par défaut', 'blue') : null]
            },
          },
          { key: 'items', header: 'Points', cell: row => pointsSummary(row.items) },
          {
            key: 'lots',
            header: 'Lots',
            cell: row => {
              return (
                (row.default_type ? 'Ménages « ' + cleaningTypeLabels[row.default_type] + ' » · ' : '') +
                templateLots(row.is_default, lotNumbers(data, row.lot_ids))
              )
            },
          },
        ],
      })
    }
    return Page(h, {
      title: 'Fiches de ménage',
      description: 'Tâches à faire et points à vérifier, copiés dans chaque ménage planifié.',
      actions: [
        ActionButton(h, {
          label: 'Nouvelle fiche',
          variant: 'primary',
          disabled: !options,
          onPress: TemplatesMessage.RequestedCreate(),
        }),
      ],
      children: [
        options
          ? content(options)
          : Loading(h, { error: resultError(h.queries.options), retry: TemplatesMessage.RequestedRetry() }),
        model.creating && options
          ? TemplateEditor(h, {
              key: 'new',
              props: { template: null, source: null, options },
              onEmit: {
                Closed: () => TemplatesMessage.ClosedEditor(),
                Saved: ({ id }) => TemplatesMessage.Saved({ id }),
              },
            })
          : null,
      ],
    })
  },
})

export const CleaningTemplates = CleaningTemplatesNoDeps.pipe(Component.provide(CleaningOptions.layer))

const removalNotice = (isDefault: boolean, hasDefault: boolean) => {
  if (isDefault) {
    return 'C’est la fiche par défaut : les lots sans fiche spécifique seront planifiés sans checklist tant qu’aucune autre fiche n’est définie par défaut.'
  }
  return hasDefault
    ? 'Les lots rattachés reprendront la fiche par défaut.'
    : 'Aucune fiche par défaut : les lots rattachés seront planifiés sans checklist.'
}

const templateBody = <M>(h: Html.H<M>, template: CleaningTemplate, lots: Options['lots']) => {
  return h.div.class(stack({ gap: '4' })).children(
    kinds.map(kind => {
      const items = template.items.filter(item => item.kind === kind)
      return h.div.key(kind).children(
        Card(h, {
          title: kindTitles[kind],
          children: [
            items.length
              ? h.ol
                  .class(stack({ gap: '2', paddingLeft: '5', listStyleType: 'decimal' }))
                  .children(items.map((item, index) => h.li.key(String(index)).children(item.label)))
              : Text(h, { tone: 'muted' }).children('Aucun point.'),
          ],
        }),
      )
    }),
    Card(h, {
      title: 'Lots',
      children: [
        List(h, {
          label: 'Lots',
          dividers: true,
          children: [
            template.is_default
              ? ListItem(h, {
                  key: 'default',
                  label: 'Tous les lots sans fiche spécifique',
                  description: 'Fiche appliquée par défaut.',
                })
              : null,
            ...lots.map(lot => ListItem(h, { key: lot.id, label: lotLabel(lot), href: '#lots/' + lot.id })),
            !template.is_default && !lots.length
              ? ListItem(h, {
                  key: 'none',
                  label: 'Aucun lot',
                  description: 'Choisissez les lots dans « Modifier la fiche » ou au moment de planifier.',
                })
              : null,
          ],
        }),
      ],
    }),
  )
}
const DetailMessage = UiSchema.TaggedEnum({
  Loaded: { templates: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })) },
  RequestedEdit: { mode: Schema.Literals(['edit', 'copy']) },
  ClosedEditor: {},
  Saved: { id: Schema.String },
  RequestedDelete: {},
  ClosedDelete: {},
  ConfirmedDelete: {},
  Deleted: {},
  FailedDelete: { error: Schema.String },
  RequestedRetry: {},
})

export const CleaningTemplateDetailNoDeps = Html.component({
  name: 'CleaningTemplateDetail',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({
    editing: Schema.NullOr(Schema.Literals(['edit', 'copy'])),
    deleting: Schema.Boolean,
    success: Schema.String,
    error: Schema.String,
  }),
  message: DetailMessage,
  queries: {
    options: {
      query: CleaningOptions,
      args: () => ({}),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: options => {
            return DetailMessage.Loaded({ templates: options.templates.map(({ id, name }) => ({ id, name })) })
          },
        })
      },
    },
  },
}).make({
  init: () => ({ editing: null, deleting: false, success: '', error: '' }),
  update: {
    Loaded: ($, { templates }) => {
      const template = templates.find(item => item.id === $.props.id)
      return template ? $.run(setCrumb(template.name)) : $
    },
    RequestedEdit: ($, { mode }) => $.evolve({ editing: mode, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    Saved: ($, { id }) => {
      if (id !== $.props.id) return $.evolve({ editing: null }).run(navigate(templateHref(id)))
      return $.evolve({ editing: null, success: 'Fiche enregistrée.' })
    },
    RequestedDelete: $ => $.evolve({ deleting: true, error: '' }),
    ClosedDelete: $ => $.evolve({ deleting: false }),
    ConfirmedDelete: $ => {
      return $.evolve({ error: '' }).run(
        CleaningRemoveTemplate.make({ params: { id: $.props.id } }).pipe(
          Command.match({
            onSuccess: () => DetailMessage.Deleted(),
            onFailure: error => DetailMessage.FailedDelete({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Deleted: $ => $.evolve({ deleting: false }).run(navigate('#cleaning/fiches')),
    FailedDelete: ($, { error }) => $.evolve({ error }),
    RequestedRetry: $ => $.run(RetryOptions.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const options = AsyncResult.getOrElse(h.queries.options, () => null)
    const template = options?.templates.find(item => item.id === h.props.id)
    if (!options || !template) {
      return Page(h, {
        title: 'Fiche de ménage',
        children: [
          options
            ? Banner(h, 'error', 'Cette fiche n’existe plus.')
            : Loading(h, { error: resultError(h.queries.options), retry: DetailMessage.RequestedRetry() }),
        ],
      })
    }
    return Page(h, {
      title: template.name,
      description: pointsSummary(template.items),
      actions: [
        template.is_default ? Token(h, 'Par défaut', 'blue') : null,
        template.default_type ? Token(h, 'Type : ' + cleaningTypeLabels[template.default_type], 'purple') : null,
        ActionButton(h, { label: 'Supprimer', variant: 'danger', onPress: DetailMessage.RequestedDelete() }),
        ActionButton(h, { label: 'Dupliquer', onPress: DetailMessage.RequestedEdit({ mode: 'copy' }) }),
        ActionButton(h, {
          label: 'Modifier la fiche',
          variant: 'primary',
          onPress: DetailMessage.RequestedEdit({ mode: 'edit' }),
        }),
      ],
      children: [
        Feedback(h, { success: model.success }),
        templateBody(
          h,
          template,
          options.lots.filter(lot => template.lot_ids.includes(lot.id)),
        ),
        model.editing
          ? TemplateEditor(h, {
              key: model.editing + ':' + template.id,
              props: {
                template: model.editing === 'edit' ? template : null,
                source: model.editing === 'copy' ? template : null,
                options,
              },
              onEmit: {
                Closed: () => DetailMessage.ClosedEditor(),
                Saved: ({ id }) => DetailMessage.Saved({ id }),
              },
            })
          : null,
        ConfirmDialog(h, {
          open: model.deleting,
          danger: true,
          title: 'Supprimer la fiche « ' + template.name + ' » ?',
          message:
            removalNotice(
              template.is_default,
              options.templates.some(item => item.is_default),
            ) + ' Les tâches déjà planifiées conservent leur checklist.',
          submitLabel: 'Supprimer la fiche',
          busy: h.isRunning(CleaningRemoveTemplate),
          error: model.error,
          onClose: DetailMessage.ClosedDelete(),
          onSubmit: DetailMessage.ConfirmedDelete(),
        }),
      ],
    })
  },
})

export const CleaningTemplateDetail = CleaningTemplateDetailNoDeps.pipe(
  Component.provide(Layer.mergeAll(CleaningOptions.layer, CleaningRemoveTemplate.layer)),
)
