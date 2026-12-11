import { Check, X } from 'lucide'
import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { plural } from './status.ts'
import { Card } from '../../components/Card.ts'
import { Span, Text } from '../../components/Text.ts'
import { Banner } from '../../components/Feedback.ts'
import type { Outbox } from '../../lib/cleaningOps.ts'
import { Badge, Token } from '../../components/Token.ts'
import { parisTime } from '../../../src/domain/rules.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionButton, ToggleButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { itemTones, kindTitles, stateLabels, timeLabel } from './labels.ts'
import type {
  CleaningComment,
  CleaningCommentKind,
  CleaningItem,
  CleaningItemKind,
} from '../../../src/domain/cleaning.ts'

export const Lines = <M>(h: Html.H<M>, text: string) => {
  return h.span.class(stack({ gap: '0.5' })).children(
    text.split('\n').map((line, index) => {
      return h.span.key(String(index)).children(line)
    }),
  )
}

export interface OfflineStatusOptions<M> {
  readonly outbox: Outbox
  readonly savedAt: string | null
  readonly onDismiss: (opId: string) => M
}

const pendingText = (waiting: number) => {
  return waiting ? plural(waiting, 'action sera envoyée', 'actions seront envoyées') : 'vos actions seront envoyées'
}

export const OfflineStatus = <M>(h: Html.H<M>, options: OfflineStatusOptions<M>) => {
  const { outbox, savedAt } = options
  const waiting = outbox.ops.length
  const status = () => {
    if (savedAt) {
      return Banner(
        h,
        'warning',
        'Hors ligne · données enregistrées sur cet appareil à ' +
          parisTime(savedAt) +
          '. Vous pouvez continuer : ' +
          pendingText(waiting) +
          ' au retour du réseau.',
      )
    }
    if (!waiting) return null
    return Banner(
      h,
      'info',
      (outbox.flushing ? 'Envoi en cours · ' : 'En attente de réseau · ') +
        plural(waiting, 'action enregistrée sur cet appareil', 'actions enregistrées sur cet appareil'),
    )
  }
  return h.div.class(stack({ gap: '2' })).children(
    status(),
    outbox.failed.map(failure => {
      return h.div
        .key(failure.op.id)
        .class(stack({ gap: '1', alignItems: 'flex-start' }))
        .children(
          Banner(h, 'error', 'Action refusée au retour du réseau : ' + failure.message),
          ActionButton(h, { label: 'Ignorer', size: 'sm', onPress: options.onDismiss(failure.op.id) }),
        )
    }),
  )
}

export interface ItemListOptions<M> {
  readonly kind: CleaningItemKind
  readonly items: ReadonlyArray<CleaningItem>
  readonly editable: boolean
  readonly onSet: (item: CleaningItem, state: 'todo' | 'done') => M
  readonly onReport: (item: CleaningItem) => M
  readonly onCheckAll: (kind: CleaningItemKind) => M
  readonly action?: ((item: CleaningItem) => View.Content<M> | null) | undefined
}

const trace = (item: CleaningItem) => {
  return item.updated_by && item.updated_at ? item.updated_by + ', ' + timeLabel(item.updated_at) : ''
}

const itemStatus = <M>(h: Html.H<M>, item: CleaningItem) => {
  const labels = stateLabels[item.kind]
  if (item.state === 'issue') {
    return h.span
      .class(stack({ gap: '1' }))
      .children(
        h.span
          .class(hstack({ gap: '2', flexWrap: 'wrap' }))
          .children(
            Token(h, labels.issue, 'orange', X),
            item.note ? Span(h, { bold: true }).children(item.note) : null,
          ),
        trace(item) ? Span(h, { tone: 'muted', size: 'xs' }).children(trace(item)) : null,
      )
  }
  if (item.state === 'todo') {
    if (!item.note) return null
    return h.span
      .class(hstack({ gap: '2', flexWrap: 'wrap' }))
      .children(Token(h, 'À reprendre', 'orange'), Span(h, { bold: true }).children(item.note))
  }
  return Span(h, { tone: 'muted', size: 'xs' }).children(labels.done + (trace(item) ? ' · ' + trace(item) : ''))
}

