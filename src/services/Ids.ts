import { WebCrypto } from 'effect/crypto'
import { Context, Effect, Layer } from 'effect'

const make = Effect.gen(function* () {
  const webCrypto = yield* WebCrypto.WebCrypto
  const uuid = (): string => webCrypto.randomUUID()
  return { token: () => uuid() + uuid(), uuid }
})

export class Ids extends Context.Service<Ids, Effect.Success<typeof make>>()('gresidence/Ids') {
  static readonly layer = Layer.effect(Ids, make)

  static readonly sequence = (prefix = 'id') => {
    return Layer.sync(Ids, (): Ids['Service'] => {
      let counter = 0
      const uuid = () => `${prefix}-${++counter}`
      return { token: () => `token-${uuid()}`, uuid }
    })
  }
}
