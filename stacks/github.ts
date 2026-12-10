import * as Alchemy from 'alchemy'
import * as Layer from 'effect/Layer'
import * as Effect from 'effect/Effect'
import * as Redacted from 'effect/Redacted'
import * as GitHub from '@alchemy.run/github'
import * as Cloudflare from '@alchemy.run/cloudflare'

import { zone, accountId, repository } from './config.ts'

export default Alchemy.Stack(
  'GResidenceGitHub',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const credentials = yield* Cloudflare.CloudflareEnvironment.current
    if (credentials.accountId !== accountId)
      return yield* Effect.die(`Compte Cloudflare ${credentials.accountId} refusé : attendu ${accountId}.`)

    const token = yield* Cloudflare.ApiToken.AccountApiToken('CIToken', {
      accountId,
      policies: [
        {
          effect: 'allow',
          permissionGroups: [
            'Workers Scripts Write',
            'D1 Write',
            'Secrets Store Write',
            'Account Settings Write',
            'Workers Tail Read',
          ],
          resources: { [`com.cloudflare.api.account.${accountId}`]: '*' },
        },
        {
          effect: 'allow',
          permissionGroups: ['Zone Read', 'Workers Routes Write', 'DNS Read', 'DNS Write'],
          resources: { [`com.cloudflare.api.account.zone.${zone.id}`]: '*' },
        },
      ],
    })

    yield* GitHub.Secret('CloudflareApiToken', { ...repository, name: 'CLOUDFLARE_API_TOKEN', value: token.value })
    yield* GitHub.Secret('CloudflareAccountId', {
      ...repository,
      name: 'CLOUDFLARE_ACCOUNT_ID',
      value: Redacted.make(accountId),
    })
  }),
)
