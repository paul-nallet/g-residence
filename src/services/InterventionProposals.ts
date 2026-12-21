import { Effect, Schema } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { manager } from '../domain/CurrentUser.ts'
import { InvalidInput } from '../domain/errors.ts'
import { onViolation, sql, Sql } from './Database.ts'
import { appointmentInstant } from '../domain/rules.ts'
import type { ProposalDecision } from '../domain/shared.ts'
import {
  type InterventionPlan,
  InterventionProposal,
  type InterventionResult,
  type PendingIntervention,
  ProposalConflict,
  ProposalNotFound,
  SupplierUnavailable,
  WorkNotFound,
} from '../domain/technical.ts'

export const interventionInstant = (local: string) => {
  const instant = appointmentInstant(local)
  return instant
    ? Effect.succeed(instant)
    : Effect.fail(
        new InvalidInput({
          message: 'Cet horaire est inexistant ou ambigu lors du changement d’heure. Choisissez un autre horaire.',
        }),
      )
}

const workVersion = `json_array(w.title,w.state,w.planned_start,w.planned_end,w.priority,
  (SELECT id FROM technical_changes WHERE residence_id=w.residence_id AND entity='work' AND entity_id=w.id ORDER BY rowid DESC LIMIT 1),
  (SELECT json_group_array(json_array(x.id,l.number,l.archived,p.name,p.archived) ORDER BY x.id)
    FROM work_locations x LEFT JOIN lots l ON l.id=x.lot_id AND l.residence_id=x.residence_id
    LEFT JOIN places p ON p.id=x.place_id AND p.residence_id=x.residence_id
    WHERE x.work_id=w.id AND x.residence_id=w.residence_id))`

const supplierJoin = (source: '?' | 'p.supplier_id') => {
  return `LEFT JOIN work_suppliers ws ON ws.work_id=w.id AND ws.residence_id=w.residence_id AND ws.supplier_id=${source}
  LEFT JOIN suppliers s ON s.id=ws.supplier_id AND s.residence_id=w.residence_id AND s.archived=0`
}

const valid = `p.expires_at>? AND p.starts_at>? AND w.state IN ('open','in_progress')
  AND p.work_version=${workVersion}
  AND (p.supplier_id IS NULL OR s.name=p.supplier)
  AND NOT EXISTS (SELECT 1 FROM interventions i WHERE i.work_id=w.id AND i.residence_id=w.residence_id
    AND i.starts_at=p.starts_at AND i.status<>'cancelled')`
const proposalJoin = `FROM intervention_proposals p JOIN works w ON w.id=p.work_id AND w.residence_id=p.residence_id
  ${supplierJoin('p.supplier_id')}`
const authorized = `EXISTS (SELECT 1 FROM users u WHERE u.id=author_id AND u.residence_id=intervention_proposals.residence_id
  AND u.role IN ('manager','admin') AND u.disabled=0)`
const ContextRow = Schema.Struct({
  title: Schema.String,
  state: Schema.String,
  version: Schema.String,
  supplier: Schema.NullOr(Schema.String),
  taken: Schema.Number,
})
const ProposalRow = Schema.Struct({ ...InterventionProposal.fields, stale: Schema.Number })
const Outcome = Schema.Struct({ state: Schema.String, intervention_id: Schema.NullOr(Schema.String) })

