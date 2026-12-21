import * as Alchemy from 'alchemy'
import * as Layer from 'effect/Layer'
import * as Effect from 'effect/Effect'
import * as Output from 'alchemy/Output'
import * as Redacted from 'effect/Redacted'
import * as GitHub from '@alchemy.run/github'
import * as AdoptPolicy from 'alchemy/AdoptPolicy'
import * as Cloudflare from '@alchemy.run/cloudflare'

import { zone, accountId, repository } from './stacks/config.ts'
import { SEED_ACCOUNTS, SEED_PASSWORD } from './scripts/seed-data.ts'
import { previewFixturesPath, writePreviewFixtures } from './scripts/preview-fixtures.ts'

const productionStage = 'production'
const previewStage = /^pr-\d+$/

export default Alchemy.Stack(
  'GResidence',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage
    const production = stage === productionStage
    if (!production && !previewStage.test(stage))
      return yield* Effect.die(`Stage « ${stage} » refusé : ${productionStage} ou pr-<numéro>.`)
    const credentials = yield* Cloudflare.CloudflareEnvironment.current
    if (credentials.accountId !== accountId)
      return yield* Effect.die(`Compte Cloudflare ${credentials.accountId} refusé : attendu ${accountId}.`)

    if (!production) yield* Effect.promise(writePreviewFixtures)
    const aiKey = process.env.AI_API_KEY ? Redacted.make(process.env.AI_API_KEY) : undefined

    const db = yield* Cloudflare.D1.Database('DB', {
      ...(production && { name: 'gresidence-production' }),
      migrations: './migrations',
      ...(!production && { importFiles: [previewFixturesPath] }),
    }).pipe(AdoptPolicy.adopt(production))

    const worker = yield* Cloudflare.Worker('Worker', {
      ...(production && { name: 'g-residence', domain: zone.domain }),
      ...(production && { crons: ['0 4 * * *', '0 5 * * *'] }),
      main: './src/index.ts',
      compatibility: { date: '2026-10-09' },
      assets: {
        directory: './public',
        notFoundHandling: 'single-page-application',
        runWorkerFirst: ['/api', '/api/*'],
      },
      observability: {
        enabled: true,
        logs: { enabled: true, invocationLogs: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      env: {
        DB: db,
        ADMIN_EMAIL: 'nalletpaul@icloud.com',
        AI_PROVIDER: aiKey ? 'anthropic' : '',
        AI_MODEL: '',
        ...(aiKey && { AI_API_KEY: aiKey }),
      },
    }).pipe(AdoptPolicy.adopt(production))

    const pullRequest = process.env.PULL_REQUEST
    if (!production && pullRequest)
      yield* GitHub.Comment('PreviewComment', {
        ...repository,
        issueNumber: Number(pullRequest),
        body: Output.interpolate`## Aperçu GResidence

**Adresse :** ${worker.url}

Base D1 neuve, toutes les migrations appliquées et le jeu de démonstration chargé. Commit ${process.env.COMMIT_SHA?.slice(0, 7) ?? '—'}.

Comptes de démonstration : ${SEED_ACCOUNTS.map(account => `${account.email} (${account.role})`).join(', ')}. Mot de passe : ${SEED_PASSWORD}.

_Ce commentaire est mis à jour à chaque push ; l’aperçu est détruit à la fermeture de la PR._`,
      })

    return { databaseId: db.databaseId, url: worker.url }
  }),
)
