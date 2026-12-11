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

export const PeriodNav = <M>(h: Html.H<M>, options: PeriodNavOptions<M>) => {
  return h.div
    .class(periodNav())
    .attrs({ 'role': 'group', 'aria-label': options.label })
    .children(
      ActionButton(h, { label: options.previous, icon: ChevronLeft, onPress: options.onPrevious }),
      ActionButton(h, { label: options.current, onPress: options.onCurrent }),
      ActionButton(h, { label: options.next, onPress: options.onNext }).children(Icon(h, ChevronRight)),
    )
}
