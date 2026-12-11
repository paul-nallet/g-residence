import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { Icon, type IconNode } from './Icon.ts'
import { list } from '../../styled-system/recipes/index.js'

export const List = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  options: { readonly label?: string | undefined; readonly dividers?: boolean | undefined; readonly children: C },
) => {
  const parts = list({ dividers: options.dividers === true })
  return h.ul
    .class(parts.root)
    .attrs(options.label ? { 'aria-label': options.label } : {})
    .children(options.children)
}

export interface ListItemOptions<M, E extends View.Children<M>> {
  readonly key: string
  readonly label: string | View.Content<M>
  readonly description?: string | undefined
  readonly href?: string | undefined
  readonly onPress?: M | undefined
  readonly icon?: IconNode | undefined
  readonly end?: E | undefined
  readonly dividers?: boolean | undefined
}

export const ListItem = <M, E extends View.Children<M> = []>(h: Html.H<M>, options: ListItemOptions<M, E>) => {
  const parts = list({ dividers: options.dividers === true })
  const body = [
    options.icon ? h.span.class(parts.start).children(Icon(h, options.icon)) : null,
    h.span
      .class(parts.main)
      .children(
        h.span.class(parts.label).children(options.label),
        options.description ? h.span.class(parts.description).children(options.description) : null,
      ),
    options.end ? h.span.class(parts.end).children(options.end) : null,
  ]
  if (options.href)
    return h.li.key(options.key).children(h.a.class(parts.item).attr('href', options.href).children(body))
  if (options.onPress === undefined) return h.li.key(options.key).children(h.div.class(parts.item).children(body))
  return h.li
    .key(options.key)
    .children(h.button.class(parts.item).attr('type', 'button').on('click', options.onPress).children(body))
}