export const ItemList = <M>(h: Html.H<M>, options: ItemListOptions<M>) => {
  const list = options.items.filter(item => item.kind === options.kind)
  if (!list.length) return null
  const todo = list.filter(item => item.state === 'todo').length
  const labels = stateLabels[options.kind]
  const controls = (item: CleaningItem) => {
    return h.div.class(hstack({ gap: '2', alignItems: 'stretch' })).children(
      h.div.class(stack({ flex: '1' })).children(
        ToggleButton(h, {
          label: labels.done,
          icon: Check,
          full: true,
          size: 'lg',
          variant: item.state === 'done' ? 'primary' : 'secondary',
          pressed: item.state === 'done',
          element: h.button.attr('aria-label', labels.done + ' : ' + item.label),
          onToggle: pressed => options.onSet(item, pressed ? 'done' : 'todo'),
        }),
      ),
      h.div.class(stack({ flex: '1' })).children(
        ToggleButton(h, {
          label: labels.issue,
          icon: X,
          full: true,
          size: 'lg',
          variant: item.state === 'issue' ? 'danger' : 'secondary',
          pressed: item.state === 'issue',
          element: h.button.attr('aria-label', labels.issue + ' : ' + item.label),
          onToggle: pressed => (pressed ? options.onReport(item) : options.onSet(item, 'todo')),
        }),
      ),
      options.action?.(item) ?? null,
    )
  }
  return Card(h, {
    title: kindTitles[options.kind],
    actions: [
      Badge(h, list.length - todo + '/' + list.length),
      options.editable && todo > 1
        ? ActionButton(h, {
            label: options.kind === 'task' ? 'Tout marquer fait' : 'Tout marquer conforme',
            size: 'sm',
            onPress: options.onCheckAll(options.kind),
          })
        : null,
    ],
    children: [
      List(h, {
        label: kindTitles[options.kind],
        dividers: true,
        children: list.map(item => {
          return h.li
            .key(item.id)
            .children(
              h.div
                .class(stack({ gap: '2', paddingBlock: '3' }))
                .children(
                  Text(h).children(item.label),
                  options.editable
                    ? [itemStatus(h, item), controls(item)]
                    : h.div
                        .class(hstack({ gap: '2', justifyContent: 'space-between', flexWrap: 'wrap' }))
                        .children(
                          itemStatus(h, item),
                          h.span
                            .class(hstack({ gap: '1' }))
                            .children(
                              options.action?.(item) ?? null,
                              Token(h, labels[item.state], itemTones[item.state]),
                            ),
                        ),
                ),
            )
        }),
      }),
    ],
  })
}

const commentTitles: Record<CleaningCommentKind, string> = {
  note: 'Commentaire',
  approved: 'Validation',
  revision: 'Reprise demandée',
}

const commentToken = <M>(h: Html.H<M>, kind: CleaningCommentKind) => {
  if (kind === 'approved') return Token(h, 'Validé', 'green')
  return kind === 'revision' ? Token(h, 'À reprendre', 'red') : null
}

export const CommentThread = <M>(
  h: Html.H<M>,
  options: { readonly comments: ReadonlyArray<CleaningComment>; readonly add?: M | undefined },
) => {
  const { comments } = options
  return Card(h, {
    title: 'Commentaires',
    actions: [
      comments.length ? Badge(h, comments.length) : null,
      options.add === undefined ? null : ActionButton(h, { label: 'Commenter', size: 'sm', onPress: options.add }),
    ],
    children: [
      comments.length
        ? List(h, {
            label: 'Commentaires',
            dividers: true,
            children: comments.map(comment => {
              return ListItem(h, {
                key: comment.id,
                label: comment.body ? Lines(h, comment.body) : commentTitles[comment.kind],
                description:
                  commentTitles[comment.kind] + ' · ' + comment.author + ', ' + timeLabel(comment.created_at),
                end: [commentToken(h, comment.kind)],
              })
            }),
          })
        : Text(h, { tone: 'muted' }).children('Aucun commentaire pour l’instant.'),
    ],
  })
}
