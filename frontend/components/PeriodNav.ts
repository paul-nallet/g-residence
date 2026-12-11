import { Toolbar } from 'effect/ui/kit'
import type { Html } from 'effect/ui/html'
import { ChevronLeft, ChevronRight } from 'lucide'

import { Icon } from './Icon.ts'
import { ActionButton } from './Button.ts'
import { periodNav } from '../../styled-system/recipes/index.js'

export interface PeriodNavOptions<M> {
  readonly label: string
  readonly previous: string
  readonly current: string
  readonly next: string
  readonly onPrevious: M
  readonly onCurrent: M
  readonly onNext: M
}

const items = [{ value: 'previous' }, { value: 'current' }, { value: 'next' }]

export const PeriodNav = <M>(h: Html.H<M>, options: PeriodNavOptions<M>) => {
  return Toolbar(h, {
    key: 'period:' + options.label,
    props: { items },
    view: toolbar => {
      return toolbar.root(h.div.class(periodNav()).attr('aria-label', options.label)).children(
        ActionButton(h, {
          label: options.previous,
          icon: ChevronLeft,
          element: toolbar.button({ element: h.button, value: 'previous' }),
          onPress: options.onPrevious,
        }),
        ActionButton(h, {
          label: options.current,
          element: toolbar.button({ element: h.button, value: 'current' }),
          onPress: options.onCurrent,
        }),
        ActionButton(h, {
          label: options.next,
          element: toolbar.button({ element: h.button, value: 'next' }),
          onPress: options.onNext,
        }).children(Icon(h, ChevronRight)),
      )
    },
  })
}
