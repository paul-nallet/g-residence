// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'studio' } as const

export class StudioStatus extends UiHttpApi.QueryService<StudioStatus>()('studio/status', {
  ...target,
  endpoint: 'status',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StudioAsk extends UiHttpApi.CommandService<StudioAsk>()('studio/ask', {
  ...target,
  endpoint: 'ask',
  invalidates: () => [StudioStatus],
}) {}
