import { Effect, Schema } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { Skills } from './Skills.ts'
import { InvalidInput } from '../domain/errors.ts'
import { manager } from '../domain/CurrentUser.ts'
import { onViolation, sql, Sql } from './Database.ts'
import type { ProposalDecision } from '../domain/shared.ts'
import {
  MAX_QUANTITY,
  STOCK_DRAFTS_PAGE_SIZE,
  StockDecisionResult,
  StockDraftConflict,
  StockInsufficient,
  StockItemNotFound,
  MovementKind,
  StockProposal,
  type StockPendingQuery,
  type StockPlan,
  quantityAfter,
} from '../domain/stock.ts'

const scope = 'residence_id=? AND author_id=?'
const latest = `(SELECT m.id FROM stock_movements m WHERE m.residence_id=i.residence_id AND m.item_id=i.id ORDER BY m.rowid DESC LIMIT 1)`
const current = `i.name=p.name COLLATE BINARY AND i.unit=p.unit AND i.quantity=p.quantity_before
  AND ${latest} IS p.last_movement AND p.expires_at>?`
const joined = `FROM stock_proposals p JOIN stock_items i ON i.id=p.item_id AND i.residence_id=p.residence_id`
const selectPending = `SELECT p.id,p.item_id,p.name,p.unit,p.quantity_before,p.quantity_after,p.kind,p.quantity,
 p.occurred_on,p.comment,p.expires_at,i.quantity AS current_quantity,i.name AS current_name,i.unit AS current_unit,NOT (${current}) AS stale
 ${joined} WHERE p.residence_id=? AND p.author_id=? AND p.state='pending'`
const Row = Schema.Struct({ ...StockProposal.fields, stale: Schema.Number })
const Outcome = Schema.Struct({
  ...StockDecisionResult.fields,
  state: Schema.String,
  kind: MovementKind,
  comment: Schema.String,
})
const normalize = (row: typeof Row.Type) => ({ ...row, stale: !!row.stale })

