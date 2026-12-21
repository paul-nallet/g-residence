import { Context, Effect, Layer, Schema } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { Skills } from './Skills.ts'
import type { Me } from '../domain/accounts.ts'
import { manager } from '../domain/CurrentUser.ts'
import { InvalidInput } from '../domain/errors.ts'
import { makeStockProposals } from './StockProposals.ts'
import { parseStringList, toJson } from '../domain/json.ts'
import { folded, onViolation, searchPattern, sql, Sql } from './Database.ts'
import {
  MAX_ITEM_CATEGORIES,
  MAX_QUANTITY,
  MAX_VIEW_CATEGORIES,
  MAX_VIEWS,
  type Movement,
  movementDelta,
  type MovementInput,
  type MovementKind,
  movementYear,
  PAGE_SIZE,
  StockCategoryNotFound,
  StockInsufficient,
  type StockItem,
  type StockPlan,
  quantityAfter,
  type StockItemCreate,
  type StockItemInput,
  StockItemNameTaken,
  StockItemNotFound,
  StockListQuery,
  type StockLevels,
  type StockViewInput,
  StockViewNameTaken,
  StockViewNotFound,
  uniqueCategoryNames,
} from '../domain/stock.ts'

type ItemRow = Omit<StockItem, 'categories'> & { categories: string }
const level = `CASE WHEN i.quantity=0 THEN 'out' WHEN i.quantity<=i.threshold THEN 'low' ELSE 'ok' END`
const categoryNames = `(SELECT json_group_array(name) FROM (SELECT c.name FROM stock_item_categories l JOIN stock_categories c ON c.id=l.category_id AND c.residence_id=l.residence_id
  WHERE l.item_id=i.id AND l.residence_id=i.residence_id ORDER BY c.name COLLATE NOCASE))`
const parseCategories = <A extends { categories: string }>(row: A) => {
  return {
    ...row,
    categories: parseStringList(row.categories),
  }
}

const cleanItem = Effect.fn('Stock.cleanItem')(function* (input: typeof StockItemInput.Type) {
  const categories = uniqueCategoryNames(input.categories)
  if (categories.length > MAX_ITEM_CATEGORIES)
    return yield* new InvalidInput({ message: 'Vingt catégories au maximum par article.' })
  return { name: input.name, categories, unit: input.unit, threshold: input.threshold }
})
const linkCategories = (uuid: () => string, me: Me, itemId: string, categories: readonly string[]) => {
  return [
    sql('DELETE FROM stock_item_categories WHERE item_id=? AND residence_id=?', itemId, me.residenceId),
    ...categories.flatMap(name => {
      return [
        sql('INSERT OR IGNORE INTO stock_categories(id,residence_id,name) VALUES(?,?,?)', uuid(), me.residenceId, name),
        sql(
          'INSERT INTO stock_item_categories(residence_id,item_id,category_id) SELECT residence_id,?,id FROM stock_categories WHERE residence_id=? AND name=?',
          itemId,
          me.residenceId,
          name,
        ),
      ]
    }),
  ]
}
const itemChange = (uuid: () => string, me: Me, at: string, itemId: string, before: unknown, after: unknown) => {
  return sql(
    'INSERT INTO stock_item_changes(id,residence_id,item_id,actor_id,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?)',
    uuid(),
    me.residenceId,
    itemId,
    me.id,
    before === null ? null : toJson(before),
    toJson(after),
    at,
  )
}
const movementStatements = (
  uuid: () => string,
  me: Me,
  at: string,
  itemId: string,
  input: typeof MovementInput.Type,
) => {
  const delta = movementDelta(input.kind, input.quantity)
  return [
    sql(
      `INSERT INTO stock_movements(id,residence_id,item_id,kind,delta,quantity_after,occurred_on,comment,actor_id,created_at,cleaning_task_id)
      SELECT ?,residence_id,id,?,COALESCE(?,?-quantity),COALESCE(quantity+?,?),?,?,?,?,? FROM stock_items WHERE id=? AND residence_id=?`,
      uuid(),
      input.kind,
      delta,
      input.quantity,
      delta,
      input.quantity,
      input.occurred_on,
      input.comment,
      me.id,
      at,
      input.cleaning_task_id ?? null,
      itemId,
      me.residenceId,
    ),
    sql(
      'UPDATE stock_items SET quantity=COALESCE(quantity+?,?) WHERE id=? AND residence_id=?',
      delta,
      input.quantity,
      itemId,
      me.residenceId,
    ),
  ]
}
const itemNameTaken = onViolation('UNIQUE constraint failed: stock_items.', () => new StockItemNameTaken())

