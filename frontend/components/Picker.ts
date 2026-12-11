import { Schema } from 'effect'
import { Check, X } from 'lucide'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { Combobox, makeComboboxFilter } from 'effect/ui/kit'

import { Icon } from './Icon.ts'
import { fieldFrame } from './Fields.ts'
import { combobox } from '../../styled-system/recipes/index.js'

export const PickerItem = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  group: Schema.optional(Schema.String),
})
export type PickerItem = typeof PickerItem.Type

const typedReasons = new Set(['input-change', 'input-clear'])
const matcher = makeComboboxFilter('fr-FR')

export const PickerMessage = UiSchema.TaggedEnum({
  RequestedOpenPicker: {},
  RequestedClosePicker: {},
  RequestedText: { text: Schema.String, typed: Schema.Boolean },
  PickedValue: { value: Schema.Array(Schema.String) },
})

export const PickerEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
  Toggled: { value: Schema.String, checked: Schema.Boolean },
  Searched: { text: Schema.String },
})

const valuesOf = (value: string | ReadonlyArray<string> | null) => {
  if (value === null) return []
  return typeof value === 'string' ? [value] : value
}

const labelOf = (items: ReadonlyArray<PickerItem>, value: string) => {
  return items.find(item => item.value === value)?.label ?? ''
}

const matching = (items: ReadonlyArray<PickerItem>, query: string) => {
  return items.filter(item => matcher.contains(item.label + ' ' + (item.group ?? ''), query))
}

export const Picker = Html.component({
  name: 'Picker',
  props: Schema.Struct({
    label: Schema.String,
    items: Schema.Array(PickerItem),
    value: Schema.Array(Schema.String),
    multiple: Schema.Boolean,
    description: Schema.optional(Schema.String),
    error: Schema.optional(Schema.String),
    placeholder: Schema.optional(Schema.String),
    empty: Schema.optional(Schema.String),
    optional: Schema.optional(Schema.Boolean),
    required: Schema.optional(Schema.Boolean),
    autoFocus: Schema.optional(Schema.Boolean),
    remote: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({ open: Schema.Boolean, text: Schema.String }),
  message: PickerMessage,
  events: PickerEvents,
}).make({
  init: ({ props }) => {
    return { open: false, text: props.multiple ? '' : labelOf(props.items, props.value[0] ?? '') }
  },
  update: {
    RequestedOpenPicker: $ => $.evolve({ open: true }),
    RequestedClosePicker: $ => $.evolve({ open: false }),
    RequestedText: ($, { text, typed }) => {
      const next = $.evolve({ text })
      return typed && $.props.remote ? next.emit(PickerEvents.Searched({ text })) : next
    },
    PickedValue: ($, { value }) => {
      const before = $.props.value
      if (!$.props.multiple) return $.emit(PickerEvents.Picked({ value: value[0] ?? '' }))
      const added = value.filter(item => !before.includes(item)).map(item => ({ value: item, checked: true }))
      const removed = before.filter(item => !value.includes(item)).map(item => ({ value: item, checked: false }))
      return [...added, ...removed].reduce((next, change) => next.emit(PickerEvents.Toggled(change)), $.evolve({}))
    },
  },
  view: (h, model) => {
    const parts = combobox()
    const props = h.props
    const query = model.text.trim()
    const selected = labelOf(props.items, props.value[0] ?? '')
    const text = props.multiple || model.open || !selected ? model.text : selected
    const own = props.multiple && !props.remote && query !== ''
    return fieldFrame(h, { ...props, key: 'picker' }, f => {
      return Combobox(h, {
        props: {
          open: model.open,
          inputValue: text,
          items: props.items,
          ...(own ? { filteredItems: matching(props.items, query) } : {}),
          value: props.multiple ? props.value : (props.value[0] ?? null),
          multiple: props.multiple,
          filter: props.remote ? 'none' : 'contains',
          locale: 'fr-FR',
          required: props.required === true,
          dismissLabel: 'Fermer la liste',
          removedLabel: 'retiré',
          ...(props.placeholder === undefined ? {} : { placeholder: props.placeholder }),
        },
        onEmit: {
          RequestedOpen: () => PickerMessage.RequestedOpenPicker(),
          RequestedClose: () => PickerMessage.RequestedClosePicker(),
          RequestedInputValue: ({ inputValue, reason }) => {
            return PickerMessage.RequestedText({ text: inputValue, typed: typedReasons.has(reason) })
          },
          Picked: ({ value }) => {
            return PickerMessage.PickedValue({ value: valuesOf(value) })
          },
          Highlighted: () => undefined,
          Settled: () => undefined,
        },
        view: c => {
          const input = c.input(f.control(h.input.class(parts.input).attrs(props.autoFocus ? { autofocus: '' } : {})))
          return h.div.children(
            c.inputGroup(h.div.class(parts.group)).children(
              props.multiple
                ? c.chips(h.div.class(parts.chips)).children(
                    props.value.map(value => {
                      const label = labelOf(props.items, value)
                      return c.chip({ element: h.div.class(parts.chip), value }).children(
                        label,
                        c
                          .chipRemove({ element: h.button.class(parts.chipRemove), value })
                          .attr('aria-label', 'Retirer ' + label)
                          .children(Icon(h, X)),
                      )
                    }),
                    input,
                  )
                : input,
            ),
            c.positioner(h.div.class(parts.positioner)).children(
              c.popup(h.div.class(parts.popup)).children(
                c.empty(h.div.class(parts.empty)).children(props.empty ?? 'Aucun résultat.'),
                c.list(h.div.class(parts.list)).children(
                  c.groups.flatMap(group => {
                    const items = group.items.map(item => {
                      return c
                        .item({ element: h.div.class(parts.item), value: item.value })
                        .children(
                          item.label,
                          c
                            .itemIndicator({ element: h.span.class(parts.indicator), value: item.value })
                            ?.children(Icon(h, Check)) ?? null,
                        )
                    })
                    if (group.key === undefined) return items
                    return [
                      c
                        .group({ element: h.div.key('group:' + group.key), group: group.key })
                        .children(
                          c
                            .groupLabel({ element: h.div.class(parts.groupLabel), group: group.key })
                            .children(group.key),
                          items,
                        ),
                    ]
                  }),
                ),
              ),
            ),
          )
        },
      })
    })
  },
})

export interface MultiPickerOptions<M> {
  readonly key: string
  readonly label: string
  readonly options: ReadonlyArray<PickerItem>
  readonly value: ReadonlyArray<string>
  readonly onToggle: (value: string, checked: boolean) => M
  readonly description?: string | undefined
  readonly optional?: boolean | undefined
  readonly empty?: string | undefined
  readonly placeholder?: string | undefined
}

export const MultiPicker = <M>(h: Html.H<M>, options: MultiPickerOptions<M>) => {
  return Picker(h, {
    key: options.key,
    props: {
      label: options.label,
      items: options.options,
      value: options.value,
      multiple: true,
      ...(options.description === undefined ? {} : { description: options.description }),
      ...(options.optional === undefined ? {} : { optional: options.optional }),
      ...(options.empty === undefined ? {} : { empty: options.empty }),
      ...(options.placeholder === undefined ? {} : { placeholder: options.placeholder }),
    },
    onEmit: {
      Toggled: ({ value, checked }) => options.onToggle(value, checked),
      Picked: () => undefined,
      Searched: () => undefined,
    },
  })
}
