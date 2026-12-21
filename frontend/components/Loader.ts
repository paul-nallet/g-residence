import { Progress } from 'effect/ui/kit'
import type { Html } from 'effect/ui/html'

import { loader } from '../../styled-system/recipes/index.js'

export const Loader = <M>(h: Html.H<M>, options: { readonly key?: string | undefined; readonly label: string }) => {
  const parts = loader()
  return Progress(h, {
    ...(options.key ? { key: options.key } : {}),
    props: { value: null, valueText: options.label },
    view: progress => {
      return progress
        .root(h.div.class(parts.root))
        .children(
          progress.label(h.span.class(parts.label)).children(options.label),
          progress.track(h.div.class(parts.track)).children(progress.indicator(h.div.class(parts.indicator))),
        )
    },
  })
}
