import type { Html } from 'effect/ui/html'
import { Progress as KitProgress } from 'effect/ui/kit'

import { progress } from '../../styled-system/recipes/index.js'

export const Progress = <M>(
  h: Html.H<M>,
  options: { readonly key: string; readonly label: string; readonly value: number; readonly max: number },
) => {
  const parts = progress()
  return KitProgress(h, {
    key: options.key,
    props: { value: options.value, max: options.max, valueText: options.value + '/' + options.max },
    view: bar => {
      return bar
        .root(h.div.class(parts.root))
        .children(
          bar.label(h.span.class(parts.label)).children(options.label),
          bar.value(h.span.class(parts.value)),
          bar.track(h.div.class(parts.track)).children(bar.indicator(h.div.class(parts.indicator))),
        )
    },
  })
}
