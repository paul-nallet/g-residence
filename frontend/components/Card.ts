import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { card } from '../../styled-system/recipes/index.js'

export interface CardOptions<M, C extends View.Children<M>, A extends View.Children<M> = []> {
  readonly title?: string | undefined
  readonly description?: string | undefined
  readonly actions?: A | undefined
  readonly muted?: boolean | undefined
  readonly label?: string | undefined
  readonly children: C
}

export const Card = <M, C extends View.Children<M>, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: CardOptions<M, C, A>,
) => {
  const parts = card({ muted: options.muted === true })
  const header =
    options.title || options.actions
      ? h.div
          .class(parts.header)
          .children(
            h.div(
              options.title ? h.h2.class(parts.title).children(options.title) : null,
              options.description ? h.p.class(parts.description).children(options.description) : null,
            ),
            options.actions ? h.div.class(parts.footer).children(options.actions) : null,
          )
      : null
  return h.section
    .class(parts.root)
    .attrs(options.label ? { 'aria-label': options.label } : {})
    .children(header, h.div.class(parts.body).children(options.children))
}
