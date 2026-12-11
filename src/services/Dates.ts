import { Clock, Context, DateTime, Duration, Effect, Layer, Option } from 'effect'

import { parisDate } from '../domain/rules.ts'

const STAMP_WINDOW = Duration.days(7)

const fromMillis = (currentMillis: Effect.Effect<number>) => {
  const current = Effect.map(currentMillis, millis => DateTime.makeUnsafe(millis))
  return {
    now: Effect.map(current, DateTime.formatIso),
    today: Effect.map(current, parisDate),
    later: (duration: Duration.Input) => {
      return Effect.map(current, instant => DateTime.formatIso(DateTime.addDuration(instant, duration)))
    },
    stamp: (at?: string) => {
      return Effect.map(currentMillis, millis => {
        const claimedMillis = Option.match(at ? DateTime.make(at) : Option.none(), {
          onNone: () => Number.NaN,
          onSome: DateTime.toEpochMillis,
        })
        const valid = claimedMillis <= millis && claimedMillis >= millis - Duration.toMillis(STAMP_WINDOW)
        return DateTime.formatIso(DateTime.makeUnsafe(valid ? claimedMillis : millis))
      })
    },
  }
}

const make = Effect.succeed(fromMillis(Clock.currentTimeMillis))

export class Dates extends Context.Service<Dates, Effect.Success<typeof make>>()('gresidence/Dates') {
  static readonly layer = Layer.effect(Dates, make)

  static readonly fixed = (instant: string) => {
    return Layer.succeed(Dates, fromMillis(Effect.succeed(DateTime.toEpochMillis(DateTime.makeUnsafe(instant)))))
  }
}
