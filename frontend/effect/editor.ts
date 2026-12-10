import { Schema } from 'effect'
import { Command, UiSchema } from 'effect/ui'

import { errorMessage } from './errors.ts'

export const EditorEvents = UiSchema.TaggedEnum({ Closed: {}, Saved: { message: Schema.String } })

export const savedOr = <A, B>(onSuccess: () => A, onFailure: (error: string) => B) => {
  return Command.match({ onSuccess, onFailure: (error: unknown) => onFailure(errorMessage(error)) })
}
