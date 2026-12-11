import type { Html } from 'effect/ui/html'

import { tabs } from '../../styled-system/recipes/index.js'

export interface NavTabOptions<M> {
  readonly id: string
  readonly label: string
  readonly href?: string | undefined
  readonly onPress?: M | undefined
}

export interface NavTabsOptions<M> {
  readonly label: string
  readonly current: string
  readonly tabs: ReadonlyArray<NavTabOptions<M>>
}

export const NavTabs = <M>(h: Html.H<M>, options: NavTabsOptions<M>) => {
  const parts = tabs()
  return h.div
    .class(parts.list)
    .attr('aria-label', options.label)
    .attr('role', 'navigation')
    .children(
      options.tabs.map(tab => {
        const current = tab.id === options.current ? { 'aria-current': 'page' as const } : {}
        if (tab.onPress !== undefined) {
          return h.button
            .key(tab.id)
            .class(parts.tab)
            .attrs({ type: 'button', ...current })
            .on('click', tab.onPress)
            .children(tab.label)
        }
        return h.a
          .key(tab.id)
          .class(parts.tab)
          .attrs({ href: tab.href ?? '#', ...current })
          .children(tab.label)
      }),
    )
}
