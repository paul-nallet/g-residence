import { Option, Predicate } from 'effect'
import { AsyncResult } from 'effect/reactivity'

export const errorMessage = (error: unknown) => {
  if (Predicate.hasProperty(error, 'error') && Predicate.isString(error.error)) return error.error
  if (Predicate.isTagged(error, 'HttpApiClientError') && Predicate.hasProperty(error, 'kind')) {
    if (error.kind === 'TransportError') return 'Connexion impossible : vérifiez le réseau.'
    if (error.kind === 'SchemaError') return 'Réponse du serveur illisible.'
  }
  return 'Impossible de contacter le serveur.'
}

export const resultError = <A, E>(result: AsyncResult.AsyncResult<A, E>) => {
  return Option.match(AsyncResult.error(result), { onNone: () => 'Erreur inattendue.', onSome: errorMessage })
}
