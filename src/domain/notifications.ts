import { Schema } from 'effect'

import { MovementKind } from './stock.ts'

export const StockNotification = Schema.Struct({
  id: Schema.String,
  proposal_id: Schema.String,
  item_id: Schema.String,
  item_name: Schema.String,
  unit: Schema.String,
  kind: MovementKind,
  quantity: Schema.Number,
  occurred_on: Schema.String,
  comment: Schema.String,
  day: Schema.String,
  created_at: Schema.String,
})
export type StockNotification = typeof StockNotification.Type
export const NotificationPage = Schema.Struct({
  items: Schema.Array(StockNotification),
  total: Schema.Number,
})
export type NotificationPage = typeof NotificationPage.Type

export class NotificationNotFound extends Schema.TaggedError<NotificationNotFound>()('NotificationNotFound', {}) {}
export type NotificationError = NotificationNotFound
