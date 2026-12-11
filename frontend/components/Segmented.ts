import type { Html } from 'effect/ui/html'
import { ToggleGroup } from 'effect/ui/kit'

import { segmented } from '../../styled-system/recipes/index.js'

export interface SegmentedItem<V extends string> {
  readonly value: V
  readonly label: string
  readonly title?: string | undefined
}

export interface SegmentedOptions<M, V extends string> {
  readonly key: string
  readonly label: string
  readonly value: V
  readonly options: ReadonlyArray<SegmentedItem<V>>
  readonly onUpdate: (value: V) => M
}

export interface MultiSegmentedOptions<M, V extends string> {
  readonly key: string
  readonly label: string
  readonly value: ReadonlyArray<V>
  readonly options: ReadonlyArray<SegmentedItem<V>>
  readonly onUpdate: (value: ReadonlyArray<V>) => M
}

interface GroupOptions<M, V extends string> {
  readonly key: string
  readonly label: string
  readonly value: ReadonlyArray<V>
  readonly options: ReadonlyArray<SegmentedItem<V>>
  readonly multiple: boolean
  readonly onEmit: (value: ReadonlyArray<V>) => M | undefined
}

const group = <M, V extends string>(h: Html.H<M>, options: GroupOptions<M, V>) => {
  const parts = segmented()
  const known = (value: string) => options.options.find(option => option.value === value)?.value
  return ToggleGroup(h, {
    key: options.key,
    props: {
      value: options.value,
      multiple: options.multiple,
      items: options.options.map(option => ({ value: option.value })),
    },
    onEmit: ({ value }) => options.onEmit(value.flatMap(item => known(item) ?? [])),
    view: toggles => {
      return toggles.root(h.div.class(parts.root).attr('aria-label', options.label)).children(
        options.options.map(option => {
          return toggles
            .item({
              element: h.button
                .class(parts.item)
                .attrs(option.title ? { 'aria-label': option.title, 'title': option.title } : {}),
              value: option.value,
            })
            .children(option.label)
        }),
      )
    },
  })
}

export const Segmented = <M, V extends string>(h: Html.H<M>, options: SegmentedOptions<M, V>) => {
  return group(h, {
    ...options,
    value: [options.value],
    multiple: false,
    onEmit: value => (value[0] === undefined ? undefined : options.onUpdate(value[0])),
  })
}

export const MultiSegmented = <M, V extends string>(h: Html.H<M>, options: MultiSegmentedOptions<M, V>) => {
  return group(h, { ...options, multiple: true, onEmit: options.onUpdate })
}
