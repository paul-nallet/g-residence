import { Context, Effect, Layer, Schema } from 'effect'

import { AiFailed, AiUnavailable } from '../domain/studio.ts'

export const AiToolSpec = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  parameters: Schema.Record(Schema.String, Schema.Unknown),
})
export type AiToolSpec = typeof AiToolSpec.Type
export const AiToolCall = Schema.Struct({ id: Schema.String, name: Schema.String, input: Schema.Unknown })
export type AiToolCall = typeof AiToolCall.Type
export const AiToolResult = Schema.Struct({ id: Schema.String, content: Schema.String, isError: Schema.Boolean })
export type AiToolResult = typeof AiToolResult.Type
export const AiTurn = Schema.Union([
  Schema.Struct({ role: Schema.Literal('user'), text: Schema.String }),
  Schema.Struct({
    role: Schema.Literal('assistant'),
    text: Schema.String,
    calls: Schema.Array(AiToolCall),
    raw: Schema.optionalKey(Schema.Unknown),
  }),
  Schema.Struct({ role: Schema.Literal('tool'), results: Schema.Array(AiToolResult) }),
])
export type AiTurn = typeof AiTurn.Type
export const AiRequest = Schema.Struct({
  system: Schema.String,
  turns: Schema.Array(AiTurn),
  tools: Schema.Array(AiToolSpec),
})
export type AiRequest = typeof AiRequest.Type
export const AiCompletion = Schema.Struct({
  text: Schema.String,
  calls: Schema.Array(AiToolCall),
  raw: Schema.optionalKey(Schema.Unknown),
})
export type AiCompletion = typeof AiCompletion.Type

export interface AiProviderPort {
  readonly name: string
  readonly model: string
  complete(request: AiRequest): Promise<AiCompletion>
}

export const unavailableAi: AiProviderPort = {
  name: 'aucun',
  model: '',
  complete: async () => {
    throw new Error('Aucun fournisseur IA configuré.')
  },
}

export class AiPort extends Context.Service<AiPort, AiProviderPort>()('gresidence/AiPort') {}

export class AiProvider extends Context.Service<
  AiProvider,
  {
    readonly available: boolean
    readonly name: string
    readonly model: string
    complete(request: AiRequest): Effect.Effect<AiCompletion, AiUnavailable | AiFailed>
  }
>()('gresidence/AiProvider') {
  static readonly layer = Layer.effect(
    AiProvider,
    Effect.gen(function* () {
      const port = yield* AiPort
      const available = port !== unavailableAi
      return AiProvider.of({
        available,
        name: port.name,
        model: port.model,
        complete: request => {
          return available
            ? Effect.tryPromise({
                try: () => port.complete(request),
                catch: cause => new AiFailed({ reason: cause instanceof Error ? cause.message : String(cause) }),
              })
            : Effect.fail(new AiUnavailable())
        },
      })
    }),
  )
}
