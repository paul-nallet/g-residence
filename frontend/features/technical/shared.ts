import type { Html } from 'effect/ui/html'

import { dateLabel } from '../../lib/format.ts'
import { type Tone, Token } from '../../components/Token.ts'
import type { SelectItemOptions } from '../../components/Fields.ts'
import {
  type IssueStatus,
  type Location,
  type TechnicalOptions,
  type WorkActionKind,
  type WorkStatus,
  workStatusLabels,
  type WorkSummary,
} from '../../../src/domain/technical.ts'

export const sections = {
  works: { title: 'Travaux', description: 'Chantiers de la résidence, de la planification à la réception.' },
  issues: { title: 'Signalements', description: 'Problèmes constatés dans les lots et les parties communes.' },
  suppliers: { title: 'Fournisseurs', description: 'Prestataires techniques et leurs coordonnées.' },
  places: { title: 'Lieux', description: 'Lots et parties communes où situer signalements et travaux.' },
} as const
export type Section = keyof typeof sections

const workTones: Record<WorkStatus, Tone> = {
  to_plan: 'neutral',
  planned: 'blue',
  in_progress: 'orange',
  done: 'green',
  cancelled: 'neutral',
}
export const WorkToken = <M>(h: Html.H<M>, status: WorkStatus) => Token(h, workStatusLabels[status], workTones[status])

export const issueLabels: Record<IssueStatus, string> = {
  open: 'Ouvert',
  resolved: 'Résolu',
  dismissed: 'Classé sans suite',
}
const issueTones: Record<IssueStatus, Tone> = { open: 'orange', resolved: 'green', dismissed: 'neutral' }
export const IssueToken = <M>(h: Html.H<M>, status: IssueStatus) => Token(h, issueLabels[status], issueTones[status])

export const noteLabels = { note: 'Note', problem: 'Problème', status: 'Suivi' } as const
export const noteTones = { note: 'blue', problem: 'red', status: 'neutral' } as const

export const actionLabels: Record<WorkActionKind, { title: string; label: string; success: string }> = {
  start: { title: 'Démarrer le chantier', label: 'Démarrer', success: 'Chantier démarré.' },
  finish: { title: 'Terminer le chantier', label: 'Terminer', success: 'Chantier terminé.' },
  cancel: { title: 'Annuler le chantier', label: 'Annuler le chantier', success: 'Chantier annulé.' },
  reopen: { title: 'Rouvrir le chantier', label: 'Rouvrir', success: 'Chantier rouvert.' },
}

export const periodLabel = (start: string | null, end: string | null) => {
  if (!start && !end) return 'Non planifié'
  return (start ? dateLabel(start) : '…') + ' → ' + (end ? dateLabel(end) : '…')
}

export const workHref = (id: string) => '#technical/travaux/' + id

export const locationChoices = (
  options: TechnicalOptions,
  extra: ReadonlyArray<Location> = [],
): ReadonlyArray<SelectItemOptions> => {
  const archived = extra.filter(location => !options.locations.some(item => item.ref === location.ref))
  return [
    ...options.locations.map(location => ({ value: location.ref, label: location.label, group: location.group })),
    ...archived.map(location => ({ value: location.ref, label: location.label, group: 'Archivés' })),
  ]
}

export const reopenTarget = (work: Pick<WorkSummary, 'actual_start' | 'planned_start'>): WorkStatus => {
  if (work.actual_start) return 'in_progress'
  return work.planned_start ? 'planned' : 'to_plan'
}

export const workDestinations = (
  work: Pick<WorkSummary, 'status' | 'actual_start' | 'planned_start'>,
): ReadonlyArray<WorkStatus> => {
  if (work.status === 'done' || work.status === 'cancelled') return [reopenTarget(work)]
  if (work.status === 'in_progress') return ['done', 'cancelled']
  return [work.status === 'planned' ? 'to_plan' : 'planned', 'in_progress', 'done', 'cancelled']
}

export const moveAction = (closed: boolean, target: WorkStatus): WorkActionKind => {
  if (closed) return 'reopen'
  if (target === 'in_progress') return 'start'
  return target === 'done' ? 'finish' : 'cancel'
}
