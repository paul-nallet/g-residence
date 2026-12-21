import { Effect } from 'effect'

import { Dates } from '../services/Dates.ts'
import { addDays, parisTime } from '../domain/rules.ts'
import { Notifications } from '../services/Notifications.ts'

export const runScheduled = (scheduledAt?: string) => {
  return Effect.gen(function* () {
    const notifications = yield* Notifications
    const dates = yield* Dates
    const now = scheduledAt ?? (yield* dates.now)
    if (parisTime(now) !== '06:00') return { run: false as const }
    const today = yield* dates.today
    const day = addDays(today, -1)
    const result = yield* notifications.generate(day)
    return { run: true as const, ...result }
  })
}
