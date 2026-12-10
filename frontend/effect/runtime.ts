import { Reactivity } from 'effect/reactivity'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { Effect, Fiber, Layer, ManagedRuntime } from 'effect'

import { publishCrumb } from '../app/crumb.ts'
import { SESSION_EXPIRED } from '../lib/api.ts'
import { ApiClient, residenceKeys } from './ApiClient.ts'
import { checkForChanges, subscribeToChanges } from '../lib/sync.ts'

export type PageServices = ApiClient | Reactivity.Reactivity

const notify = (response: { readonly status: number; readonly request: { readonly method: string } }) => {
  return Effect.sync(() => {
    if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED))
    else if (response.request.method !== 'GET' && response.status < 400) void checkForChanges()
  })
}

const services = Layer.mergeAll(
  Reactivity.layer,
  ApiClient.layer({ baseUrl: window.location.origin, transformClient: HttpClient.tap(notify) }).pipe(
    Layer.provide(FetchHttpClient.layer),
  ),
)

const runtime = ManagedRuntime.make(services)

export const mountPage = (page: Layer.Layer<never, never, PageServices>) => {
  const fiber = runtime.runFork(Layer.launch(page))
  const unsubscribe = subscribeToChanges(() => {
    runtime.runFork(Reactivity.invalidate(residenceKeys))
  })
  return () => {
    unsubscribe()
    publishCrumb('')
    runtime.runFork(Fiber.interrupt(fiber))
  }
}
