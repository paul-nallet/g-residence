import './styles.css'

import { Effect, Layer } from 'effect'
import { BrowserHost } from 'effect/ui/html'
import { Reactivity } from 'effect/reactivity'
import { FetchHttpClient, HttpClient } from 'effect/http'

import { App } from './app/App.ts'
import { SESSION_EXPIRED } from './lib/api.ts'
import { ApiClient } from './effect/ApiClient.ts'
import { checkForChanges } from './effect/sync.ts'
import { registerServiceWorker } from './lib/serviceWorker.ts'
import { applyTheme, savedTheme, watchInstallPrompt, watchVisualViewport } from './effect/browser.ts'

const root = document.querySelector('#root')
if (!root) throw new Error('Point de montage introuvable.')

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

const theme = savedTheme()
applyTheme(theme)
watchInstallPrompt()
watchVisualViewport()
registerServiceWorker()
window.addEventListener('vite:preloadError', () => window.location.reload())

const main = BrowserHost.mount(App, { theme, origin: window.location.origin }, root, { head: false }).pipe(
  Layer.provide(services),
)

// Les pages chargées à la demande remontent des exigences non inférées : elles n'utilisent que les services fournis ici.
Layer.launch(main as Layer.Layer<never>).pipe(Effect.runFork)
