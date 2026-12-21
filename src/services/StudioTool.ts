import { Effect, Schema } from 'effect'

import type { AiToolSpec } from './AiProvider.ts'
import type { StudioProposal } from '../domain/studio.ts'
import type { CurrentUser } from '../domain/CurrentUser.ts'

type Run = Effect.Effect<unknown, unknown, CurrentUser>
export type Tool = AiToolSpec & {
  label: string
  run: (input: unknown, propose: (proposal: StudioProposal) => void) => Run
}

const parametersSchema = (parameters: Schema.Codec<unknown, unknown>) => {
  const schema = Schema.toJsonSchemaDocument(parameters).schema as Record<string, unknown>
  return schema.type === 'object' ? schema : { type: 'object', properties: {}, additionalProperties: false }
}

export const tool = <S extends Schema.Codec<unknown, unknown>>(
  name: string,
  label: string,
  description: string,
  parameters: S,
  run: (input: S['Type'], propose: (proposal: StudioProposal) => void) => Run,
): Tool => {
  return {
    name,
    label,
    description,
    parameters: parametersSchema(parameters),
    run: (input, propose) => {
      return Effect.flatMap(Schema.decodeUnknownEffect(parameters)(input), decoded => run(decoded, propose))
    },
  }
}
