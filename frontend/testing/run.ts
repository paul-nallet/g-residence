import { Effect, type Scope } from 'effect'

export const me = {
  id: 'u1',
  name: 'Julien Morel',
  email: 'gestion@gresidence.test',
  role: 'manager',
  residenceId: 'r1',
  residenceName: 'Résidence Les Tilleuls',
} as const

export const scenario = (body: () => Generator<Effect.Effect<unknown, unknown, Scope.Scope>, void>) => {
  return () => Effect.runPromise(Effect.scoped(Effect.gen(body)))
}
