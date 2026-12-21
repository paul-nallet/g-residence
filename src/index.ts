import { Effect, Layer } from 'effect'

import { Ids } from './services/Ids.ts'
import { Dates } from './services/Dates.ts'
import { apiHandler } from './server/Http.ts'
import { runScheduled } from './server/Scheduled.ts'
import { Notifications } from './services/Notifications.ts'
import { Database, d1Database, Sql } from './services/Database.ts'

const scheduled = async (controller: ScheduledController, env: Env) => {
  const sql = Sql.layer.pipe(Layer.provide(Layer.succeed(Database, d1Database(env.DB))))
  const layer = Layer.mergeAll(
    Notifications.layer.pipe(Layer.provide([sql, Ids.layer, Dates.layer])),
    Ids.layer,
    Dates.layer,
    sql,
  )
  const scheduledAt = new Date(controller.scheduledTime).toISOString()
  await Effect.runPromise(runScheduled(scheduledAt).pipe(Effect.provide(layer)))
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api')
      return Response.json({ error: 'Route inconnue.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    if (pathname.startsWith('/api/')) return apiHandler(request, env)
    return env.ASSETS.fetch(request)
  },
  scheduled,
} satisfies ExportedHandler<Env>
