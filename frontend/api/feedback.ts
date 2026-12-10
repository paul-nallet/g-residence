// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'feedback' } as const

export class FeedbackList extends UiHttpApi.QueryService<FeedbackList>()('feedback/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class FeedbackCreate extends UiHttpApi.CommandService<FeedbackCreate>()('feedback/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [FeedbackList],
}) {}
