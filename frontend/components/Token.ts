import type { Html } from 'effect/ui/html'

import { Icon, type IconNode } from './Icon.ts'
import { badge, token } from '../../styled-system/recipes/index.js'

export type Tone = 'neutral' | 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'accent'

export const Token = <M>(h: Html.H<M>, label: string, tone: Tone = 'neutral', icon?: IconNode) => {
  return h.span.class(token({ tone })).children(icon ? Icon(h, icon) : null, label)
}

export const Badge = <M>(
  h: Html.H<M>,
  count: number | string,
  tone: 'neutral' | 'error' | 'warning' | 'success' | 'accent' = 'neutral',
) => {
  return h.span.class(badge({ tone })).children(String(count))
}
