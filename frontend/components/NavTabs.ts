import type { Html } from 'effect/ui/html'

import { tabs } from '../../styled-system/recipes/index.js'

export interface NavTabsOptions {
  readonly label: string
  readonly current: string
  readonly tabs: ReadonlyArray<{ readonly id: string; readonly label: string; readonly href: string }>
}

export const NavTabs = <M>(h: Html.H<M>, options: NavTabsOptions) => {
  const parts = tabs()
  return h.div
    .class(parts.list)
    .attr('aria-label', options.label)
    .attr('role', 'navigation')
    .children(
      options.tabs.map(tab => {
        return h.a
          .key(tab.id)
          .class(parts.tab)
          .attrs({ href: tab.href, ...(tab.id === options.current ? { 'aria-current': 'page' } : {}) })
          .children(tab.label)
      }),
    )
}
