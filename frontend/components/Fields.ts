import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'
import { Check, ChevronDown } from 'lucide'
import { Checkbox, CheckboxGroup, Field, Input, NumberField, Switch } from 'effect/ui/kit'

import { Icon } from './Icon.ts'
import { check, field, fieldRow, input } from '../../styled-system/recipes/index.js'

export interface FieldBaseOptions {
  readonly key: string
  readonly label: string
  readonly description?: string | undefined
  readonly error?: string | undefined
  readonly optional?: boolean | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly hiddenLabel?: boolean | undefined
}

const fieldProps = (options: FieldBaseOptions) => {
  return {
    invalid: Boolean(options.error),
    described: Boolean(options.description),
    disabled: options.disabled === true,
  }
}

type FieldParts = Parameters<Parameters<typeof Field>[1]['view']>[0]

export const fieldFrame = <M, C extends View.Content<M, R>, R = never>(
  h: Html.H<M>,
  options: FieldBaseOptions,
  control: (field: FieldParts) => C,
  wide = false,
) => {
  const parts = field({ hiddenLabel: options.hiddenLabel === true })
  return Field(h, {
    key: options.key,
    props: fieldProps(options),
    view: f => {
      return f
        .root(h.div.class(parts.root).attr('data-field', wide ? 'wide' : ''))
        .children(
          f
            .label(h.label.class(parts.label))
            .children(options.label, options.optional ? h.span.class(parts.optional).children(' (facultatif)') : null),
          options.description ? f.description(h.p.class(parts.description)).children(options.description) : null,
          control(f),
          f.error(h.p.class(parts.error))?.children(options.error ?? ''),
        )
    },
  })
}

export interface TextFieldOptions<M> extends FieldBaseOptions {
  readonly value: string
  readonly onUpdate: (value: string) => M
  readonly type?:
    | 'text'
    | 'email'
    | 'password'
    | 'tel'
    | 'search'
    | 'url'
    | 'date'
    | 'datetime-local'
    | 'time'
    | 'month'
  readonly placeholder?: string | undefined
  readonly autoComplete?: string | undefined
  readonly autoFocus?: boolean | undefined
  readonly inputMode?: 'text' | 'decimal' | 'numeric' | 'email' | 'tel' | undefined
  readonly min?: string | undefined
  readonly max?: string | undefined
  readonly maxLength?: number | undefined
}

const inputAttrs = <M>(options: TextFieldOptions<M>) => {
  return {
    type: options.type ?? 'text',
    ...(options.placeholder ? { placeholder: options.placeholder } : {}),
    ...(options.autoComplete ? { autocomplete: options.autoComplete } : {}),
    ...(options.autoFocus ? { autofocus: '' } : {}),
    ...(options.inputMode ? { inputmode: options.inputMode } : {}),
    ...(options.min ? { min: options.min } : {}),
    ...(options.max ? { max: options.max } : {}),
    ...(options.maxLength ? { maxlength: String(options.maxLength) } : {}),
    ...(options.required ? { required: '' } : {}),
  }
}

export const TextField = <M>(h: Html.H<M>, options: TextFieldOptions<M>) => {
  return fieldFrame(
    h,
    options,
    f => {
      return Input(h, {
        element: f.control(h.input.class(input({ kind: 'text' })).attrs(inputAttrs(options))),
        props: { value: options.value },
        onUpdate: ({ value }) => options.onUpdate(value),
      })
    },
    options.type === 'search',
  )
}

export interface IntegerFieldOptions<M> extends FieldBaseOptions {
  readonly value: string
  readonly onUpdate: (value: string) => M
  readonly min?: number | undefined
  readonly max?: number | undefined
  readonly placeholder?: string | undefined
  readonly autoFocus?: boolean | undefined
}

const integerOf = (text: string) => {
  const value = Number(text.trim())
  return text.trim() === '' || !Number.isFinite(value) ? null : value
}