export const makeStockProposals = Effect.gen(function* () {
  const db = yield* Sql
  const ids = yield* Ids
  const dates = yield* Dates
  const skills = yield* Skills
  const pending = Effect.fn('Stock.pending')(function* (query: Schema.Struct<typeof StockPendingQuery>['Type']) {
    const me = yield* manager
    const args = [me.residenceId, me.id, query.itemId ?? '', query.itemId ?? '']
    const filter = " AND (?='' OR item_id=?)"
    const rows = yield* db.all<typeof Row.Type>(
      sql(
        `${selectPending}${filter}
      ORDER BY p.created_at DESC,p.rowid DESC LIMIT ? OFFSET ?`,
        yield* dates.now,
        ...args,
        STOCK_DRAFTS_PAGE_SIZE,
        ((query.page ?? 1) - 1) * STOCK_DRAFTS_PAGE_SIZE,
      ),
    )
    const count = yield* db.first<{ total: number }>(
      sql(`SELECT COUNT(*) AS total FROM stock_proposals WHERE ${scope} AND state='pending'${filter}`, ...args),
    )
    return { items: rows.map(normalize), total: count?.total ?? 0 }
  })
  const prepare = Effect.fn('Stock.prepare')(function* (itemId: string, plan: typeof StockPlan.Type) {
    const me = yield* manager
    const args = [me.residenceId, me.id]
    const item = yield* db.first<{ quantity: number }>(
      sql('SELECT quantity FROM stock_items WHERE id=? AND residence_id=?', itemId, me.residenceId),
    )
    if (!item) return yield* new StockItemNotFound()
    const after = quantityAfter(item.quantity, plan.kind, plan.quantity)
    if (after > MAX_QUANTITY) return yield* new InvalidInput({ message: 'Le stock ne peut pas dépasser 1 000 000.' })
    if (after < 0) return yield* new StockInsufficient()
    const previous = plan.replaces ?? null
    const now = yield* dates.now
    const id = ids.uuid()
    yield* db
      .batch([
        ...(previous === null
          ? []
          : [
              sql(
                `UPDATE stock_proposals SET state='replaced',decided_at=?,replaced_by=?
        WHERE ${scope} AND item_id=? AND id=? AND state='pending'
        AND EXISTS(SELECT 1 FROM stock_items i WHERE i.id=stock_proposals.item_id
          AND i.residence_id=stock_proposals.residence_id AND i.quantity=?)`,
                now,
                id,
                ...args,
                itemId,
                previous,
                item.quantity,
              ),
            ]),
        sql(
          `INSERT INTO stock_proposals(id,residence_id,author_id,item_id,name,unit,quantity_before,quantity_after,last_movement,
        kind,quantity,occurred_on,comment,created_at,expires_at)
        SELECT ?,i.residence_id,?,i.id,i.name,i.unit,i.quantity,?,${latest},?,?,?,?,?,?
        FROM stock_items i WHERE i.id=? AND i.residence_id=? AND i.quantity=?
        AND (? IS NULL OR EXISTS(SELECT 1 FROM stock_proposals WHERE ${scope} AND id=? AND replaced_by=?))`,
          id,
          me.id,
          after,
          plan.kind,
          plan.quantity,
          plan.occurred_on,
          plan.comment,
          now,
          yield* dates.later('24 hours'),
          itemId,
          me.residenceId,
          item.quantity,
          previous,
          ...args,
          previous,
          id,
        ),
      ])
      .pipe(onViolation('UNIQUE constraint failed: stock_proposals.', () => new StockDraftConflict()))
    const row = yield* db.first<typeof Row.Type>(sql(`${selectPending} AND p.id=?`, now, ...args, id))
    if (!row) return yield* new StockDraftConflict()
    if (plan.replaces) yield* skills.observe(me, { action: 'corrected', kind: plan.kind, comment: plan.comment })
    return normalize(row)
  })
  const decide = Effect.fn('Stock.decide')(function* (id: string, input: typeof ProposalDecision.Type) {
    const me = yield* manager
    const args = [me.residenceId, me.id, id]
    const state = input.decision === 'approve' ? 'approved' : 'rejected'
    const now = yield* dates.now
    const pendingScope = `${scope} AND id=? AND state='pending' AND EXISTS(
      SELECT 1 FROM users u WHERE u.id=author_id AND u.residence_id=stock_proposals.residence_id
      AND u.disabled=0 AND u.role IN ('manager','admin'))`
    const draft = yield* db.first<{ kind: MovementKind; comment: string }>(
      sql(`SELECT kind,comment FROM stock_proposals WHERE ${scope} AND id=?`, ...args),
    )
    if (!draft) return yield* new StockDraftConflict()
    const observation = {
      action: state,
      kind: draft.kind,
      comment: draft.comment,
      proposal_id: id,
    } as const
    const decision = skills.decisionStatement(me, observation, now, id, state)
    if (state === 'rejected') {
      yield* db.batch([
        sql(`UPDATE stock_proposals SET state='rejected',decided_at=? WHERE ${pendingScope}`, now, ...args),
        decision,
      ])
    } else {
      const movement = `movement-${id}`
      const reserved = `FROM stock_proposals WHERE ${scope} AND id=? AND movement_id=? AND state='approved' AND decided_at=?`
      yield* db.batch([
        sql(
          `UPDATE stock_proposals SET state='approved',decided_at=?,movement_id=? WHERE ${pendingScope}
          AND EXISTS(SELECT 1 ${joined} WHERE p.id=stock_proposals.id AND p.residence_id=stock_proposals.residence_id
            AND ${current} AND (p.kind<>'count' OR NOT EXISTS(
              SELECT 1 FROM stock_movements m WHERE m.residence_id=p.residence_id AND m.item_id=p.item_id AND m.occurred_on>p.occurred_on)))`,
          now,
          movement,
          ...args,
          now,
        ),
        sql(
          `INSERT OR IGNORE INTO stock_movements(id,residence_id,item_id,kind,delta,quantity_after,occurred_on,comment,actor_id,created_at)
          SELECT movement_id,residence_id,item_id,kind,quantity_after-quantity_before,quantity_after,occurred_on,comment,author_id,decided_at ${reserved}`,
          ...args,
          movement,
          now,
        ),
        sql(
          `UPDATE stock_items SET quantity=COALESCE((SELECT quantity_after ${reserved}),quantity) WHERE residence_id=? AND id=(SELECT item_id ${reserved})`,
          ...args,
          movement,
          now,
          me.residenceId,
          ...args,
          movement,
          now,
        ),
        decision,
      ])
    }
    const result = yield* db.first<typeof Outcome.Type>(
      sql(`SELECT state,movement_id,kind,comment FROM stock_proposals WHERE ${scope} AND id=?`, ...args),
    )
    if (!result || result.state !== state) return yield* new StockDraftConflict()
    yield* skills.refreshSafely(me, now)
    return { movement_id: result.movement_id }
  })
  return { pending, prepare, decide }
})
