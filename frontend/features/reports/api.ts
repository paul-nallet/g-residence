import { UiHttpApi } from 'effect/ui'

import { Api } from '../../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../../effect/ApiClient.ts'

export class WeeklyReport extends UiHttpApi.QueryService<WeeklyReport>()('reports/Weekly', {
  api: Api,
  client: ApiClient,
  group: 'reports',
  endpoint: 'weekly',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}
