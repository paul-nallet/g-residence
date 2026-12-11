import { toJson } from '../domain/json.ts'
import type { Me } from '../domain/accounts.ts'
import { sql, type Statement } from './Database.ts'

export const auditStatement = (
  uuid: () => string,
  me: Me,
  at: string,
  lotId: string,
  action: string,
  before: unknown,
  after: unknown,
): Statement => {
  return sql(
    'INSERT INTO history(id,residence_id,lot_id,actor_id,action,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?,?)',
    uuid(),
    me.residenceId,
    lotId,
    me.id,
    action,
    before === null ? null : toJson(before),
    toJson(after),
    at,
  )
}
