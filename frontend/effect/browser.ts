import { Command } from 'effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'

import { today } from '../../src/domain/rules.ts'
import { publishCrumb, subscribeCrumb } from '../app/crumb.ts'

const currentHash = () => {
  const [path = '', query = ''] = window.location.hash.slice(1).split('?')
  return { path, params: new URLSearchParams(query) }
}

export const SetHashParams = Command.make(
  'gresidence/SetHashParams',
  { args: { updates: Schema.Record(Schema.String, Schema.String) } },
  ({ updates }) => {
    return Effect.sync(() => {
      const { path, params } = currentHash()
      for (const [key, value] of Object.entries(updates)) {
        if (value === '') params.delete(key)
        else params.set(key, value)
      }
      const query = params.toString()
      window.history.replaceState(null, '', '#' + path + (query ? '?' + query : ''))
    })
  },
)

export const setHashParams = (updates: Record<string, string>) => SetHashParams.make({ updates }).pipe(Command.asNoop)

export const CopyText = Command.make('gresidence/CopyText', { args: { text: Schema.String } }, ({ text }) => {
  return Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false),
  )
})

export const Navigate = Command.make('gresidence/Navigate', { args: { href: Schema.String } }, ({ href }) => {
  return Effect.sync(() => {
    window.location.hash = href.startsWith('#') ? href.slice(1) : href
  })
})

export const navigate = (href: string) => Navigate.make({ href }).pipe(Command.asNoop)

export const SetCrumb = Command.make('gresidence/SetCrumb', { args: { label: Schema.String } }, ({ label }) => {
  return Effect.sync(() => publishCrumb(label))
})

export const setCrumb = (label: string) => SetCrumb.make({ label }).pipe(Command.asNoop)

export const CurrentRoute = Command.make('gresidence/CurrentRoute', {}, () => {
  return Effect.sync(() => window.location.hash.slice(1))
})

export const STUDIO_CLOSE = 'gresidence:studio-close'

export const CloseStudio = Command.make('gresidence/CloseStudio', {}, () => {
  return Effect.sync(() => {
    window.dispatchEvent(new Event(STUDIO_CLOSE))
  })
})

export const SIGNED_IN = 'gresidence:signed-in'
export const SignedIn = Command.make('gresidence/SignedIn', {}, () => {
  return Effect.sync(() => {
    window.dispatchEvent(new Event(SIGNED_IN))
  })
})

export const WriteSetting = Command.make(
  'gresidence/WriteSetting',
  { args: { key: Schema.String, value: Schema.String } },
  ({ key, value }) => {
    return Effect.sync(() => {
      try {
        localStorage.setItem(key, value)
      } catch {
        return
      }
    })
  },
)

export const DeviceSettings = Schema.Struct({ narrow: Schema.Boolean, setting: Schema.String })

export const deviceSettings = (key: string) => {
  return Stream.fromEffect(
    Effect.sync(() => {
      let setting = ''
      try {
        setting = localStorage.getItem(key) ?? ''
      } catch {
        setting = ''
      }
      return DeviceSettings.make({ narrow: window.matchMedia('(max-width: 767px)').matches, setting })
    }),
  )
}

const listen = <A>(subscribe: (emit: (value: A) => void) => () => void) => {
  return Stream.callback<A>(queue => {
    return Effect.acquireRelease(
      Effect.sync(() => subscribe(value => Queue.offerUnsafe(queue, value))),
      stop => Effect.sync(stop),
    )
  })
}

export const HashRoute = Schema.Struct({ path: Schema.String, query: Schema.String, today: Schema.String })

const readHash = () => {
  const [path = '', query = ''] = window.location.hash.slice(1).split('?')
  return HashRoute.make({ path: path || 'overview', query, today: today() })
}

export const hashChanges = listen<typeof HashRoute.Type>(emit => {
  const notify = () => emit(readHash())
  notify()
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
})

export const windowEvents = (name: string) => {
  return listen<void>(emit => {
    const notify = () => emit()
    window.addEventListener(name, notify)
    return () => window.removeEventListener(name, notify)
  })
}

export const narrowChanges = listen<boolean>(emit => {
  const query = window.matchMedia('(max-width: 767px)')
  const notify = () => emit(query.matches)
  notify()
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
})

export const crumbChanges = listen<string>(subscribeCrumb)

export const openShortcuts = listen<void>(emit => {
  const onKey = (event: KeyboardEvent) => {
    const modifier = event.metaKey || event.ctrlKey
    if (!modifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
    event.preventDefault()
    emit()
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
})

type InstallPrompt = Event & { readonly prompt: () => Promise<void> }
let deferredInstall: InstallPrompt | null = null
const installListeners = new Set<(available: boolean) => void>()
const setInstall = (prompt: InstallPrompt | null) => {
  deferredInstall = prompt
  for (const listener of installListeners) listener(prompt !== null)
}

export const watchInstallPrompt = () => {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    setInstall(event as InstallPrompt)
  })
  window.addEventListener('appinstalled', () => setInstall(null))
}

export const watchVisualViewport = () => {
  const viewport = window.visualViewport
  if (!viewport) return
  const root = document.documentElement.style
  const update = () => {
    root.setProperty('--visual-viewport-top', `${viewport.offsetTop}px`)
    root.setProperty('--visual-viewport-height', `${viewport.height}px`)
  }
  update()
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
}

export const installChanges = listen<boolean>(emit => {
  installListeners.add(emit)
  emit(deferredInstall !== null)
  return () => {
    installListeners.delete(emit)
  }
})

export const InstallApp = Command.make('gresidence/InstallApp', {}, () => {
  return Effect.promise(async () => {
    const prompt = deferredInstall
    if (!prompt) return
    setInstall(null)
    await prompt.prompt()
  })
})

export const GoBack = Command.make('gresidence/GoBack', {}, () => Effect.sync(() => window.history.back()))

export const ThemeMode = Schema.Literals(['light', 'dark', 'system'])
export type ThemeMode = typeof ThemeMode.Type
export const THEME_SETTING = 'gresidence-theme-mode'

export const applyTheme = (mode: ThemeMode) => {
  if (mode === 'system') delete document.documentElement.dataset['theme']
  else document.documentElement.dataset['theme'] = mode
}

export const savedTheme = (): ThemeMode => {
  try {
    return ThemeMode.literals.find(mode => mode === localStorage.getItem(THEME_SETTING)) ?? 'dark'
  } catch {
    return 'dark'
  }
}

export const SetTheme = Command.make('gresidence/SetTheme', { args: { mode: ThemeMode } }, ({ mode }) => {
  return Effect.sync(() => {
    applyTheme(mode)
    try {
      localStorage.setItem(THEME_SETTING, mode)
    } catch {
      return
    }
  })
})

export const ClearInvite = Command.make('gresidence/ClearInvite', {}, () => {
  return Effect.sync(() => {
    if (new URL(window.location.href).searchParams.has('invite')) {
      window.history.replaceState(null, '', window.location.pathname + '#overview')
    }
  })
})

export const inviteToken = () => new URL(window.location.href).searchParams.get('invite') ?? ''
