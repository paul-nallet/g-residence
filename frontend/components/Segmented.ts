import type { Html } from 'effect/ui/html'
import { ToggleGroup } from 'effect/ui/kit'

import { segmented } from '../../styled-system/recipes/index.js'

export interface SegmentedOptions<M, V extends string> {
  readonly key: string
  readonly label: string
  readonly value: V
  readonly options: ReadonlyArray<{ readonly value: V; readonly label: string }>
  readonly onUpdate: (value: V) => M
}

export const Segmented = <M, V extends string>(h: Html.H<M>, options: SegmentedOptions<M, V>) => {
  const parts = segmented()
  return ToggleGroup(h, {
    key: options.key,
    props: { value: [options.value], items: options.options.map(option => ({ value: option.value })) },
    onEmit: ({ value }) => {
      const next = options.options.find(option => option.value === value[0])
      return next ? options.onUpdate(next.value) : undefined
    },
    view: group => {
      return group.root(h.div.class(parts.root).attr('aria-label', options.label)).children(
        options.options.map(option => {
          return group.item({ element: h.button.class(parts.item), value: option.value }).children(option.label)
        }),
      )
    },
  })
}
