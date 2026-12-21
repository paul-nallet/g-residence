import { Effect } from 'effect'
import { HttpApiBuilder } from 'effect/http-api'

import { Api } from '../api/Api.ts'
import { httpErrors, notFound } from './errors.ts'
import { Notifications } from '../services/Notifications.ts'
import type { NotificationError } from '../domain/notifications.ts'

const toHttp = httpErrors<NotificationError>({
  NotificationNotFound: notFound('Notification introuvable.'),
})

export const NotificationsLive = HttpApiBuilder.group(
  Api,
  'notifications',
  Effect.fn(function* (handlers) {
    const notifications = yield* Notifications
    return handlers
      .handle('list', () => toHttp(notifications.list()))
      .handle('read', ({ params }) => toHttp(notifications.read(params.id)))
  }),
)
