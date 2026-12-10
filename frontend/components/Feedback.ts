import type { Html } from 'effect/ui/html'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide'

import { Icon } from './Icon.ts'
import { textClass } from './Text.ts'
import { ActionButton } from './Button.ts'
import { stack } from '../../styled-system/patterns/index.js'
import { banner, empty } from '../../styled-system/recipes/index.js'

const bannerIcons = { error: XCircle, warning: AlertTriangle, success: CheckCircle2, info: Info }

export const Banner = <M>(h: Html.H<M>, tone: 'error' | 'warning' | 'success' | 'info', message: string) => {
  return h.div
    .class(banner({ tone }))
    .attr('role', tone === 'error' ? 'alert' : 'status')
    .children(Icon(h, bannerIcons[tone]), h.span(message))
}

export const Feedback = <M>(h: Html.H<M>, options: { readonly error?: string; readonly success?: string }) => {
  return h.div
    .class(stack({ gap: '2' }))
    .children(
      options.error ? Banner(h, 'error', options.error) : null,
      options.success ? h.p.class(textClass()).attr('role', 'status').children(options.success) : null,
    )
}

export const Loading = <M>(h: Html.H<M>, options: { readonly error: string; readonly retry: M }) => {
  return options.error
    ? h.div
        .class(stack({ gap: '3', alignItems: 'flex-start' }))
        .children(Banner(h, 'error', options.error), ActionButton(h, { label: 'Réessayer', onPress: options.retry }))
    : h.p
        .class(textClass({ tone: 'muted' }))
        .attr('role', 'status')
        .children('Chargement…')
}

export const Empty = <M>(h: Html.H<M>, options: { readonly title: string; readonly description?: string }) => {
  const parts = empty()
  return h.div
    .class(parts.root)
    .children(
      h.p.class(parts.title).children(options.title),
      options.description ? h.p.class(parts.description).children(options.description) : null,
    )
}
