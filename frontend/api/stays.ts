// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'stays' } as const

export class StaysCreate extends UiHttpApi.CommandService<StaysCreate>()('stays/create', {
  ...target,
  endpoint: 'create',
}) {}

export class StaysUpdate extends UiHttpApi.CommandService<StaysUpdate>()('stays/update', {
  ...target,
  endpoint: 'update',
}) {}

export class StaysAction extends UiHttpApi.CommandService<StaysAction>()('stays/action', {
  ...target,
  endpoint: 'action',
}) {}
