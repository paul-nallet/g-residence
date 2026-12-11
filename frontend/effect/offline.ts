import { Command, Query } from 'effect/ui'
import { Context, Effect, Layer, Queue, Schema, Stream } from 'effect'

import { errorMessage } from './errors.ts'
import { residenceKeys } from './ApiClient.ts'
import { NewCleaningOp, Outbox } from '../lib/cleaningOps.ts'
import { CleaningDay, CleaningTaskDetail } from '../../src/domain/cleaning.ts'

export const OutboxState = Schema.Struct({ outbox: Outbox, reachable: Schema.Boolean })
export type OutboxState = typeof OutboxState.Type

export class OfflineQueue extends Context.Service<
  OfflineQueue,
  {
    readonly changes: (userId: string) => Stream.Stream<OutboxState>
    readonly current: (userId: string) => Effect.Effect<Outbox>
    readonly enqueue: (userId: string, op: NewCleaningOp) => Effect.Effect<void>
    readonly dismiss: (userId: string, opId: string) => Effect.Effect<void>
    readonly day: (userId: string, date: string) => Effect.Effect<typeof LoadedDay.Type, string>
    readonly task: (userId: string, id: string) => Effect.Effect<typeof LoadedTask.Type, string>
  }
>()('gresidence/OfflineQueue') {
  static readonly layer = Layer.effect(
    OfflineQueue,
    Effect.promise(async () => {
      const engine = await import('../lib/cleaningOffline.ts')
      const network = await import('../lib/network.ts')
      return OfflineQueue.of({
        changes: userId => {
          return Stream.callback<OutboxState>(queue => {
            return Effect.acquireRelease(
              Effect.sync(() => {
                Queue.offerUnsafe(queue, { outbox: engine.outboxOf(userId), reachable: network.isReachable() })
                return engine.watchOutbox(userId, (outbox, reachable) => {
                  Queue.offerUnsafe(queue, { outbox, reachable })
                })
              }),
              stop => Effect.sync(stop),
            )
          })
        },
        current: userId => Effect.sync(() => engine.outboxOf(userId)),
        enqueue: (userId, op) => Effect.sync(() => engine.enqueue(userId, op)),
        dismiss: (userId, opId) => Effect.sync(() => engine.dismissFailure(userId, opId)),
        day: (userId, date) => Effect.tryPromise({ try: () => engine.loadDay(userId, date), catch: errorMessage }),
        task: (userId, id) => Effect.tryPromise({ try: () => engine.loadTask(userId, id), catch: errorMessage }),
      })
    }),
  )
}

const LoadedDay = Schema.Struct({ value: CleaningDay, savedAt: Schema.NullOr(Schema.String), loadedAt: Schema.Number })
const LoadedTask = Schema.Struct({
  value: CleaningTaskDetail,
  savedAt: Schema.NullOr(Schema.String),
  loadedAt: Schema.Number,
})

export class OfflineDay extends Query.Service<OfflineDay>()('offline/day', {
  args: { userId: Schema.String, date: Schema.String },
  success: LoadedDay,
  error: Schema.String,
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const offline = yield* OfflineQueue
      return ({ userId, date }) => offline.day(userId, date)
    }),
  ).pipe(Layer.provide(OfflineQueue.layer))
}

export class OfflineTask extends Query.Service<OfflineTask>()('offline/task', {
  args: { userId: Schema.String, id: Schema.String },
  success: LoadedTask,
  error: Schema.String,
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const offline = yield* OfflineQueue
      return ({ userId, id }) => offline.task(userId, id)
    }),
  ).pipe(Layer.provide(OfflineQueue.layer))
}

export class EnqueueOp extends Command.Service<EnqueueOp>()('offline/enqueue', {
  args: { userId: Schema.String, op: NewCleaningOp },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const offline = yield* OfflineQueue
      return ({ userId, op }) => offline.enqueue(userId, op)
    }),
  ).pipe(Layer.provide(OfflineQueue.layer))
}

export class DismissFailure extends Command.Service<DismissFailure>()('offline/dismiss', {
  args: { userId: Schema.String, opId: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const offline = yield* OfflineQueue
      return ({ userId, opId }) => offline.dismiss(userId, opId)
    }),
  ).pipe(Layer.provide(OfflineQueue.layer))
}

export const outboxChanges = (userId: string) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const offline = yield* OfflineQueue
      return offline.changes(userId)
    }),
  )
}
