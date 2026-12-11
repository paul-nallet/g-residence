import type { View } from 'effect/ui'
import { ChevronRight } from 'lucide'
import type { Html } from 'effect/ui/html'
import { Collapsible as KitCollapsible } from 'effect/ui/kit'

import { Icon } from './Icon.ts'
import { disclosure } from '../../styled-system/recipes/index.js'

export interface CollapsibleOptions<M, T extends View.Children<M>, C extends View.Children<M>> {
  readonly key: string
  readonly open: boolean
  readonly trigger: T
  readonly onToggle: (open: boolean) => M
  readonly children: C
}

export const Collapsible = <M, T extends View.Children<M>, C extends View.Children<M>>(
  h: Html.H<M>,
  options: CollapsibleOptions<M, T, C>,
) => {
  const parts = disclosure()
  return KitCollapsible(h, {
    key: options.key,
    props: { open: options.open },
    onEmit: { Toggled: ({ open }) => options.onToggle(open), Settled: () => undefined },
    view: c => {
      return c
        .root(h.div.class(parts.root))
        .children(
          c
            .trigger(h.button.class(parts.trigger).attr('type', 'button'))
            .children(h.span.class(parts.chevron).children(Icon(h, ChevronRight)), options.trigger),
          c.panel(h.div.class(parts.panel))?.children(options.children) ?? null,
        )
    },
  })
}
