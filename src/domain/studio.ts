import { Schema } from 'effect'

import { LotProposal } from './lots.ts'
import { ReadingInput } from './meters.ts'
import { CleaningStatusInput } from './cleaning.ts'
import { LotIssues, PendingIntervention } from './technical.ts'
import { StockProposal, StockItem, StockLevels, MovementYear, StockLevelFilter, TrendYear } from './stock.ts'

export const StudioMessage = Schema.Struct({
  role: Schema.Literals(['user', 'assistant']),
  content: Schema.String.check(
    Schema.isMinLength(1, { message: 'Message vide.' }),
    Schema.isMaxLength(8000, { message: 'Message trop long (8 000 caractères maximum).' }),
  ),
})
export type StudioMessage = typeof StudioMessage.Type
const reference = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100))
export const StockNavigation = Schema.Union([
  Schema.TaggedStruct('Item', { id: reference, year: Schema.optionalKey(TrendYear), flows: Schema.Boolean }),
  Schema.TaggedStruct('List', {
    view: Schema.String.check(Schema.isMaxLength(100)),
    category: Schema.String.check(Schema.isMaxLength(100)),
    q: Schema.String.check(Schema.isMaxLength(200)),
    level: StockLevelFilter,
    page: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 })),
  }),
])
export type StockNavigation = typeof StockNavigation.Type
export const stockFilters = (params: URLSearchParams) => {
  const page = Number(params.get('page'))
  return {
    view: params.get('vue') ?? '',
    category: params.get('categorie') ?? '',
    q: params.get('q') ?? '',
    level: StockLevelFilter.literals.find(level => level === params.get('niveau')) ?? 'all',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  } as const
}
export const stockDisplay = (params: URLSearchParams) => {
  const year = Number(params.get('annee'))
  return { flows: params.get('graphique') === 'mouvements', ...(Schema.is(TrendYear)(year) ? { year } : {}) }
}
export const stockNavigation = (route: string): StockNavigation | undefined => {
  const [path = '', query = ''] = route.split('?')
  const [section, id, extra] = path.split('/')
  if (section !== 'stock' || extra !== undefined) return undefined
  const params = new URLSearchParams(query)
  return id ? { _tag: 'Item', id, ...stockDisplay(params) } : { _tag: 'List', ...stockFilters(params) }
}

export const StudioInput = Schema.Struct({
  messages: Schema.Array(StudioMessage).check(
    Schema.isMinLength(1, { message: 'Posez une question.' }),
    Schema.isMaxLength(40, { message: 'Conversation trop longue. Recommencez une conversation.' }),
  ),
  skill: Schema.optionalKey(Schema.Literal('stocks')),
  stock: Schema.optionalKey(StockNavigation),
  route: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
})
export const StockSource = Schema.Struct({
  id: StockItem.fields.id,
  name: StockItem.fields.name,
  unit: StockItem.fields.unit,
  threshold: StockItem.fields.threshold,
  quantity: StockItem.fields.quantity,
})
export const StockContext = Schema.Struct({
  skill: Schema.Literal('stocks'),
  version: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  at: Schema.String,
  item: Schema.optionalKey(StockSource),
  year: Schema.optionalKey(TrendYear),
  flows: Schema.optionalKey(Schema.Boolean),
  viewName: Schema.optionalKey(Schema.String),
  categoryName: Schema.optionalKey(Schema.String),
  searchActive: Schema.optionalKey(Schema.Boolean),
  level: Schema.optionalKey(StockLevelFilter),
  page: Schema.optionalKey(Schema.Number),
})
export type StockContext = typeof StockContext.Type
export const StockSnapshot = Schema.Struct({
  items: Schema.Array(StockSource),
  levels: StockLevels,
  total: Schema.Number,
  q: Schema.String,
  view: Schema.String,
  category: Schema.String,
  level: StockLevelFilter,
  page: Schema.Number,
  at: Schema.String,
})
export const StockTrendSource = Schema.Struct({
  item: StockSource,
  trend: MovementYear,
  flows: Schema.Boolean,
  at: Schema.String,
})
export const StudioActionInfo = Schema.Struct({
  group: Schema.String,
  endpoint: Schema.String,
  label: Schema.String,
  method: Schema.String,
  path: Schema.String,
  fields: Schema.Array(Schema.String),
})
export type StudioActionInfo = typeof StudioActionInfo.Type
export const StudioStep = Schema.Struct({
  tool: Schema.String,
  label: Schema.String,
  ok: Schema.Boolean,
  issues: Schema.optionalKey(LotIssues),
  pending: Schema.optionalKey(PendingIntervention),
  lot: Schema.optionalKey(LotProposal),
  stock: Schema.optionalKey(StockSnapshot),
  trend: Schema.optionalKey(StockTrendSource),
})
export type StudioStep = typeof StudioStep.Type
export const StudioProposal = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('stock_movement'),
    summary: Schema.String,
    draft: StockProposal,
  }),
  Schema.Struct({
    kind: Schema.Literal('meter_reading'),
    summary: Schema.String,
    meterId: Schema.String,
    reading: ReadingInput,
  }),
  Schema.Struct({
    kind: Schema.Literal('cleaning_status'),
    summary: Schema.String,
    taskId: Schema.String,
    status: CleaningStatusInput,
  }),
  Schema.Struct({
    kind: Schema.Literal('action'),
    summary: Schema.String,
    group: Schema.String,
    endpoint: Schema.String,
    request: Schema.Record(Schema.String, Schema.Unknown),
  }),
])
export type StudioProposal = typeof StudioProposal.Type
export const StudioReply = Schema.Struct({
  context: Schema.optionalKey(StockContext),
  text: Schema.String,
  steps: Schema.Array(StudioStep),
  proposals: Schema.Array(StudioProposal),
})
export type StudioReply = typeof StudioReply.Type
export const StudioStreamEvent = Schema.Union([
  Schema.TaggedStruct('TextDelta', { text: Schema.String }),
  Schema.TaggedStruct('Finished', { reply: StudioReply }),
  Schema.TaggedStruct('Failed', { error: Schema.String }),
])
export type StudioStreamEvent = typeof StudioStreamEvent.Type
export const StudioStatus = Schema.Struct({
  available: Schema.Boolean,
  provider: Schema.String,
  model: Schema.String,
  actions: Schema.Array(StudioActionInfo),
})

export class AiUnavailable extends Schema.TaggedError<AiUnavailable>()('AiUnavailable', {}) {}
export class AiFailed extends Schema.TaggedError<AiFailed>()('AiFailed', { reason: Schema.String }) {}
export class AiTooManySteps extends Schema.TaggedError<AiTooManySteps>()('AiTooManySteps', {}) {}
export class StudioQuotaExceeded extends Schema.TaggedError<StudioQuotaExceeded>()('StudioQuotaExceeded', {}) {}
export type StudioError = AiUnavailable | AiFailed | AiTooManySteps | StudioQuotaExceeded

export const MAX_STUDIO_CALLS = 12
export const MAX_STUDIO_STEPS = 8
export const MAX_TOOL_RESULT = 12000
export const MAX_STUDIO_REQUESTS_PER_DAY = 30
