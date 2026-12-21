// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'notifications' } as const

export class NotificationsList extends UiHttpApi.QueryService<NotificationsList>()('notifications/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class NotificationsRead extends UiHttpApi.CommandService<NotificationsRead>()('notifications/read', {
  ...target,
  endpoint: 'read',
  invalidates: () => [NotificationsList],
}) {}
