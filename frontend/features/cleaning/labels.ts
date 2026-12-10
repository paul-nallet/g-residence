import type { Html } from 'effect/ui/html'

import { plural } from './status.ts'
import { type Tone, Token } from '../../components/Token.ts'
import type { Cleanliness } from '../../../src/domain/lots.ts'
import {
  type CleaningItemKind,
  type CleaningItemState,
  type CleaningTask,
  CleaningType,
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
