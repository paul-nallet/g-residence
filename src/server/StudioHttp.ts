import { Effect } from 'effect'
import { HttpApiBuilder } from 'effect/http-api'

import { Api } from '../api/Api.ts'
import { Studio } from '../services/Studio.ts'
import { badRequest, serviceUnavailable, sqlFailure, tooManyRequests } from './errors.ts'

export const StudioLive = HttpApiBuilder.group(
  Api,
  'studio',
  Effect.fn(function* (handlers) {
    const studio = yield* Studio
    return handlers
      .handle('status', () => studio.status)
      .handle('ask', ({ payload }) => {
        return studio.ask(payload).pipe(
          Effect.catchTags({
            AiUnavailable: () => {
              return Effect.fail(serviceUnavailable('Aucun fournisseur IA n’est configuré pour cette installation.')())
            },
            AiFailed: error => {
              return Effect.fail(serviceUnavailable('Le fournisseur IA n’a pas répondu : ' + error.reason)())
            },
            AiTooManySteps: () => {
              return Effect.fail(badRequest('La demande nécessite trop d’étapes. Reformulez-la plus précisément.')())
            },
            StudioQuotaExceeded: () => {
              return Effect.fail(tooManyRequests('Limite quotidienne de l’assistant atteinte. Réessayez demain.')())
            },
            SqlError: error => sqlFailure(error),
          }),
        )
      })
  }),
)

export const StudioEventsLive = HttpApiBuilder.group(
  Api,
  'studioEvents',
  Effect.fn(function* (handlers) {
    const studio = yield* Studio
    return handlers.handle('stream', ({ payload }) => {
      return studio.stream(payload).pipe(
        Effect.catchTags({
          AiUnavailable: () => {
            return Effect.fail(serviceUnavailable('Aucun fournisseur IA n’est configuré pour cette installation.')())
          },
          StudioQuotaExceeded: () => {
            return Effect.fail(tooManyRequests('Limite quotidienne de l’assistant atteinte. Réessayez demain.')())
          },
          SqlError: error => sqlFailure(error),
        }),
      )
    })
  }),
)
