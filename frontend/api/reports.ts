// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'reports' } as const

export class ReportsWeekly extends UiHttpApi.QueryService<ReportsWeekly>()('reports/weekly', {
  ...target,
  endpoint: 'weekly',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}