export const IntegerField = <M>(h: Html.H<M>, options: IntegerFieldOptions<M>) => {
  return fieldFrame(h, options, f => {
    return NumberField(h, {
      key: options.key + ':number',
      props: {
        value: integerOf(options.value),
        step: 1,
        locale: 'fr-FR',
        format: { maximumFractionDigits: 6, useGrouping: false },
        allowOutOfRange: true,
        required: options.required === true,
        disabled: options.disabled === true,
        ...(options.min === undefined ? {} : { min: options.min }),
        ...(options.max === undefined ? {} : { max: options.max }),
      },
      onEmit: {
        Updated: ({ value }) => options.onUpdate(value === null ? '' : String(value)),
        Committed: () => undefined,
      },
      view: number => {
        return number.input(
          f.control(
            h.input.class(input({ kind: 'text' })).attrs({
              ...(options.placeholder ? { placeholder: options.placeholder } : {}),
              ...(options.autoFocus ? { autofocus: '' } : {}),
            }),
          ),
        )
      },
    })
  })
}

export const TextAreaField = <M>(
  h: Html.H<M>,
  options: FieldBaseOptions & {
    readonly value: string
    readonly onUpdate: (value: string) => M
    readonly rows?: number | undefined
    readonly maxLength?: number | undefined
    readonly placeholder?: string | undefined
    readonly autoFocus?: boolean | undefined
    readonly readOnly?: boolean | undefined
    readonly kind?: 'area' | 'composer' | undefined
    readonly onKeyDown?: ((event: Html.KeyPayload) => M | undefined) | undefined
  },
) => {
  return fieldFrame(h, options, f => {
    const area = h.textarea
      .class(input({ kind: options.kind ?? 'area' }))
      .attrs({
        rows: String(options.rows ?? 4),
        ...(options.maxLength ? { maxlength: String(options.maxLength) } : {}),
        ...(options.placeholder ? { placeholder: options.placeholder } : {}),
        ...(options.autoFocus ? { autofocus: '' } : {}),
        ...(options.required ? { required: '' } : {}),
        ...(options.readOnly ? { readonly: '' } : {}),
      })
      .value(options.value)
      .on('input', ({ value }) => options.onUpdate(value))
    return f.control(options.onKeyDown ? area.on('keydown', options.onKeyDown, { preventDefault: true }) : area)
  })
}

export interface SelectItemOptions<V extends string = string> {
  readonly value: V
  readonly label: string
  readonly group?: string | undefined
}

export interface SelectFieldOptions<M, V extends string> extends FieldBaseOptions {
  readonly value: V | ''
  readonly options: ReadonlyArray<SelectItemOptions<V>>
  readonly onUpdate: (value: V | '') => M
  readonly placeholder?: string | undefined
}

export const SelectField = <M, V extends string>(h: Html.H<M>, options: SelectFieldOptions<M, V>) => {
  const groups = [...new Set(options.options.map(option => option.group ?? ''))]
  const pick = (value: string) => options.options.find(option => option.value === value)?.value ?? ''
  const optionNode = (option: SelectItemOptions<V>) => {
    return h.option
      .attr('value', option.value)
      .prop('selected', option.value === options.value)
      .children(option.label)
  }
  const parts = field()
  return fieldFrame(h, options, f => {
    const select = f.control(
      h.select
        .class(input({ kind: 'select' }))
        .attrs(options.required ? { required: '' } : {})
        .value(options.value)
        .on('change', ({ value }) => options.onUpdate(pick(value)))
        .children(
          options.placeholder === undefined ? null : h.option.attr('value', '').children(options.placeholder),
          groups.length > 1
            ? groups.map(group => {
                return h.optgroup
                  .key(group)
                  .attr('label', group)
                  .children(options.options.filter(option => (option.group ?? '') === group).map(optionNode))
              })
            : options.options.map(optionNode),
        ),
    )
    return h.div.class(parts.select).children(select, h.span.class(parts.chevron).children(Icon(h, ChevronDown)))
  })
}

export const FieldRow = <M>(h: Html.H<M>, layout: 'filters' | 'form' = 'form') => h.div.class(fieldRow({ layout }))

