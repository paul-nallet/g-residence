import type { Html } from 'effect/ui/html'

import type { Stay } from '../../../src/domain/stays.ts'
import { type Tone, Token } from '../../components/Token.ts'
import type { Cleanliness } from '../../../src/domain/lots.ts'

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

export const hasCleanliness = (lot: { readonly occupancy: string; readonly cleanliness: Cleanliness }) => {
  return lot.occupancy !== 'occupied' || lot.cleanliness === 'out_of_service'
}

export const CleanlinessToken = <M>(h: Html.H<M>, cleanliness: Cleanliness) => {
  return Token(h, cleanlinessLabels[cleanliness], cleanlinessTones[cleanliness]).attr(
    'title',
    'État de propreté : ' + cleanlinessLabels[cleanliness].toLowerCase(),
  )
}

export const stayState = (stay: Pick<Stay, 'cancelled' | 'actual_end' | 'actual_start'>) => {
  if (stay.cancelled) return 'cancelled'
  if (stay.actual_end) return 'Terminé'
  return stay.actual_start ? 'occupied' : 'planned'
}
