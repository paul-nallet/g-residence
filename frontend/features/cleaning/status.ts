import { MessageSquare } from 'lucide'
import type { Html } from 'effect/ui/html'

import { Icon } from '../../components/Icon.ts'
import { Span } from '../../components/Text.ts'
import { StateToken } from '../agenda/events.ts'
import { type Tone, Token } from '../../components/Token.ts'
import { hstack } from '../../../styled-system/patterns/index.js'
import { type Priority, priorityLabels } from '../../../src/domain/priority.ts'
import { type CleaningReadiness, type CleaningTask, isReady } from '../../../src/domain/cleaning.ts'

const priorityTones: Record<Priority, Tone> = { low: 'neutral', normal: 'neutral', high: 'orange', urgent: 'red' }

export const plural = (count: number, one: string, many: string) => count + ' ' + (count > 1 ? many : one)

export const PriorityToken = <M>(h: Html.H<M>, priority: Priority) => {
  return Token(h, priorityLabels[priority], priorityTones[priority]).attr(
    'title',
    'Priorité ' + priorityLabels[priority].toLowerCase(),
  )
}

export const ReviewToken = <M>(h: Html.H<M>, task: Pick<CleaningTask, 'status' | 'review'>) => {
  if (task.status === 'done' && !task.review) return Token(h, 'À vérifier', 'orange')
  if (task.status === 'done' && task.review === 'approved') return Token(h, 'Validé', 'green')
  if (task.status === 'planned' && task.review === 'revision') return Token(h, 'À reprendre', 'red')
  return null
}

export const TaskState = <M>(h: Html.H<M>, task: CleaningTask) => {
  return h.span.class(hstack({ gap: '1', flexWrap: 'wrap' })).children(StateToken(h, task.status), ReviewToken(h, task))
}

export const taskComments = (task: Pick<CleaningTask, 'note' | 'report' | 'remarks' | 'comments'>) => {
  return [
    task.note && 'Consigne : ' + task.note,
    task.report && 'Commentaire : ' + task.report,
    ...task.remarks.map(remark => 'Constat · ' + remark),
    task.comments > 0 && plural(task.comments, 'commentaire', 'commentaires'),
  ].filter((comment): comment is string => Boolean(comment))
}

export const CommentIcon = <M>(h: Html.H<M>, comments: ReadonlyArray<string>) => {
  if (!comments.length) return null
  const label = comments.join('\n')
  return h.span.attrs({ 'role': 'img', 'aria-label': label, 'title': label }).children(Icon(h, MessageSquare))
}

export const TaskProgress = <M>(h: Html.H<M>, task: CleaningTask) => {
  return h.span
    .class(hstack({ gap: '2', flexWrap: 'wrap' }))
    .children(
      Span(h).children(task.total ? task.handled + '/' + task.total : '—'),
      task.issues > 0 ? Token(h, plural(task.issues, 'anomalie', 'anomalies'), 'orange') : null,
      CommentIcon(h, taskComments(task)),
    )
}

export const taskTarget = (task: Pick<CleaningTask, 'lot_id' | 'lot_number' | 'place_name' | 'building_name'>) => {
  return (
    (task.lot_id ? 'Lot ' + task.lot_number : task.place_name) + (task.building_name ? ' · ' + task.building_name : '')
  )
}

export const readinessCount = (readiness: CleaningReadiness) => {
  return new Set(
    [...readiness.arrivals.filter(lot => !isReady(lot)), ...readiness.to_prepare]
      .filter(lot => lot.task?.status !== 'planned')
      .map(lot => lot.lot_id),
  ).size
}
