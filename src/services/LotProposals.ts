import { Effect, Schema } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { manager } from '../domain/CurrentUser.ts'
import { onViolation, sql, Sql } from './Database.ts'
import type { ProposalDecision } from '../domain/shared.ts'
import {
  type Building,
  BuildingNotFound,
  LOT_PROPOSALS_PAGE_SIZE,
  LotNumberTaken,
  type LotPlan,
  LotDecisionResult,
  type LotProposal,
  LotProposalConflict,
  LotProposalMissing,
  type LotProposalQuery,
} from '../domain/lots.ts'

const Outcome = Schema.Struct({ ...LotDecisionResult.fields, state: Schema.String })
const scope = 'residence_id=? AND author_id=?'
const authorized = `EXISTS(SELECT 1 FROM users u WHERE u.id=author_id AND u.residence_id=lot_proposals.residence_id
  AND u.disabled=0 AND u.role IN ('admin','manager'))`
const blocked = `CASE WHEN expires_at<=? THEN 'expired'
  WHEN NOT EXISTS(SELECT 1 FROM buildings b WHERE b.residence_id=lot_proposals.residence_id
    AND b.id=building_id AND b.name=building_name COLLATE BINARY) THEN 'building'
  WHEN EXISTS(SELECT 1 FROM lots l WHERE l.residence_id=lot_proposals.residence_id
    AND l.number=lot_proposals.number) THEN 'number' END`
const selectDraft = `SELECT id,building_id,building_name,number,floor,type,expires_at,${blocked} AS blocked
  FROM lot_proposals WHERE ${scope} AND state='pending'`