type ListQuery = Schema.Struct<typeof StockListQuery>['Type']

const make = Effect.gen(function* () {
  const ids = yield* Ids
  const dates = yield* Dates
  const db = yield* Sql
  const skills = yield* Skills

  const find = Effect.fn('Stock.find')(function* (id: string) {
    const me = yield* manager
    const item = yield* db.first<{
      name: string
      categories: string
      unit: string
      threshold: number
    }>(
      sql(
        `SELECT i.name,${categoryNames} AS categories,i.unit,i.threshold FROM stock_items i WHERE i.id=? AND i.residence_id=?`,
        id,
        me.residenceId,
      ),
    )
    if (!item) return yield* new StockItemNotFound()
    return { me, before: parseCategories(item) }
  })
  const findView = Effect.fn('Stock.findView')(function* (me: Me, viewId: string) {
    const view = yield* db.first<{ id: string }>(
      sql('SELECT id FROM stock_views WHERE id=? AND residence_id=?', viewId, me.residenceId),
    )
    if (!view) return yield* new StockViewNotFound()
  })

  const selection = Effect.fn('Stock.selection')(function* (view: string, category: string) {
    const me = yield* manager
    const names = yield* db.first<{ viewName: string | null; categoryName: string | null }>(
      sql(
        `SELECT v.name AS viewName,c.name AS categoryName FROM (SELECT ? AS residence_id) r
       LEFT JOIN stock_views v ON v.residence_id=r.residence_id AND v.id=?
       LEFT JOIN stock_categories c ON c.residence_id=r.residence_id AND c.id=?
       WHERE v.id IS NULL OR c.id IS NULL OR EXISTS(
         SELECT 1 FROM stock_view_categories l WHERE l.residence_id=r.residence_id AND l.view_id=v.id AND l.category_id=c.id)`,
        me.residenceId,
        view,
        category,
      ),
    )
    if (view && !names?.viewName) return yield* new StockViewNotFound()
    if (category && !names?.categoryName) return yield* new StockCategoryNotFound()
    return {
      ...(names?.viewName ? { viewName: names.viewName } : {}),
      ...(names?.categoryName ? { categoryName: names.categoryName } : {}),
    }
  })
  const list = Effect.fn('Stock.list')(function* (input: ListQuery) {
    const me = yield* manager
    const start = ((input.page ?? 1) - 1) * PAGE_SIZE
    const search = searchPattern(input.q)
    const category = input.category ?? '',
      view = input.view ?? ''
    const inCategory = `(?='' OR EXISTS(SELECT 1 FROM stock_item_categories l WHERE l.item_id=i.id AND l.residence_id=i.residence_id AND l.category_id=?))`
    const inView = `(?='' OR EXISTS(SELECT 1 FROM stock_item_categories l JOIN stock_view_categories v ON v.category_id=l.category_id AND v.residence_id=l.residence_id
        WHERE l.item_id=i.id AND l.residence_id=i.residence_id AND v.view_id=?))`
    const scope = `i.residence_id=? AND ${inView} AND ${inCategory}`
    const scopeValues = [me.residenceId, view, view, category, category]
    const matching = `${scope} AND (${folded('i.name')} LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM stock_item_categories l JOIN stock_categories c ON c.id=l.category_id AND c.residence_id=l.residence_id
        WHERE l.item_id=i.id AND l.residence_id=i.residence_id AND ${folded('c.name')} LIKE ? ESCAPE '\\'))`
    const values = [...scopeValues, search, search]
    const selected = input.level ?? 'all'
    const filter = `${matching} AND (?='all' OR (?='alert' AND i.quantity<=i.threshold) OR ${level}=?)`
    const [rows, levels, categories, views] = yield* Effect.all([
      db.all<ItemRow>(
        sql(
          `SELECT i.id,i.name,${categoryNames} AS categories,i.unit,i.threshold,i.quantity,${level} AS level FROM stock_items i WHERE ${filter}
          ORDER BY CASE ${level} WHEN 'out' THEN 0 WHEN 'low' THEN 1 ELSE 2 END,i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?`,
          ...values,
          selected,
          selected,
          selected,
          PAGE_SIZE,
          start,
        ),
      ),
      db.first<StockLevels>(
        sql(
          `SELECT COUNT(*) FILTER(WHERE quantity=0) AS out,
        COUNT(*) FILTER(WHERE quantity>0 AND quantity<=threshold) AS low,
        COUNT(*) FILTER(WHERE quantity>threshold) AS ok FROM stock_items i WHERE ${matching}`,
          ...values,
        ),
      ),
      db.all<{ id: string; name: string }>(
        sql(
          `SELECT c.id,c.name FROM stock_categories c WHERE c.residence_id=?
          AND (EXISTS(SELECT 1 FROM stock_item_categories l WHERE l.residence_id=c.residence_id AND l.category_id=c.id) OR EXISTS(SELECT 1 FROM stock_view_categories v WHERE v.residence_id=c.residence_id AND v.category_id=c.id))
          ORDER BY c.name COLLATE NOCASE`,
          me.residenceId,
        ),
      ),
      db.all<{ id: string; name: string; categories: string; low: number }>(
        sql(
          `SELECT s.id,s.name,(SELECT json_group_array(category_id) FROM stock_view_categories v WHERE v.residence_id=s.residence_id AND v.view_id=s.id) AS categories,
          (SELECT COUNT(*) FROM stock_items i WHERE i.residence_id=s.residence_id AND ${level}<>'ok' AND EXISTS(SELECT 1 FROM stock_item_categories l
            JOIN stock_view_categories v ON v.category_id=l.category_id AND v.residence_id=l.residence_id WHERE l.residence_id=i.residence_id AND l.item_id=i.id AND v.view_id=s.id)) AS low
          FROM stock_views s WHERE s.residence_id=? ORDER BY s.name COLLATE NOCASE`,
          me.residenceId,
        ),
      ),
    ])
    const counts = levels ?? { ok: 0, out: 0, low: 0 }
    const low = counts.low + counts.out
    const totals = { ...counts, alert: low, all: low + counts.ok }
    return {
      items: rows.map(parseCategories),
      total: totals[selected],
      levels: counts,
      low,
      categories,
      views: views.map(parseCategories),
    }
  })

  const saveView = Effect.fn('Stock.saveView')(function* (viewId: string | null, input: typeof StockViewInput.Type) {
    const me = yield* manager
    const categories = [...new Set(input.categories)]
    if (categories.length > MAX_VIEW_CATEGORIES)
      return yield* new InvalidInput({ message: 'Cinquante catégories au maximum par vue.' })
    if (viewId) yield* findView(me, viewId)
    else {
      const count = yield* db.first<{ total: number }>(
        sql('SELECT COUNT(*) AS total FROM stock_views WHERE residence_id=?', me.residenceId),
      )
      if ((count?.total ?? 0) >= MAX_VIEWS) return yield* new InvalidInput({ message: 'Huit vues au maximum.' })
    }
    const known = yield* db.all<{ id: string }>(
      sql(
        `SELECT id FROM stock_categories WHERE residence_id=? AND id IN (${categories.map(() => '?').join(',')})`,
        me.residenceId,
        ...categories,
      ),
    )
    if (known.length !== categories.length) return yield* new StockCategoryNotFound()
    const id = viewId ?? ids.uuid()
    yield* db
      .batch([
        viewId
          ? sql('UPDATE stock_views SET name=? WHERE id=? AND residence_id=?', input.name, id, me.residenceId)
          : sql('INSERT INTO stock_views(id,residence_id,name) VALUES(?,?,?)', id, me.residenceId, input.name),
        sql('DELETE FROM stock_view_categories WHERE view_id=? AND residence_id=?', id, me.residenceId),
        ...categories.map(category => {
          return sql(
            'INSERT INTO stock_view_categories(residence_id,view_id,category_id) VALUES(?,?,?)',
            me.residenceId,
            id,
            category,
          )
        }),
      ])
      .pipe(onViolation('UNIQUE constraint failed: stock_views.', () => new StockViewNameTaken()))
    return { ok: true }
  })

  const removeView = Effect.fn('Stock.removeView')(function* (viewId: string) {
    const me = yield* manager
    yield* findView(me, viewId)
    yield* db.batch([
      sql('DELETE FROM stock_view_categories WHERE view_id=? AND residence_id=?', viewId, me.residenceId),
      sql('DELETE FROM stock_views WHERE id=? AND residence_id=?', viewId, me.residenceId),
    ])
    return { ok: true }
  })

  const item = Effect.fn('Stock.item')(function* (id: string) {
    const me = yield* manager
    const row = yield* db.first<ItemRow>(
      sql(
        `SELECT i.id,i.name,${categoryNames} AS categories,i.unit,i.threshold,i.quantity,${level} AS level FROM stock_items i WHERE i.id=? AND i.residence_id=?`,
        id,
        me.residenceId,
      ),
    )
    if (!row) return yield* new StockItemNotFound()
    return parseCategories(row)
  })

  const create = Effect.fn('Stock.create')(function* (input: typeof StockItemCreate.Type) {
    const me = yield* manager
    const cleaned = yield* cleanItem(input),
      id = ids.uuid(),
      at = yield* dates.now
    yield* db
      .batch([
        sql(
          'INSERT INTO stock_items(id,residence_id,name,unit,threshold) VALUES(?,?,?,?,?)',
          id,
          me.residenceId,
          cleaned.name,
          cleaned.unit,
          cleaned.threshold,
        ),
        ...linkCategories(ids.uuid, me, id, cleaned.categories),
        itemChange(ids.uuid, me, at, id, null, cleaned),
        ...(input.initial > 0
          ? movementStatements(ids.uuid, me, at, id, {
              kind: 'count',
              quantity: input.initial,
              occurred_on: yield* dates.today,
              comment: 'Stock initial',
            })
          : []),
      ])
      .pipe(itemNameTaken)
    return { ok: true }
  })

  const update = Effect.fn('Stock.update')(function* (id: string, input: typeof StockItemInput.Type) {
    const { me, before } = yield* find(id)
    const cleaned = yield* cleanItem(input)
    const at = yield* dates.now
    yield* db
      .batch([
        sql(
          'UPDATE stock_items SET name=?,unit=?,threshold=? WHERE id=? AND residence_id=?',
          cleaned.name,
          cleaned.unit,
          cleaned.threshold,
          id,
          me.residenceId,
        ),
        ...linkCategories(ids.uuid, me, id, cleaned.categories),
        itemChange(ids.uuid, me, at, id, before, cleaned),
      ])
      .pipe(itemNameTaken)
    return { ok: true }
  })

  const setThreshold = Effect.fn('Stock.setThreshold')(function* (id: string, threshold: number) {
    const { me, before } = yield* find(id)
    yield* db.batch([
      sql('UPDATE stock_items SET threshold=? WHERE id=? AND residence_id=?', threshold, id, me.residenceId),
      itemChange(ids.uuid, me, yield* dates.now, id, before, { ...before, threshold }),
    ])
    return { ok: true }
  })

  const remove = Effect.fn('Stock.remove')(function* (id: string) {
    const { me } = yield* find(id)
    yield* db.batch([
      sql(
        `DELETE FROM stock_notifications WHERE residence_id=? AND proposal_id IN (
          SELECT id FROM stock_proposals WHERE item_id=? AND residence_id=?
        )`,
        me.residenceId,
        id,
        me.residenceId,
      ),
      sql('DELETE FROM stock_movements WHERE item_id=? AND residence_id=?', id, me.residenceId),
      sql('DELETE FROM stock_item_categories WHERE item_id=? AND residence_id=?', id, me.residenceId),
      sql('DELETE FROM stock_item_changes WHERE item_id=? AND residence_id=?', id, me.residenceId),
      sql('DELETE FROM stock_items WHERE id=? AND residence_id=?', id, me.residenceId),
    ])
    return { ok: true }
  })

  const movements = Effect.fn('Stock.movements')(function* (id: string, page = 1) {
    const { me } = yield* find(id)
    const [items, count] = yield* Effect.all([
      db.all<Movement>(
        sql(
          `SELECT m.id,m.kind,m.delta,m.quantity_after,m.occurred_on,m.comment,u.name AS actor,m.created_at,m.cleaning_task_id
          FROM stock_movements m JOIN users u ON u.id=m.actor_id
          WHERE m.item_id=? AND m.residence_id=? ORDER BY m.rowid DESC LIMIT ? OFFSET ?`,
          id,
          me.residenceId,
          PAGE_SIZE,
          (page - 1) * PAGE_SIZE,
        ),
      ),
      db.first<{ total: number }>(
        sql('SELECT COUNT(*) AS total FROM stock_movements WHERE item_id=? AND residence_id=?', id, me.residenceId),
      ),
    ])
    return { items, total: count?.total ?? 0 }
  })

  const trend = Effect.fn('Stock.trend')(function* (id: string, year: number) {
    const { me } = yield* find(id)
    const [opening, totals] = yield* Effect.all([
      db.first<{ total: number | null }>(
        sql(
          'SELECT SUM(delta) AS total FROM stock_movements WHERE item_id=? AND residence_id=? AND occurred_on<?',
          id,
          me.residenceId,
          `${year}-01-01`,
        ),
      ),
      db.all<{ month: string; kind: MovementKind; delta: number }>(
        sql(
          `SELECT substr(occurred_on,1,7) AS month,kind,SUM(delta) AS delta FROM stock_movements
          WHERE item_id=? AND residence_id=? AND occurred_on BETWEEN ? AND ? GROUP BY month,kind`,
          id,
          me.residenceId,
          `${year}-01-01`,
          `${year}-12-31`,
        ),
      ),
    ])
    return movementYear(year, opening?.total ?? 0, totals, yield* dates.today)
  })

  const validateMovement = Effect.fn('Stock.validateMovement')(function* (
    id: string,
    input: typeof MovementInput.Type,
  ) {
    const { me } = yield* find(id)
    const current = yield* db.first<{ quantity: number }>(
      sql('SELECT quantity FROM stock_items WHERE id=? AND residence_id=?', id, me.residenceId),
    )
    if (!current) return yield* new StockItemNotFound()
    const after = quantityAfter(current.quantity, input.kind, input.quantity)
    if (after > MAX_QUANTITY) return yield* new InvalidInput({ message: 'Le stock ne peut pas dépasser 1 000 000.' })
    if (after < 0) return yield* new StockInsufficient()
    if (input.occurred_on > (yield* dates.today))
      return yield* new InvalidInput({ message: 'La date du mouvement ne peut pas être dans le futur.' })
    if (input.kind !== 'count' && input.quantity < 1)
      return yield* new InvalidInput({ message: 'Saisissez une quantité d’au moins 1.' })
    if (input.cleaning_task_id !== undefined) {
      if (input.kind !== 'out')
        return yield* new InvalidInput({ message: 'Seule une sortie de stock peut être rattachée à un ménage.' })
      const task = yield* db.first(
        sql(
          "SELECT id FROM cleaning_tasks WHERE id=? AND residence_id=? AND status<>'cancelled'",
          input.cleaning_task_id,
          me.residenceId,
        ),
      )
      if (!task) return yield* new InvalidInput({ message: 'Ménage introuvable ou annulé. Rechargez la page.' })
    }
    if (input.kind === 'count') {
      const latest = yield* db.first<{ day: string | null }>(
        sql(
          'SELECT MAX(occurred_on) AS day FROM stock_movements WHERE item_id=? AND residence_id=?',
          id,
          me.residenceId,
        ),
      )
      if (latest?.day && input.occurred_on < latest.day)
        return yield* new InvalidInput({
          message:
            'Un inventaire ne peut pas précéder le dernier mouvement, daté du ' +
            latest.day.split('-').toReversed().join('/') +
            '.',
        })
    }
    return me
  })
  const { pending, decide, prepare: savePlan } = yield* makeStockProposals
  const prepare = Effect.fn('Stock.prepareMovement')(function* (id: string, input: typeof StockPlan.Type) {
    yield* validateMovement(id, input)
    return yield* savePlan(id, input)
  })
  const move = Effect.fn('Stock.move')(function* (id: string, input: typeof MovementInput.Type) {
    const me = yield* validateMovement(id, input)
    const at = yield* dates.now
    const observation = skills.statement(me, { action: 'recorded', kind: input.kind, comment: input.comment }, at)
    yield* db
      .batch([...movementStatements(ids.uuid, me, at, id, input), observation])
      .pipe(onViolation('stock_not_negative', () => new StockInsufficient()))
    yield* skills.refreshSafely(me, at)
    return { ok: true }
  })

  return {
    prepare,
    pending,
    decide,
    list,
    selection,
    saveView,
    removeView,
    item,
    create,
    update,
    setThreshold,
    remove,
    movements,
    trend,
    move,
  }
})

export class Stock extends Context.Service<Stock, Effect.Success<typeof make>>()('gresidence/Stock') {
  static readonly layer = Layer.effect(Stock, make)
}
