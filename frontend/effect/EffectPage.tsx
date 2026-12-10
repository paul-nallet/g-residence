import type { Layer } from 'effect'
import { lazy, useEffect, useRef } from 'react'
import type { Component, View } from 'effect/ui'
import { BrowserHost, type Html } from 'effect/ui/html'

import { mountPage, type PageServices } from './runtime.ts'

function EffectPage({ mount }: { mount: (element: Element) => Layer.Layer<never, never, PageServices> }) {
  const container = useRef<HTMLDivElement>(null),
    initial = useRef(mount)
  useEffect(() => {
    const element = container.current
    return element ? mountPage(initial.current(element)) : undefined
  }, [])
  return <div ref={container} style={{ display: 'contents' }} />
}

export const effectPage = <Name extends string, Props, Model, Msg, Events, V extends View.Elements>(
  load: () => Promise<
    Component.Members<Name, Props, Model, Msg, Events, PageServices | Html.Host, V, unknown> & BrowserHost.HtmlRoot<V>
  >,
) => {
  return lazy(async () => {
    const component = await load()
    return {
      default: (props: Props & object) => {
        const input = props as Component.PropsInput<Props, never, never>
        return (
          <EffectPage
            key={JSON.stringify(props)}
            mount={element => BrowserHost.mount(component, input, element, { head: false })}
          />
        )
      },
    }
  })
}
