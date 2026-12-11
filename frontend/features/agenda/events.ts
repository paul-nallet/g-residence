import type { Html } from 'effect/ui/html'

import { dateLabel } from '../../lib/format.ts'
import { Heading } from '../../components/Text.ts'
import { List, ListItem } from '../../components/List.ts'
import type { Event } from '../../../src/domain/agenda.ts'
import { type Tone, Token } from '../../components/Token.ts'
import { stack } from '../../../styled-system/patterns/index.js'

export const eventKindLabels: Record<Event['kind'], string> = {
  entry: 'Entrée prévue',
  exit: 'Départ prévu',
  inspection_entry: 'État des lieux d’entrée',
  inspection_exit: 'État des lieux de sortie',
  intervention: 'Intervention technique',
  technical_visit: 'Visite technique',
  cleaning: 'Ménage',
}

export const eventKindTokens: Record<Event['kind'], { readonly label: string; readonly tone: Tone }> = {
  entry: { label: 'Entrée', tone: 'green' },
  exit: { label: 'Départ', tone: 'orange' },
  inspection_entry: { label: 'EDL entrée', tone: 'purple' },
  inspection_exit: { label: 'EDL sortie', tone: 'purple' },
  intervention: { label: 'Intervention', tone: 'blue' },
  technical_visit: { label: 'Visite technique', tone: 'blue' },
  cleaning: { label: 'Ménage', tone: 'accent' },
}

export const statusLabels: Record<string, string> = {
  planned: 'Prévu',
  done: 'Réalisé',
  cancelled: 'Annulé',
  vacant: 'Libre',
  occupied: 'Occupé',
}
const stateTones: Record<string, Tone> = { done: 'green', occupied: 'green', cancelled: 'neutral' }

const eventHrefs: Partial<Record<Event['kind'], (event: Event) => string>> = {
  cleaning: event => '#cleaning/' + event.id,
  technical_visit: event => '#visits/' + event.visitId,
  intervention: event => '#technical/travaux/' + event.workId,
}

export const eventSubject = (event: Event) => {
  if (event.kind !== 'intervention' && event.kind !== 'technical_visit') return 'Lot ' + event.lotNumber
  return (event.title ?? '') + (event.place ? ' · ' + event.place : '')
}

export const eventHref = (event: Event) => eventHrefs[event.kind]?.(event) ?? '#lots/' + event.lotId

export const isOverdue = (event: Event, today: string) => event.status === 'planned' && event.date < today

export const StateToken = <M>(h: Html.H<M>, state: string) => {
  return Token(h, statusLabels[state] ?? state, stateTones[state] ?? 'blue')
}

export const EventStateToken = <M>(h: Html.H<M>, event: Event, today: string) => {
  return isOverdue(event, today) ? Token(h, 'En retard', 'red') : StateToken(h, event.status)
}

const eventDescription = (event: Event) => {
  return [dateLabel(event.date), event.duration ? event.duration + ' min' : '', event.resident, event.comment]
    .filter(Boolean)
    .join(' · ')
}

export interface EventListOptions {
  readonly events: ReadonlyArray<Event>
  readonly today: string
  readonly title?: string | undefined
}

export const EventList = <M>(h: Html.H<M>, options: EventListOptions) => {
  const title = options.title ?? 'Événements'
  return h.section.class(stack({ gap: '2' })).children(
    Heading(h, 2).children(title),
    List(h, {
      label: title,
      dividers: true,
      children: options.events.length
        ? options.events.map(event => {
            return ListItem(h, {
              key: event.id,
              label: `${event.time ? event.time + ' · ' : ''}${eventSubject(event)} · ${eventKindLabels[event.kind]}`,
              description: eventDescription(event),
              href: eventHref(event),
              end: [EventStateToken(h, event, options.today)],
              dividers: true,
            })
          })
        : [ListItem(h, { key: 'empty', label: 'Aucun événement sur cette période.', dividers: true })],
    }),
  )
}
