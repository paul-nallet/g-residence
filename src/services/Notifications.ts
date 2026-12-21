import { Context, Effect, Layer, Schema } from 'effect'

import { Ids } from './Ids.ts'
import { Dates } from './Dates.ts'
import { sql, Sql } from './Database.ts'
import { InvalidInput } from '../domain/errors.ts'
import { CurrentUser } from '../domain/CurrentUser.ts'
import { addDays, appointmentInstant, isCivilDate } from '../domain/rules.ts'
import { NotificationNotFound, StockNotification } from '../domain/notifications.ts'

const ProposalRow = Schema.Struct({
  residence_id: Schema.String,
  proposal_id: Schema.String,
  item_id: Schema.String,
  item_name: Schema.String,
  unit: Schema.String,
  kind: Schema.Literals(['in', 'out', 'count']),
  quantity: Schema.Number,
  occurred_on: Schema.String,
  comment: Schema.String,
})
type ProposalRow = typeof ProposalRow.Type

const make = Effect.gen(function* () {
  const db = yield* Sql
  const ids = yield* Ids
  const dates = yield* Dates

  const list = Effect.fn('Notifications.list')(function* () {
    const me = yield* CurrentUser
    const rows = yield* db.all<StockNotification>(
      sql(
        `SELECT n.id,n.proposal_id,p.item_id,p.name AS item_name,p.unit,p.kind,p.quantity,p.occurred_on,p.comment,n.day,n.created_at
        FROM stock_notifications n JOIN stock_proposals p ON p.id=n.proposal_id
        WHERE n.user_id=? AND n.residence_id=? AND n.read_at IS NULL
        ORDER BY n.created_at DESC,n.rowid DESC LIMIT 20`,
        me.id,
        me.residenceId,
      ),
    )
    const count = yield* db.first<{ total: number }>(
      sql(
        'SELECT COUNT(*) AS total FROM stock_notifications WHERE user_id=? AND residence_id=? AND read_at IS NULL',
        me.id,
        me.residenceId,
      ),
    )
    return { items: rows, total: count?.total ?? 0 }
  })

  const read = Effect.fn('Notifications.read')(function* (id: string) {
    const me = yield* CurrentUser
    const existing = yield* db.first<{ id: string }>(
      sql('SELECT id FROM stock_notifications WHERE id=? AND user_id=? AND residence_id=?', id, me.id, me.residenceId),
    )
    if (!existing) return yield* new NotificationNotFound()
    yield* db.batch([
      sql(
        'UPDATE stock_notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=? AND residence_id=?',
        yield* dates.now,
        id,
        me.id,
        me.residenceId,
      ),
    ])
    return { ok: true }
  })

  const generate = Effect.fn('Notifications.generate')(function* (day: string) {
    if (!isCivilDate(day)) return yield* new InvalidInput({ message: 'Date invalide.' })
    const start = appointmentInstant(`${day}T00:00`)
    const end = appointmentInstant(`${addDays(day, 1)}T00:00`)
    if (!start || !end) return yield* new InvalidInput({ message: 'Horaire invalide.' })
    const proposals = yield* db.all<ProposalRow>(
      sql(
        `SELECT p.residence_id,p.id AS proposal_id,p.item_id,p.name AS item_name,p.unit,p.kind,p.quantity,p.occurred_on,p.comment
        FROM stock_proposals p
        WHERE p.state='rejected' AND p.decided_at>=? AND p.decided_at<?
        ORDER BY p.decided_at,p.rowid`,
        start,
        end,
      ),
    )
    if (!proposals.length) return { day, proposals: 0 }
    const recipients = yield* db.all<{ residence_id: string; id: string }>(
      sql(
        "SELECT residence_id,id FROM users WHERE disabled=0 AND role IN ('manager','admin') ORDER BY residence_id,id",
      ),
    )
    const now = yield* dates.now
    const statements = proposals.flatMap(proposal => {
      return recipients
        .filter(recipient => recipient.residence_id === proposal.residence_id)
        .map(recipient => {
          return sql(
            `INSERT OR IGNORE INTO stock_notifications(id,residence_id,user_id,proposal_id,day,created_at)
            VALUES (?,?,?,?,?,?)`,
            ids.uuid(),
            proposal.residence_id,
            recipient.id,
            proposal.proposal_id,
            day,
            now,
          )
        })
    })
    if (statements.length) yield* db.batch(statements)
    return { day, proposals: proposals.length }
  })

  return { list, read, generate }
})

export class Notifications extends Context.Service<Notifications, Effect.Success<typeof make>>()(
  'gresidence/Notifications',
) {
  static readonly layer = Layer.effect(Notifications, make)
}
