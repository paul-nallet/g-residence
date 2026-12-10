import { Token } from '@astryxdesign/core/Token'
import { HStack } from '@astryxdesign/core/Stack'
import { Heading } from '@astryxdesign/core/Heading'
import type { ComponentProps, ReactNode } from 'react'
import { List, ListItem } from '@astryxdesign/core/List'

import { dateLabel } from './shared.tsx'
import { parisDate, parisTime } from '../../src/domain/rules.ts'

export type JournalTag = { label: string; color: ComponentProps<typeof Token>['color'] }
export type JournalEntry = {
  id: string
  body: string
  actor: string
  created_at: string
  tag?: JournalTag | undefined
}

const instantLabel = (instant: string) => dateLabel(parisDate(instant)) + ' à ' + parisTime(instant)

interface JournalProps {
  entries: readonly JournalEntry[]
  title?: string | undefined
  empty?: string | undefined
  action?: ReactNode | undefined
}

export function Journal({ entries, title = 'Journal', empty = 'Aucune entrée au journal.', action }: JournalProps) {
  return (
    <List
      hasDividers
      header={
        <HStack gap={3} wrap="wrap" hAlign="between" vAlign="center">
          <Heading level={2}>{title}</Heading>
          {action}
        </HStack>
      }
    >
      {entries.length ? (
        entries.map(entry => {
          return (
            <ListItem
              key={entry.id}
              label={entry.body}
              description={instantLabel(entry.created_at) + ' · ' + entry.actor}
              endContent={
                entry.tag && (
                  <Token label={entry.tag.label} {...(entry.tag.color ? { color: entry.tag.color } : {})} size="sm" />
                )
              }
            />
          )
        })
      ) : (
        <ListItem label={empty} />
      )}
    </List>
  )
}