export const makeInterventionProposals = Effect.gen(function* () {
  const ids = yield* Ids
  const dates = yield* Dates
  const db = yield* Sql

  const interventionDefaults = Effect.fn('Technical.interventionDefaults')(function* (workId: string) {
    const me = yield* manager
    const recent = yield* db.all<Pick<InterventionProposal, 'duration' | 'supplier_id'>>(
      sql(
        `SELECT i.duration,s.id AS supplier_id FROM interventions i JOIN users u ON u.id=i.created_by AND u.residence_id=i.residence_id
       LEFT JOIN work_suppliers ws ON ws.residence_id=i.residence_id AND ws.work_id=? AND ws.supplier_id=i.supplier_id
       LEFT JOIN suppliers s ON s.id=ws.supplier_id AND s.residence_id=i.residence_id AND s.archived=0
       WHERE i.residence_id=? AND i.created_by=? AND i.status<>'cancelled' AND i.rowid>u.intervention_learning_after
       AND (SELECT actor_id FROM technical_changes c WHERE c.entity='intervention' AND c.entity_id=i.id
         AND c.residence_id=i.residence_id ORDER BY c.rowid DESC LIMIT 1)=u.id
       ORDER BY i.rowid DESC LIMIT 3`,
        workId,
        me.residenceId,
        me.id,
      ),
    )
    const last = recent[0]
    if (!last || recent.length !== 3) return { usual_duration: null, usual_supplier_id: null }
    return {
      usual_duration: recent.every(row => row.duration === last.duration) ? last.duration : null,
      usual_supplier_id: recent.every(row => row.supplier_id === last.supplier_id) ? last.supplier_id : null,
    }
  })

  const forgetInterventionDefaults = Effect.fn('Technical.forgetInterventionDefaults')(function* () {
    const me = yield* manager
    yield* db.batch([
      sql(
        `UPDATE users SET intervention_learning_after=COALESCE(
      (SELECT MAX(rowid) FROM interventions WHERE residence_id=? AND created_by=?),0)
      WHERE residence_id=? AND id=?`,
        me.residenceId,
        me.id,
        me.residenceId,
        me.id,
      ),
    ])
    return { ok: true }
  })

  const pendingInterventions = Effect.fn('Technical.pendingInterventions')(function* () {
    const me = yield* manager
    return yield* db.all<typeof PendingIntervention.Type>(
      sql(
        `SELECT id,work_id,work_title,starts_at FROM intervention_proposals
      WHERE residence_id=? AND author_id=? AND state='pending' ORDER BY created_at DESC,rowid DESC LIMIT 10`,
        me.residenceId,
        me.id,
      ),
    )
  })

  const pendingForWork = Effect.fn('Technical.pendingForWork')(function* (workId: string) {
    const me = yield* manager
    const now = yield* dates.now
    const row = yield* db.first<typeof ProposalRow.Type>(
      sql(
        `SELECT p.id,p.work_id,p.work_title,p.supplier_id,p.supplier,p.starts_at,p.duration,p.report,p.expires_at,
        CASE WHEN ${valid} THEN 0 ELSE 1 END AS stale ${proposalJoin}
        WHERE p.residence_id=? AND p.author_id=? AND p.work_id=? AND p.state='pending'`,
        now,
        now,
        me.residenceId,
        me.id,
        workId,
      ),
    )
    return row ? { ...row, stale: !!row.stale } : null
  })

  const prepareIntervention = Effect.fn('Technical.prepareIntervention')(function* (
    workId: string,
    input: typeof InterventionPlan.Type,
  ) {
    const me = yield* manager
    const start = yield* interventionInstant(input.local_start)
    const at = yield* dates.now
    if (start <= at) return yield* new InvalidInput({ message: 'Choisissez un rendez-vous à venir.' })
    const row = yield* db.first<typeof ContextRow.Type>(
      sql(
        `SELECT w.title,w.state,${workVersion} AS version,s.name AS supplier,
       EXISTS(SELECT 1 FROM interventions i WHERE i.residence_id=w.residence_id AND i.work_id=w.id
         AND i.starts_at=? AND i.status<>'cancelled') AS taken
       FROM works w ${supplierJoin('?')} WHERE w.residence_id=? AND w.id=?`,
        start,
        input.supplier_id || null,
        me.residenceId,
        workId,
      ),
    )
    if (!row) return yield* new WorkNotFound()
    if (row.state === 'done' || row.state === 'cancelled')
      return yield* new InvalidInput({ message: 'Rouvrez le chantier avant de planifier une intervention.' })
    if (row.taken)
      return yield* new InvalidInput({ message: 'Une intervention existe déjà à cet horaire sur ce chantier.' })
    if (input.supplier_id && !row.supplier) return yield* new SupplierUnavailable()
    const id = ids.uuid()
    const expires = yield* dates.later('24 hours')
    const previous = input.replaces ?? null
    yield* db
      .batch([
        ...(previous === null
          ? []
          : [
              sql(
                `UPDATE intervention_proposals SET state='replaced',decided_at=?,replaced_by=?
        WHERE residence_id=? AND author_id=? AND work_id=? AND id=? AND state='pending'`,
                at,
                id,
                me.residenceId,
                me.id,
                workId,
                previous,
              ),
            ]),
        sql(
          `INSERT INTO intervention_proposals(id,residence_id,author_id,work_id,work_version,work_title,supplier_id,supplier,starts_at,duration,report,created_at,expires_at)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ? IS NULL OR EXISTS(
          SELECT 1 FROM intervention_proposals WHERE residence_id=? AND author_id=? AND id=? AND replaced_by=?)`,
          id,
          me.residenceId,
          me.id,
          workId,
          row.version,
          row.title,
          input.supplier_id || null,
          row.supplier,
          start,
          input.duration,
          input.report,
          at,
          expires < start ? expires : start,
          previous,
          me.residenceId,
          me.id,
          previous,
          id,
        ),
      ])
      .pipe(onViolation('UNIQUE constraint failed: intervention_proposals.', () => new ProposalConflict()))
    const proposal = yield* pendingForWork(workId)
    if (proposal?.id !== id) return yield* new ProposalConflict()
    return proposal
  })

  const decideIntervention = Effect.fn('Technical.decideIntervention')(function* (
    id: string,
    input: typeof ProposalDecision.Type,
  ) {
    const me = yield* manager
    const now = yield* dates.now
    const scope = [me.residenceId, me.id, id]
    const state = input.decision === 'approve' ? 'approved' : 'rejected'
    const interventionId = ids.uuid()
    const pending = `residence_id=? AND author_id=? AND id=? AND state='pending' AND ${authorized}`
    if (state === 'rejected') {
      yield* db.batch([
        sql(`UPDATE intervention_proposals SET state='rejected',decided_at=? WHERE ${pending}`, now, ...scope),
      ])
    } else {
      yield* db.batch([
        sql(
          `UPDATE intervention_proposals SET state='approved',decided_at=?,intervention_id=?
          WHERE ${pending} AND EXISTS(SELECT 1 ${proposalJoin}
            WHERE p.id=intervention_proposals.id AND p.residence_id=intervention_proposals.residence_id AND ${valid})`,
          now,
          interventionId,
          ...scope,
          now,
          now,
        ),
        sql(
          `INSERT INTO interventions(id,residence_id,work_id,supplier_id,starts_at,duration,status,report,created_by,created_at)
          SELECT intervention_id,residence_id,work_id,supplier_id,starts_at,duration,'planned',report,author_id,decided_at
          FROM intervention_proposals WHERE residence_id=? AND author_id=? AND id=? AND intervention_id=?`,
          ...scope,
          interventionId,
        ),
        sql(
          `INSERT INTO technical_changes(id,residence_id,entity,entity_id,actor_id,after_json,created_at)
          SELECT ?,residence_id,'intervention',intervention_id,author_id,
            json_object('proposal_id',id,'starts_at',starts_at,'duration',duration,'supplier_id',supplier_id,'status','planned','report',report),decided_at
          FROM intervention_proposals WHERE residence_id=? AND author_id=? AND id=? AND intervention_id=?`,
          ids.uuid(),
          ...scope,
          interventionId,
        ),
      ])
    }
    const result = yield* db.first<typeof Outcome.Type>(
      sql(
        `SELECT state,intervention_id FROM intervention_proposals WHERE residence_id=? AND author_id=? AND id=? AND ${authorized}`,
        ...scope,
      ),
    )
    if (!result) return yield* new ProposalNotFound()
    if (result.state !== state) return yield* new ProposalConflict()
    return { state, intervention_id: result.intervention_id } satisfies typeof InterventionResult.Type
  })
  return {
    pendingForWork,
    pendingInterventions,
    prepareIntervention,
    decideIntervention,
    interventionDefaults,
    forgetInterventionDefaults,
  }
})
