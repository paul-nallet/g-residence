import { Command } from 'effect/ui'
import { Effect, Schema, Stream } from 'effect'

import { publishCrumb } from '../app/crumb.ts'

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
