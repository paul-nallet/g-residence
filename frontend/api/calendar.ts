// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'calendar' } as const

export class CalendarList extends UiHttpApi.QueryService<CalendarList>()('calendar/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CalendarOverdue extends UiHttpApi.QueryService<CalendarOverdue>()('calendar/overdue', {
  ...target,
  endpoint: 'overdue',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}