export const makeLotProposals = Effect.gen(function* () {
  const db = yield* Sql
  const ids = yield* Ids
  const dates = yield* Dates

  const usualType = Effect.fn('Lots.usualType')(function* (buildingId: string) {
    const me = yield* manager
    const rows = yield* db.all<Pick<LotProposal, 'type'>>(
      sql(
        `SELECT l.type FROM history h JOIN lots l ON l.id=h.lot_id AND l.residence_id=h.residence_id
       JOIN users u ON u.id=h.actor_id AND u.residence_id=h.residence_id
       WHERE h.rowid>u.lot_learning_after AND h.residence_id=? AND h.actor_id=? AND h.action='Lot créé' AND l.building_id=? AND l.archived=0
       AND (SELECT actor_id FROM history c WHERE c.residence_id=h.residence_id AND c.lot_id=l.id
         AND c.action IN ('Lot créé','Lot corrigé') ORDER BY c.rowid DESC LIMIT 1)=u.id
       ORDER BY h.rowid DESC LIMIT 3`,
        me.residenceId,
        me.id,
        buildingId,
      ),
    )
    const first = rows[0]?.type
    return first && rows.length === 3 && rows.every(row => row.type === first) ? first : null
  })

  const forgetTypes = Effect.fn('Lots.forgetTypes')(function* () {
    const me = yield* manager
    yield* db.batch([
      sql(
        `UPDATE users SET lot_learning_after=COALESCE(
      (SELECT MAX(rowid) FROM history WHERE residence_id=? AND actor_id=? AND action='Lot créé'),0)
      WHERE residence_id=? AND id=?`,
        me.residenceId,
        me.id,
        me.residenceId,
        me.id,
      ),
    ])
    return { ok: true }
  })

  const proposals = Effect.fn('Lots.proposals')(function* (query: Schema.Struct<typeof LotProposalQuery>['Type']) {
    const me = yield* manager
    const args = [me.residenceId, me.id]
    const [items, count] = yield* Effect.all([
      db.all<LotProposal>(
        sql(
          `${selectDraft} ORDER BY id=? DESC,created_at DESC,rowid DESC LIMIT ? OFFSET ?`,
          yield* dates.now,
          ...args,
          query.focus ?? '',
          LOT_PROPOSALS_PAGE_SIZE,
          ((query.page ?? 1) - 1) * LOT_PROPOSALS_PAGE_SIZE,
        ),
      ),
      db.first<{ total: number }>(
        sql(`SELECT COUNT(*) AS total FROM lot_proposals WHERE ${scope} AND state='pending'`, ...args),
      ),
    ])
    return { items, total: count?.total ?? 0 }
  })

  const prepare = Effect.fn('Lots.prepare')(function* (input: typeof LotPlan.Type) {
    const me = yield* manager
    const args = [me.residenceId, me.id]
    const building = yield* db.first<Building>(
      sql('SELECT id,name FROM buildings WHERE residence_id=? AND id=?', me.residenceId, input.building_id),
    )
    if (!building) return yield* new BuildingNotFound()
    if (yield* db.first(sql('SELECT id FROM lots WHERE residence_id=? AND number=?', me.residenceId, input.number)))
      return yield* new LotNumberTaken()
    const previous = input.replaces ?? null
    const id = ids.uuid()
    const now = yield* dates.now
    const expires = yield* dates.later('24 hours')
    yield* db
      .batch([
        ...(previous === null
          ? []
          : [
              sql(
                `UPDATE lot_proposals SET state='replaced',decided_at=?,replaced_by=?
        WHERE ${scope} AND id=? AND state='pending'`,
                now,
                id,
                ...args,
                previous,
              ),
            ]),
        sql(
          `INSERT INTO lot_proposals(id,residence_id,author_id,number,floor,type,building_id,building_name,created_at,expires_at)
        SELECT ?,?,?,?,?,?,?,?,?,? WHERE ? IS NULL OR EXISTS(
          SELECT 1 FROM lot_proposals WHERE ${scope} AND id=? AND replaced_by=?)`,
          id,
          ...args,
          input.number,
          input.floor,
          input.type,
          building.id,
          building.name,
          now,
          expires,
          previous,
          ...args,
          previous,
          id,
        ),
      ])
      .pipe(onViolation('UNIQUE constraint failed: lot_proposals.', () => new LotProposalConflict()))
    const proposal = yield* db.first<LotProposal>(sql(`${selectDraft} AND id=?`, now, ...args, id))
    if (!proposal) return yield* new LotProposalConflict()
    return proposal
  })

  const decide = Effect.fn('Lots.decide')(function* (id: string, input: typeof ProposalDecision.Type) {
    const me = yield* manager
    const args = [me.residenceId, me.id, id]
    const now = yield* dates.now
    const state = input.decision === 'approve' ? 'approved' : 'rejected'
    const pending = `${scope} AND id=? AND state='pending' AND ${authorized}`
    if (state === 'rejected') {
      yield* db.batch([sql(`UPDATE lot_proposals SET state='rejected',decided_at=? WHERE ${pending}`, now, ...args)])
    } else {
      const lotId = ids.uuid()
      const reserved = `FROM lot_proposals WHERE ${scope} AND id=? AND lot_id=?`
      yield* db
        .batch([
          sql(
            `UPDATE lot_proposals SET state='approved',decided_at=?,lot_id=? WHERE ${pending} AND (${blocked}) IS NULL`,
            now,
            lotId,
            ...args,
            now,
          ),
          sql(
            `INSERT INTO lots(id,residence_id,number,floor,type,building_id)
          SELECT lot_id,residence_id,number,floor,type,building_id ${reserved}`,
            ...args,
            lotId,
          ),
          sql(
            `INSERT INTO history(id,residence_id,lot_id,actor_id,action,before_json,after_json,created_at)
          SELECT ?,residence_id,lot_id,author_id,'Lot créé',NULL,
            json_object('proposal_id',id,'building_id',building_id,'number',number,'floor',floor,'type',type),decided_at ${reserved}`,
            ids.uuid(),
            ...args,
            lotId,
          ),
        ])
        .pipe(onViolation('UNIQUE constraint failed: lots.', () => new LotNumberTaken()))
    }
    const result = yield* db.first<typeof Outcome.Type>(
      sql(`SELECT state,lot_id FROM lot_proposals WHERE ${scope} AND id=? AND ${authorized}`, ...args),
    )
    if (!result) return yield* new LotProposalMissing()
    if (result.state !== state) return yield* new LotProposalConflict()
    return { lot_id: result.lot_id }
  })
  return { usualType, forgetTypes, proposals, prepare, decide }
})
