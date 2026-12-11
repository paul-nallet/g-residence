// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'notices' } as const

export class NoticesCreate extends UiHttpApi.CommandService<NoticesCreate>()('notices/create', {
  ...target,
  endpoint: 'create',
}) {}

export class NoticesUpdate extends UiHttpApi.CommandService<NoticesUpdate>()('notices/update', {
  ...target,
  endpoint: 'update',
}) {}

export class NoticesWithdraw extends UiHttpApi.CommandService<NoticesWithdraw>()('notices/withdraw', {
  ...target,
  endpoint: 'withdraw',
}) {}
