import { Schema } from 'effect'

import { MovementKind } from './stock.ts'
import { ProposalDecision } from './shared.ts'

export const SkillId = Schema.Literals(['stocks'])
export type SkillId = typeof SkillId.Type
export const SkillStatus = Schema.Literals(['proposed', 'published', 'rejected'])
export type SkillStatus = typeof SkillStatus.Type
export const SkillProposal = Schema.Struct({
  id: Schema.String,
  version: Schema.Int.check(Schema.isGreaterThanOrEqualTo(2)),
  content: Schema.String,
  summary: Schema.String,
  created_at: Schema.String,
})
export type SkillProposal = typeof SkillProposal.Type
export const SkillState = Schema.Struct({
  skill: SkillId,
  version: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  content: Schema.String,
  pending: Schema.NullOr(SkillProposal),
})
export type SkillState = typeof SkillState.Type
export const SkillDecisionInput = Schema.Struct({ id: Schema.String, ...ProposalDecision.fields })
export const SkillObservationAction = Schema.Literals(['approved', 'rejected', 'corrected', 'recorded'])
export type SkillObservationAction = typeof SkillObservationAction.Type
export const SkillObservation = Schema.Struct({
  action: SkillObservationAction,
  kind: MovementKind,
  comment: Schema.String,
  proposal_id: Schema.optionalKey(Schema.String),
})
export type SkillObservation = typeof SkillObservation.Type

export class SkillProposalNotFound extends Schema.TaggedError<SkillProposalNotFound>()('SkillProposalNotFound', {}) {}
export class SkillProposalConflict extends Schema.TaggedError<SkillProposalConflict>()('SkillProposalConflict', {}) {}
export type SkillError = SkillProposalNotFound | SkillProposalConflict

export const MAX_SKILL_OBSERVATIONS = 60
export const MAX_SKILL_COMMENT = 80
export const MAX_SKILL_CONTENT = 16000
export const LEARNED_RULES_HEADING = '## Règles apprises'

export const normalizeSkillComment = (value: string) => {
  const flat = [...value]
    .map(char => {
      const code = char.charCodeAt(0)
      return char === '`' || code < 32 || code === 127 ? ' ' : char
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.slice(0, MAX_SKILL_COMMENT)
}

const kindLabels = { in: 'entrée', out: 'sortie', count: 'inventaire' } as const
export const skillKinds = ['in', 'out', 'count'] as const

export const rulesFromObservations = (observations: ReadonlyArray<SkillObservation>) => {
  const rules: string[] = []
  for (const kind of skillKinds) {
    const recent = observations.filter(row => row.action !== 'rejected' && row.kind === kind).slice(0, 3)
    if (recent.length < 3) continue
    const comment = recent[0]?.comment ?? ''
    if (!comment) continue
    if (!recent.every(row => row.comment.toLocaleLowerCase('fr-FR') === comment.toLocaleLowerCase('fr-FR'))) {
      continue
    }
    rules.push(
      `Pour un mouvement de stock de type ${kindLabels[kind]}, proposer par défaut le commentaire « ${comment} ».`,
    )
  }
  return rules
}

export const extractLearnedRules = (content: string) => {
  const lines = content.split('\n')
  const start = lines.findIndex(line => line.trim() === LEARNED_RULES_HEADING)
  if (start === -1) return [] as string[]
  const rules: string[] = []
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break
    const trimmed = line.trim()
    if (trimmed.startsWith('- ')) rules.push(trimmed.slice(2))
  }
  return rules
}

export const renderSkillVersion = (content: string, version: number, rules: ReadonlyArray<string>) => {
  const lines = content.split('\n')
  const start = lines.findIndex(line => line.trim() === LEARNED_RULES_HEADING)
  const base = (start === -1 ? lines : lines.slice(0, start)).join('\n').trim()
  const updated = base.replace(/^(# [^\n]+) · version \d+$/m, `$1 · version ${version}`)
  return (
    rules.length ? `${updated}\n\n${LEARNED_RULES_HEADING}\n\n${rules.map(rule => `- ${rule}`).join('\n')}` : updated
  ).slice(0, MAX_SKILL_CONTENT)
}

export const summarizeSkillRules = (rules: ReadonlyArray<string>) => {
  if (!rules.length) return 'Retrait d’une règle apprise.'
  return rules.join(' ')
}
