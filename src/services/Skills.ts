import * as Console from 'effect/Console'
import { Context, Effect, Layer } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { sql, Sql } from './Database.ts'
import { stockProcedure } from './soul.gen.ts'
import type { Me } from '../domain/accounts.ts'
import { manager } from '../domain/CurrentUser.ts'
import {
  SkillDecisionInput,
  SkillObservation,
  SkillProposal,
  SkillProposalConflict,
  SkillProposalNotFound,
  SkillState,
  extractLearnedRules,
  normalizeSkillComment,
  renderSkillVersion,
  rulesFromObservations,
  skillKinds,
  summarizeSkillRules,
} from '../domain/skills.ts'

const skill = 'stocks' as const
const base = { version: 1, content: stockProcedure }

const make = Effect.gen(function* () {
  const db = yield* Sql
  const ids = yield* Ids
  const dates = yield* Dates

  const published = Effect.fn('Skills.published')(function* (residenceId: string) {
    const row = yield* db.first<{ version: number; content: string }>(
      sql(
        `SELECT version,content FROM skill_revisions
        WHERE residence_id=? AND skill=? AND status='published' ORDER BY version DESC LIMIT 1`,
        residenceId,
        skill,
      ),
    )
    return row ? { version: row.version, content: row.content } : base
  })

  const state = Effect.fn('Skills.state')(function* () {
    const me = yield* manager
    const current = yield* published(me.residenceId)
    const pending = yield* db.first<typeof SkillProposal.Type>(
      sql(
        `SELECT id,version,content,summary,created_at FROM skill_revisions
        WHERE residence_id=? AND skill=? AND status='proposed' LIMIT 1`,
        me.residenceId,
        skill,
      ),
    )
    return {
      skill,
      version: current.version,
      content: current.content,
      pending: pending ?? null,
    } satisfies typeof SkillState.Type
  })

  const statement = (me: Me, observation: typeof SkillObservation.Type, at: string) => {
    return sql(
      `INSERT OR IGNORE INTO skill_observations(id,residence_id,skill,actor_id,action,kind,comment,created_at,proposal_id)
      VALUES (?,?,?,?,?,?,?,?,?)`,
      ids.uuid(),
      me.residenceId,
      skill,
      me.id,
      observation.action,
      observation.kind,
      normalizeSkillComment(observation.comment),
      at,
      observation.proposal_id ?? null,
    )
  }

  const decisionStatement = (
    me: Me,
    observation: typeof SkillObservation.Type,
    at: string,
    proposalId: string,
    decision: 'approved' | 'rejected',
  ) => {
    return sql(
      `INSERT OR IGNORE INTO skill_observations(id,residence_id,skill,actor_id,action,kind,comment,created_at,proposal_id)
      SELECT ?,?,?,?,?,?,?,?,?
      WHERE EXISTS(
        SELECT 1 FROM stock_proposals
        WHERE id=? AND residence_id=? AND state=? AND decided_at=?
      )`,
      ids.uuid(),
      me.residenceId,
      skill,
      me.id,
      observation.action,
      observation.kind,
      normalizeSkillComment(observation.comment),
      at,
      proposalId,
      proposalId,
      me.residenceId,
      decision,
      at,
    )
  }

  const refresh = Effect.fn('Skills.refresh')(function* (me: Me, at: string) {
    const recent = yield* Effect.all(
      skillKinds.map(kind => {
        return db.all<typeof SkillObservation.Type>(
          sql(
            `SELECT action,kind,comment FROM skill_observations
            WHERE residence_id=? AND skill=? AND kind=? AND action<>'rejected'
            ORDER BY rowid DESC LIMIT 3`,
            me.residenceId,
            skill,
            kind,
          ),
        )
      }),
    )
    const rules = rulesFromObservations(recent.flat())
    const current = yield* published(me.residenceId)
    const currentRules = extractLearnedRules(current.content)
    const pending = yield* db.first<{ id: string; version: number }>(
      sql(
        `SELECT id,version FROM skill_revisions
        WHERE residence_id=? AND skill=? AND status='proposed' LIMIT 1`,
        me.residenceId,
        skill,
      ),
    )
    if (rules.length === currentRules.length && rules.every((rule, index) => rule === currentRules[index])) {
      if (pending) {
        yield* db.batch([
          sql(
            "DELETE FROM skill_revisions WHERE id=? AND residence_id=? AND status='proposed'",
            pending.id,
            me.residenceId,
          ),
        ])
      }
      return
    }
    let version = pending?.version
    if (version === undefined) {
      const latest = yield* db.first<{ version: number }>(
        sql(
          'SELECT COALESCE(MAX(version),1) AS version FROM skill_revisions WHERE residence_id=? AND skill=?',
          me.residenceId,
          skill,
        ),
      )
      version = (latest?.version ?? 1) + 1
    }
    const content = renderSkillVersion(current.content, version, rules)
    const summary = summarizeSkillRules(rules)
    if (pending) {
      yield* db.batch([
        sql(
          `UPDATE skill_revisions SET content=?,summary=?,based_on_version=?,created_at=?
          WHERE id=? AND residence_id=? AND skill=? AND status='proposed'`,
          content,
          summary,
          current.version,
          at,
          pending.id,
          me.residenceId,
          skill,
        ),
      ])
      return
    }
    yield* db.batch([
      sql(
        `INSERT INTO skill_revisions(id,residence_id,skill,version,status,content,summary,based_on_version,created_by,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,
        ids.uuid(),
        me.residenceId,
        skill,
        version,
        'proposed',
        content,
        summary,
        current.version,
        me.id,
        at,
      ),
    ])
  })

  const refreshSafely = (me: Me, at: string) => {
    return refresh(me, at).pipe(Effect.catch(() => Console.warn('Apprentissage des compétences non appliqué.')))
  }

  const observe = Effect.fn('Skills.observe')(function* (me: Me, observation: typeof SkillObservation.Type) {
    const at = yield* dates.now
    yield* db.batch([statement(me, observation, at)])
    yield* refreshSafely(me, at)
  })

  const decide = Effect.fn('Skills.decide')(function* (id: string, input: typeof SkillDecisionInput.Type) {
    const me = yield* manager
    const status = input.decision === 'approve' ? 'published' : 'rejected'
    const now = yield* dates.now
    yield* db.batch([
      sql(
        `UPDATE skill_revisions SET status=?,decided_by=?,decided_at=?
        WHERE residence_id=? AND skill=? AND id=? AND status='proposed'`,
        status,
        me.id,
        now,
        me.residenceId,
        skill,
        id,
      ),
    ])
    const row = yield* db.first<{ status: string }>(
      sql('SELECT status FROM skill_revisions WHERE residence_id=? AND skill=? AND id=?', me.residenceId, skill, id),
    )
    if (!row) return yield* new SkillProposalNotFound()
    if (row.status !== status) return yield* new SkillProposalConflict()
    return yield* state()
  })

  return { state, published, observe, decide, statement, decisionStatement, refresh, refreshSafely }
})

export class Skills extends Context.Service<Skills, Effect.Success<typeof make>>()('gresidence/Skills') {
  static readonly layer = Layer.effect(Skills, make)
}
