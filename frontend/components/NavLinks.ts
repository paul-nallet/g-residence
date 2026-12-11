import type { Html } from 'effect/ui/html'
import { NavigationLinks } from 'effect/ui/kit'

import { tabs } from '../../styled-system/recipes/index.js'

export interface NavLinkOptions {
  readonly id: string
  readonly label: string
  readonly href: string
}

export interface NavLinksOptions {
  readonly key?: string | undefined
  readonly label: string
  readonly current: string
  readonly links: ReadonlyArray<NavLinkOptions>
}

export const NavLinks = <M>(h: Html.H<M>, options: NavLinksOptions) => {
  const parts = tabs()
  return NavigationLinks(h, {
    ...(options.key === undefined ? {} : { key: options.key }),
    view: nav => {
      return nav.root(h.nav.attr('aria-label', options.label)).children(
        nav.list(h.ul.class(parts.list)).children(
          options.links.map(link => {
            return nav
              .item(h.li.key(link.id).class(parts.item))
              .children(
                nav
                  .link({ element: h.a.class(parts.tab).attr('href', link.href), active: link.id === options.current })
                  .children(link.label),
              )
          }),
        ),
      )
    },
  })
}
