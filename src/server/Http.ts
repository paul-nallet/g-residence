import { Effect, Layer } from 'effect'
import { HttpApiBuilder } from 'effect/http-api'
import { HttpRouter, HttpServer, HttpServerResponse } from 'effect/http'

import { Api } from '../api/Api.ts'
import { SyncLive } from './SyncHttp.ts'
import { Ids } from '../services/Ids.ts'
import { Lots } from '../services/Lots.ts'
import { Sync } from '../services/Sync.ts'
import { StockLive } from './StockHttp.ts'
import { SkillsLive } from './SkillsHttp.ts'
import { VisitsLive } from './VisitsHttp.ts'
import { Stays } from '../services/Stays.ts'
import { Stock } from '../services/Stock.ts'
import { MetersLive } from './MetersHttp.ts'
import { Dates } from '../services/Dates.ts'
import { Skills } from '../services/Skills.ts'
import { Visits } from '../services/Visits.ts'
import { Agenda } from '../services/Agenda.ts'
import { Meters } from '../services/Meters.ts'
import { Studio } from '../services/Studio.ts'
import { RevenueLive } from './RevenueHttp.ts'
import { Revenue } from '../services/Revenue.ts'
import { CleaningLive } from './CleaningHttp.ts'
import { FeedbackLive } from './FeedbackHttp.ts'
import { Accounts } from '../services/Accounts.ts'
import { Cleaning } from '../services/Cleaning.ts'
import { Feedback } from '../services/Feedback.ts'
import { TechnicalLive } from './TechnicalHttp.ts'
import { Technical } from '../services/Technical.ts'
import { schemaErrorsAsBadRequest } from './errors.ts'
import { NotificationsLive } from './NotificationsHttp.ts'
import { Notifications } from '../services/Notifications.ts'
import { StudioEventsLive, StudioLive } from './StudioHttp.ts'
import { memoryReadCache, withReadCache } from './ReadCache.ts'
import { anthropicProvider } from '../services/anthropicProvider.ts'
import { Database, d1Database, Sql, type DatabasePort } from '../services/Database.ts'
import { AiPort, AiProvider, unavailableAi, type AiProviderPort } from '../services/AiProvider.ts'
import { AuthLive, AuthorizationLive, ManagementLive, SameOriginLive, TeamLive } from './AccountsHttp.ts'
import {
  BuildingsLive,
  CalendarLive,
  InspectionsLive,
  LotsLive,
  NoticesLive,
  ReportsLive,
  StaysLive,
} from './ResidenceHttp.ts'

export { SESSION_COOKIE } from './AccountsHttp.ts'

const SystemLive = HttpApiBuilder.group(Api, 'system', handlers => {
  return handlers.handle('health', () => {
    return Effect.succeed({ application: 'gresidence' as const, status: 'ready' as const, stage: 'v1' as const })
  })
})

export const PlatformLive = Layer.mergeAll(Ids.layer, Dates.layer)

export const createApiHandler = (
  db: DatabasePort,
  adminEmail = '',
  ai: AiProviderPort = unavailableAi,
  platform: Layer.Layer<Ids | Dates> = PlatformLive,
) => {
  const sql = Sql.layer.pipe(Layer.provide(Layer.succeed(Database, db)))
  const skills = Skills.layer.pipe(Layer.provide([sql, platform]))
  const notifications = Notifications.layer.pipe(Layer.provide([sql, platform]))
  const domain = Layer.mergeAll(
    Accounts.layer(adminEmail),
    Lots.layer.pipe(Layer.provideMerge(Agenda.layer)),
    Stays.layer,
    Meters.layer,
    Revenue.layer,
    Stock.layer.pipe(Layer.provideMerge(skills)),
    notifications,
    Cleaning.layer,
    Technical.layer,
    Visits.layer,
    Feedback.layer,
    Sync.layer,
  ).pipe(Layer.provide([sql, platform]))
  const services = Studio.layer.pipe(
    Layer.provide(AiProvider.layer.pipe(Layer.provide(Layer.succeed(AiPort, ai)))),
    Layer.provide(platform),
    Layer.provideMerge(domain),
    Layer.provide(sql),
  )
  const api = HttpApiBuilder.layer(Api).pipe(
    Layer.provide([
      SystemLive,
      AuthLive,
      TeamLive,
      BuildingsLive,
      LotsLive,
      StaysLive,
      NoticesLive,
      InspectionsLive,
      CalendarLive,
      ReportsLive,
      MetersLive,
      RevenueLive,
      StockLive,
      NotificationsLive,
      SkillsLive,
      CleaningLive,
      TechnicalLive,
      VisitsLive,
      FeedbackLive,
      StudioLive,
      StudioEventsLive,
      SyncLive,
    ]),
    Layer.provide([AuthorizationLive, ManagementLive, SameOriginLive]),
    Layer.provide(services),
  )
  const unknown = HttpRouter.add(
    '*',
    '/api/*',
    HttpServerResponse.jsonUnsafe({ error: 'Route inconnue.' }, { status: 404 }),
  )
  const noStore = HttpRouter.middleware(
    effect => Effect.map(schemaErrorsAsBadRequest(effect), HttpServerResponse.setHeader('Cache-Control', 'no-store')),
    { global: true },
  )
  return HttpRouter.toWebHandler(Layer.mergeAll(api, unknown, noStore).pipe(Layer.provide(HttpServer.layerServices)), {
    disableLogger: true,
  })
}
const aiFromEnv = (env: { AI_PROVIDER: string; AI_MODEL: string; AI_API_KEY?: string }): AiProviderPort => {
  return env.AI_PROVIDER === 'anthropic' && env.AI_API_KEY
    ? anthropicProvider({ apiKey: env.AI_API_KEY, model: env.AI_MODEL })
    : unavailableAi
}
const handlers = new WeakMap<Env, (request: Request) => Promise<Response>>()
export const apiHandler = (request: Request, env: Env) => {
  let handler = handlers.get(env)
  if (!handler) {
    const db = d1Database(env.DB)
    handler = withReadCache(createApiHandler(db, env.ADMIN_EMAIL, aiFromEnv(env)).handler, db, memoryReadCache())
    handlers.set(env, handler)
  }
  return handler(request)
}
