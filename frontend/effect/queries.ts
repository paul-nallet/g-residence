import { Effect } from 'effect'
import { Command, type Query } from 'effect/ui'

export const refetch = (
  name: string,
  query: { readonly invalidate: () => Effect.Effect<void, never, Query.Cache> },
) => {
  return Command.make(name, {}, () => query.invalidate())
}
