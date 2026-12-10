import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { heading, link, text } from '../../styled-system/recipes/index.js'

type TextTone = 'default' | 'muted' | 'danger' | 'success' | 'warning' | 'accent'

export interface TextLookOptions {
  readonly tone?: TextTone | undefined
  readonly size?: 'xs' | 'sm' | 'md' | 'lg' | undefined
  readonly bold?: boolean | undefined
  readonly numeric?: boolean | undefined
}

export const textClass = (look: TextLookOptions = {}) => {
  return text({
    tone: look.tone ?? 'default',
    size: look.size ?? 'sm',
    weight: look.bold ? 'bold' : 'regular',
    numeric: look.numeric === true,
  })
}

export const Text = <M>(h: Html.H<M>, look: TextLookOptions = {}) => h.p.class(textClass(look))
export const Span = <M>(h: Html.H<M>, look: TextLookOptions = {}) => h.span.class(textClass(look))

export const Heading = <M>(h: Html.H<M>, level: 1 | 2 | 3 | 4) => {
  const elements = { 1: h.h1, 2: h.h2, 3: h.h3, 4: h.h4 }
  return elements[level].class(heading({ level: `${level}` }))
}

export const Link = <M, C extends View.Children<M>>(h: Html.H<M>, href: string, children: C) => {
  return h.a.class(link()).attr('href', href).children(children)
}
