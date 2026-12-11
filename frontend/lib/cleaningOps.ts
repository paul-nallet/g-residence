import { Schema } from 'effect'

import {
  type CleaningItem,
  CleaningItemKind,
  CleaningItemState,
  type CleaningTaskDetail,
} from '../../src/domain/cleaning.ts'

const opFields = {
  item: { kind: Schema.Literal('item'), itemId: Schema.String, state: CleaningItemState, note: Schema.String },
  checkAll: { kind: Schema.Literal('checkAll'), itemKind: CleaningItemKind },
  finish: { kind: Schema.Literal('finish'), report: Schema.String },
  comment: { kind: Schema.Literal('comment'), body: Schema.String },
} as const
const base = { id: Schema.String, taskId: Schema.String, at: Schema.String }
const fresh = { id: Schema.optionalKey(Schema.String), taskId: Schema.String }

export const CleaningOp = Schema.Union([
  Schema.Struct({ ...base, ...opFields.item }),
  Schema.Struct({ ...base, ...opFields.checkAll }),
  Schema.Struct({ ...base, ...opFields.finish }),
  Schema.Struct({ ...base, ...opFields.comment }),
])
export type CleaningOp = typeof CleaningOp.Type
export const NewCleaningOp = Schema.Union([
  Schema.Struct({ ...fresh, ...opFields.item }),
  Schema.Struct({ ...fresh, ...opFields.checkAll }),
  Schema.Struct({ ...fresh, ...opFields.finish }),
  Schema.Struct({ ...fresh, ...opFields.comment }),
])
export type NewCleaningOp = typeof NewCleaningOp.Type
export const Outbox = Schema.Struct({
  ops: Schema.Array(CleaningOp),
  sent: Schema.Array(Schema.Struct({ op: CleaningOp, at: Schema.Number })),
  failed: Schema.Array(Schema.Struct({ op: CleaningOp, message: Schema.String })),
  flushing: Schema.Boolean,
})
export type Outbox = typeof Outbox.Type

export const pendingSince = (box: Outbox, loadedAt: number) => {
  return [...box.sent.filter(entry => entry.at > loadedAt).map(entry => entry.op), ...box.ops]
}

const counts = (items: readonly CleaningItem[]) => {
  return {
    total: items.length,
    handled: items.filter(item => item.state !== 'todo').length,
    issues: items.filter(item => item.state === 'issue').length,
  }
}

const applyOne = (detail: CleaningTaskDetail, op: CleaningOp, author: string): CleaningTaskDetail => {
  if (op.taskId !== detail.task.id) return detail
  if (op.kind === 'comment')
    return detail.comments.some(comment => comment.id === op.id)
      ? detail
      : {
          ...detail,
          task: { ...detail.task, comments: detail.task.comments + 1 },
          comments: [...detail.comments, { id: op.id, kind: 'note', body: op.body, author, created_at: op.at }],
        }
  if (detail.task.status !== 'planned') return detail
  if (op.kind === 'finish') {
    if (detail.items.some(item => item.state === 'todo')) return detail
    return {
      ...detail,
      task: {
        ...detail.task,
        status: 'done',
        report: op.report,
        completed_at: op.at,
        completed_by: author,
        review: null,
        reviewed_at: null,
        reviewed_by: null,
      },
    }
  }
  const items = detail.items.map((item): CleaningItem => {
    if (op.kind === 'item' ? item.id !== op.itemId : item.kind !== op.itemKind || item.state !== 'todo') return item
    const state = op.kind === 'item' ? op.state : 'done'
    return {
      ...item,
      state,
      note: op.kind === 'item' && state === 'issue' ? op.note : '',
      updated_by: author,
      updated_at: op.at,
    }
  })
  return { ...detail, items, task: { ...detail.task, ...counts(items) } }
}

export const applyOps = (detail: CleaningTaskDetail, ops: readonly CleaningOp[], author: string) => {
  return ops.reduce((current, op) => applyOne(current, op, author), detail)
}

export const isSatisfied = (detail: CleaningTaskDetail, op: CleaningOp) => {
  if (op.kind === 'comment') return detail.comments.some(comment => comment.id === op.id)
  if (op.kind === 'finish') return detail.task.status === 'done'
  if (op.kind === 'checkAll') return !detail.items.some(item => item.kind === op.itemKind && item.state === 'todo')
  const item = detail.items.find(candidate => candidate.id === op.itemId)
  return !!item && item.state === op.state && (op.state !== 'issue' || item.note === op.note)
}
