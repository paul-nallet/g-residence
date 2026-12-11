import { Tabs } from 'effect/ui/kit'
import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { page, tabs as tabsRecipe } from '../../styled-system/recipes/index.js'

export interface PageTabsOptions<M> {
  readonly label: string
  readonly value: string
  readonly items: ReadonlyArray<{ readonly value: string; readonly label: string }>
  readonly onSelect: (value: string) => M | undefined
}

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
  readonly tabs?: PageTabsOptions<M> | undefined
  readonly footer?: View.Children<M> | null | undefined
  readonly children: C
}

export const Page = <M, C extends View.Children<M>, A extends View.Children<M> = [], N extends View.Children<M> = []>(
  h: Html.H<M>,
  options: PageOptions<M, C, A, N>,
) => {
  const parts = page()
  const frame = <T extends View.Children<M>, B extends View.Children<M>>(
    root: Html.Element<M, never, Html.EventsOf<'div'>, HTMLDivElement, 'div'>,
    nav: T | null,
    body: B,
  ) => {
    return root.class(parts.root).children(
      h.header
        .class(parts.header)
        .attrs(nav ? { 'data-nav': '' } : {})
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
          nav ? h.div.class(parts.nav).children(nav) : null,
        ),
      h.main.class(parts.content).children(body),
      options.footer ? h.footer.class(parts.footer).children(options.footer) : null,
    )
  }
  const { tabs } = options
  if (!tabs) return frame(h.div, options.nav ?? null, options.children)
  const look = tabsRecipe()
  return Tabs(h, {
    key: 'page-tabs',
    props: { value: tabs.value, tabs: tabs.items.map(item => ({ value: item.value })) },
    onEmit: { Selected: ({ value }) => tabs.onSelect(value) },
    view: t => {
      return frame(
        t.root(h.div),
        [
          t.list(h.div.class(look.list).attr('aria-label', tabs.label)).children(
            tabs.items.map(item => {
              return t
                .tab({ element: h.button.key(item.value).class(look.tab), value: item.value })
                .children(item.label)
            }),
          ),
        ],
        [
          t
            .panel({ element: h.div.key(tabs.value).class(look.panel), value: tabs.value })
            ?.children(options.children) ?? null,
        ],
      )
    },
  })
}
