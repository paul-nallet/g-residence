import { Effect, Schema } from 'effect'

import { Stock } from './Stock.ts'
import { Dates } from './Dates.ts'
import { Skills } from './Skills.ts'
import { tool } from './StudioTool.ts'
import { CurrentUser } from '../domain/CurrentUser.ts'
import { MovementFields, StockLevelFilter, TrendYear } from '../domain/stock.ts'
import {
  type StockContext,
  type StockNavigation,
  type StudioStep,
  StockSnapshot,
  StockSource,
  StockTrendSource,
} from '../domain/studio.ts'

const searchInput = Schema.Struct({
  q: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  level: Schema.optionalKey(StockLevelFilter),
  alert: Schema.optionalKey(Schema.Boolean),
  page: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 }))),
})
const itemId = Schema.optionalKey(StockSource.fields.id)
const trendInput = Schema.Struct({
  itemId,
  year: Schema.optionalKey(TrendYear),
  flows: Schema.optionalKey(Schema.Boolean),
})
const prepareInput = Schema.Struct({
  itemId,
  movement: Schema.Struct({
    ...MovementFields,
    occurred_on: Schema.optionalKey(MovementFields.occurred_on),
    comment: Schema.optionalKey(MovementFields.comment),
  }),
})
export class StockSelectionRequired extends Schema.TaggedError<StockSelectionRequired>()(
  'StockSelectionRequired',
  {},
) {}
const target = (steps: readonly StudioStep[], active?: string) => {
  const search = steps.findLast(step => step.tool === 'stocks')
  if (!search) return active
  const result = search.stock
  const id = result?.total === 1 ? result.items[0]?.id : undefined
  return active && id !== active ? undefined : id
}

export const makeStockSkill = Effect.gen(function* () {
  const stock = yield* Stock
  const dates = yield* Dates
  const skills = yield* Skills
  const resolve = Effect.fn('StockSkill.resolve')(function* (navigation?: StockNavigation) {
    const me = yield* CurrentUser
    const procedure = yield* skills.published(me.residenceId)
    const base = { skill: 'stocks', version: procedure.version, at: yield* dates.now } as const
    if (!navigation) return base
    if (navigation._tag === 'Item') {
      const item = yield* Schema.decodeUnknownEffect(StockSource)(yield* stock.item(navigation.id))
      const year = navigation.year ?? Number((yield* dates.today).slice(0, 4))
      return { ...base, item, year, flows: navigation.flows }
    }
    const { view, category, q, level, page } = navigation
    const list = { ...base, level, page, searchActive: !!q }
    if (!view && !category) return list
    return { ...list, ...(yield* stock.selection(view, category)) }
  })
  const toolsFor = (
    navigation: StockNavigation | undefined,
    context: StockContext | undefined,
    steps: readonly StudioStep[],
    today: string,
  ) => {
    const filters = navigation?._tag === 'List' ? navigation : undefined
    const active = context?.item?.id
    const search = tool(
      'stocks',
      'Lecture des stocks',
      'Répartition et articles dans la vue et la catégorie actives. Conserve les filtres omis. level out = rupture, low = faible, alert = les deux. 20 par page.',
      searchInput,
      input => {
        return Effect.gen(function* () {
          const q = input.q ?? filters?.q ?? ''
          const level = input.level ?? (input.alert ? 'alert' : (filters?.level ?? 'all'))
          const view = filters?.view ?? ''
          const category = filters?.category ?? ''
          const changed = q !== (filters?.q ?? '') || level !== filters?.level
          const page = input.page ?? (changed ? 1 : (filters?.page ?? 1))
          const { items, levels, total } = yield* stock.list({ q, level, page, view, category })
          return yield* Schema.decodeUnknownEffect(StockSnapshot)({
            items,
            levels,
            total,
            q,
            level,
            page,
            view,
            category,
            at: yield* dates.now,
          })
        })
      },
    )
    const trend = tool(
      'evolution_stock',
      'Évolution du stock',
      'Graphique annuel de l’article vérifié. Sur une fiche, omettre itemId et year pour garder le contexte. flows=true pour les mouvements, false pour le niveau.',
      trendInput,
      input => {
        return Effect.gen(function* () {
          const id =
            target(steps, active) ?? (!active && !steps.some(step => step.tool === 'stocks') ? input.itemId : undefined)
          if (!id || (input.itemId !== undefined && input.itemId !== id)) return yield* new StockSelectionRequired()
          const item = yield* stock.item(id)
          const year = input.year ?? context?.year ?? Number(today.slice(0, 4))
          const flows = input.flows ?? context?.flows ?? false
          const data = yield* stock.trend(item.id, year)
          return yield* Schema.decodeUnknownEffect(StockTrendSource)({ item, trend: data, flows, at: yield* dates.now })
        })
      },
    )
    const prepare = tool(
      'proposer_mouvement_stock',
      'Proposition de mouvement de stock',
      'Prépare un brouillon privé pour la fiche active ou le résultat unique de stocks. Quantité entière, date facultative par défaut aujourd’hui. Confirmation réservée au gestionnaire.',
      prepareInput,
      (input, propose) => {
        return Effect.gen(function* () {
          const id = target(steps, active)
          if (!id || (input.itemId !== undefined && input.itemId !== id)) return yield* new StockSelectionRequired()
          const { kind, quantity, occurred_on = today, comment = '' } = input.movement
          const draft = yield* stock.prepare(id, { kind, quantity, occurred_on, comment })
          const verb = { in: 'Entrée de', out: 'Sortie de', count: 'Inventaire à' }[kind]
          propose({
            kind: 'stock_movement',
            draft,
            summary: `${verb} ${quantity} ${draft.unit} · ${draft.name} · ${occurred_on} · Stock ${draft.quantity_before} → ${draft.quantity_after}`,
          })
          return 'Mouvement préparé, en attente de confirmation.'
        })
      },
    )
    return [search, trend, prepare]
  }
  return { resolve, toolsFor }
})
