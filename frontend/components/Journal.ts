import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'

import { Heading } from './Text.ts'
import { List, ListItem } from './List.ts'
import { dateLabel } from '../lib/format.ts'
import { type Tone, Token } from './Token.ts'
import { parisDate, parisTime } from '../../src/domain/rules.ts'
import { hstack, stack } from '../../styled-system/patterns/index.js'

export interface JournalEntryOptions {
  readonly id: string
  readonly body: string
  readonly actor: string
  readonly created_at: string
  readonly tag?: { readonly label: string; readonly tone: Tone } | undefined
}

export interface JournalOptions<M> {
  readonly entries: ReadonlyArray<JournalEntryOptions>
  readonly title?: string | undefined
  readonly empty?: string | undefined
  readonly action?: View.Content<M> | undefined
}

export const instantLabel = (instant: string) => dateLabel(parisDate(instant)) + ' à ' + parisTime(instant)

export const Journal = <M>(h: Html.H<M>, options: JournalOptions<M>) => {
  const title = options.title ?? 'Journal'
  return h.section.class(stack({ gap: '2' })).children(
    h.div
      .class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' }))
      .children(Heading(h, 2).children(title), options.action ?? null),
    List(h, {
      label: title,
      dividers: true,
      children: options.entries.length
        ? options.entries.map(entry => {
            return ListItem(h, {
              key: entry.id,
              label: entry.body,
              description: instantLabel(entry.created_at) + ' · ' + entry.actor,
              end: entry.tag ? [Token(h, entry.tag.label, entry.tag.tone)] : [],
              dividers: true,
            })
          })
        : [ListItem(h, { key: 'empty', label: options.empty ?? 'Aucune entrée au journal.', dividers: true })],
    }),
  )
}