export interface CheckboxFieldOptions<M> {
  readonly key: string
  readonly label: string
  readonly checked: boolean
  readonly disabled?: boolean | undefined
  readonly hiddenLabel?: boolean | undefined
  readonly onToggle: (checked: boolean) => M
}

export const CheckboxField = <M>(h: Html.H<M>, options: CheckboxFieldOptions<M>) => {
  const parts = check()
  return h.label.class(parts.root).children(
    Checkbox(h, {
      key: options.key,
      props: { checked: options.checked, disabled: options.disabled === true },
      onEmit: ({ checked }) => options.onToggle(checked === true),
      view: box => {
        return box
          .root(h.button.class(parts.box))
          .children(box.indicator(h.span.class(parts.indicator))?.children(Icon(h, Check)) ?? null)
      },
    }),
    h.span.class(options.hiddenLabel ? parts.hidden : parts.label).children(options.label),
  )
}

export interface SwitchFieldOptions<M> {
  readonly label: string
  readonly checked: boolean
  readonly disabled?: boolean | undefined
  readonly onToggle: (checked: boolean) => M
}

export const SwitchField = <M>(h: Html.H<M>, options: SwitchFieldOptions<M>) => {
  const parts = check()
  return h.label.class(parts.root).children(
    Switch(h, {
      props: { checked: options.checked, disabled: options.disabled === true },
      onToggle: ({ checked }) => options.onToggle(checked),
      view: track => track.root(h.button.class(parts.track)).children(track.thumb(h.span.class(parts.thumb))),
    }),
    h.span.class(parts.label).children(options.label),
  )
}

export interface CheckboxListOptions<M> {
  readonly key: string
  readonly label: string
  readonly description?: string | undefined
  readonly optional?: boolean | undefined
  readonly empty?: string | undefined
  readonly options: ReadonlyArray<SelectItemOptions>
  readonly value: ReadonlyArray<string>
  readonly onToggle: (value: string, checked: boolean) => M
}

export const CheckboxList = <M>(h: Html.H<M>, options: CheckboxListOptions<M>) => {
  const parts = field({ hiddenLabel: false })
  const look = check()
  const groups = [...new Set(options.options.map(option => option.group ?? ''))]
  const changed = (value: ReadonlyArray<string>) => {
    const added = value.find(item => !options.value.includes(item))
    if (added !== undefined) return options.onToggle(added, true)
    const removed = options.value.find(item => !value.includes(item))
    return removed === undefined ? undefined : options.onToggle(removed, false)
  }
  const member = (option: SelectItemOptions, f: FieldParts) => {
    return h.div.key(option.value).children(
      h.label.class(look.root).children(
        Checkbox(h, {
          key: options.key + ':' + option.value,
          props: { value: option.value },
          onEmit: () => undefined,
          view: box => {
            return box
              .root(f.member(h.button.class(look.box)))
              .children(box.indicator(h.span.class(look.indicator))?.children(Icon(h, Check)) ?? null)
          },
        }),
        h.span.class(look.label).children(option.label),
      ),
    )
  }
  return Field(h, {
    key: options.key,
    props: { described: Boolean(options.description), invalid: false, disabled: false },
    view: f => {
      return CheckboxGroup(h, {
        key: options.key + ':group',
        props: { value: options.value },
        onEmit: ({ value }) => changed(value),
        view: group => {
          return group.root(f.group(h.div.class(parts.group))).children(
            f
              .legend(h.div.class(parts.label))
              .children(
                options.label,
                options.optional ? h.span.class(parts.optional).children(' (facultatif)') : null,
              ),
            options.description ? f.description(h.p.class(parts.description)).children(options.description) : null,
            h.div.class(parts.choices).children(
              options.options.length
                ? groups.flatMap(name => {
                    return [
                      name
                        ? h.p
                            .key('group:' + name)
                            .class(parts.groupLabel)
                            .children(name)
                        : null,
                      ...options.options
                        .filter(option => (option.group ?? '') === name)
                        .map(option => member(option, f)),
                    ]
                  })
                : [h.p.class(parts.description).children(options.empty ?? 'Aucun choix disponible.')],
            ),
          )
        },
      })
    },
  })
}
