import { Effect, Schema } from 'effect'
import { Command, Query } from 'effect/ui'

import { messageOf } from '../lib/api.ts'
import { Status } from '../../src/domain/accounts.ts'
import { forgetSession, loadSession } from '../lib/session.ts'

export class Session extends Query.Service<Session>()('gresidence/Session', {
  args: {},
  success: Status,
  error: Schema.String,
  staleTime: 'Infinity',
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(() => Effect.tryPromise({ try: () => loadSession(), catch: messageOf })),
  )
}

export const ForgetSession = Command.make('gresidence/ForgetSession', {}, () => Effect.sync(forgetSession))
