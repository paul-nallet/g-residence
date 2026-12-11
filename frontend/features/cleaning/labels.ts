import type { Html } from 'effect/ui/html'

import { plural } from './status.ts'
import { monthLabel } from '../../lib/format.ts'
import { roleLabels } from '../../lib/labels.ts'
import type { Role } from '../../../src/domain/accounts.ts'
import { type Tone, Token } from '../../components/Token.ts'
import type { Cleanliness } from '../../../src/domain/lots.ts'
import { parisDate, parisTime } from '../../../src/domain/rules.ts'
import {
  type CleaningItemKind,
  type CleaningItemState,
  type CleaningTask,
  CleaningType,
  isoWeekday,
} from '../../../src/domain/cleaning.ts'

export const kinds = ['task', 'check'] as const
export const kindTitles: Record<CleaningItemKind, string> = { task: 'À faire', check: 'À vérifier' }
export const itemTones: Record<CleaningItemState, Tone> = { todo: 'neutral', issue: 'orange', done: 'green' }
export const stateLabels: Record<CleaningItemKind, Record<CleaningItemState, string>> = {
  task: { todo: 'À faire', done: 'Fait', issue: 'Non fait' },
  check: { todo: 'À vérifier', done: 'Conforme', issue: 'Anomalie' },
}
export const examples: Record<CleaningItemKind, string> = {
  task: 'Aspirer les sols',
  check: 'Ampoules fonctionnelles',
}

export const cleaningTypeLabels: Record<CleaningType, string> = {
  departure: 'Départ',
  routine: 'Courant',
  deep: 'Remise en état',
  arrival: 'Avant entrée',
  commons: 'Parties communes',
}
export const cleaningTypeOptions = CleaningType.literals.map(value => ({ value, label: cleaningTypeLabels[value] }))

export const cleanlinessLabels: Record<Cleanliness, string> = {
  dirty: 'Sale',
  clean: 'Propre',
  inspected: 'Contrôlé',
  out_of_service: 'Hors service',
}
const cleanlinessTones: Record<Cleanliness, Tone> = {
  dirty: 'orange',
  clean: 'blue',
  inspected: 'green',
  out_of_service: 'neutral',
}

export const lotLabel = (lot: { readonly number: string; readonly building_name: string }) => {
  return 'Lot ' + lot.number + (lot.building_name ? ' · ' + lot.building_name : '')
}

export const pointsSummary = (items: ReadonlyArray<{ readonly kind: CleaningItemKind }>) => {
  const tasks = items.filter(item => item.kind === 'task').length
  return plural(tasks, 'tâche', 'tâches') + ' · ' + plural(items.length - tasks, 'vérification', 'vérifications')
}

export const CleanlinessToken = <M>(h: Html.H<M>, cleanliness: Cleanliness) => {
  return Token(h, cleanlinessLabels[cleanliness], cleanlinessTones[cleanliness]).attr(
    'title',
    'État de propreté : ' + cleanlinessLabels[cleanliness].toLowerCase(),
  )
}

export const CleaningTypeToken = <M>(h: Html.H<M>, type: CleaningType) => {
  if (type === 'routine') return null
  return Token(h, cleaningTypeLabels[type], type === 'departure' ? 'purple' : 'neutral')
}

export const ArrivalToken = <M>(h: Html.H<M>, task: Pick<CleaningTask, 'arrival' | 'status'>) => {
  return task.arrival && task.status === 'planned' ? Token(h, 'Arrivée ce jour', 'red') : null
}

const weekdays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const months = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

export const dayLabel = (date: string) => {
  const month = months[Number(date.slice(5, 7)) - 1] ?? ''
  return weekdays[isoWeekday(date) - 1] + ' ' + Number(date.slice(8, 10)) + ' ' + month
}

export const timeLabel = (instant: string) => {
  const day = parisDate(instant)
  return Number(day.slice(8, 10)) + ' ' + monthLabel(day, 'short') + ' à ' + parisTime(instant)
}

export const shortTarget = (task: Pick<CleaningTask, 'lot_id' | 'lot_number' | 'place_name'>) => {
  return task.lot_id ? 'Lot ' + task.lot_number : task.place_name
}

export const agentOptions = (
  agents: ReadonlyArray<{ readonly id: string; readonly name: string; readonly role: Role }>,
) => {
  return agents.map(agent => {
    return {
      value: agent.id,
      label: agent.name + ' · ' + roleLabels[agent.role],
      group: agent.role === 'cleaner' ? 'Agents de ménage' : 'Autres membres',
    }
  })
}
