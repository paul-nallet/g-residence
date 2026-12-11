import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { page } from '../../styled-system/recipes/index.js'

export interface PageOptions<
  M,
  C extends View.Children<M>,
  A extends View.Children<M> = [],
  N extends View.Children<M> = [],
> {
  readonly title: string
  readonly description?: string | undefined
  readonly actions?: A | undefined
  readonly nav?: N | undefined
  readonly footer?: View.Children<M> | null | undefined
  readonly children: C
}

export const Page = <M, C extends View.Children<M>, A extends View.Children<M> = [], N extends View.Children<M> = []>(
  h: Html.H<M>,
  options: PageOptions<M, C, A, N>,
) => {
  const parts = page()
  return h.div.class(parts.root).children(
    h.header
      .class(parts.header)
      .attrs(options.nav ? { 'data-nav': '' } : {})
      .children(
        h.div
          .class(parts.top)
          .children(
            h.div
              .class(parts.heading)
              .children(
                h.h1.class(parts.title).children(options.title),
                options.description ? h.p.class(parts.description).children(options.description) : null,
              ),
            options.actions ? h.div.class(parts.actions).children(options.actions) : null,
          ),
        options.nav ? h.nav.class(parts.nav).attr('aria-label', 'Vues de la rubrique').children(options.nav) : null,
      ),
    h.main.class(parts.content).children(options.children),
    options.footer ? h.footer.class(parts.footer).children(options.footer) : null,
  )
}
