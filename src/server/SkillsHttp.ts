import { Effect } from 'effect'
import { HttpApiBuilder } from 'effect/http-api'

import { Api } from '../api/Api.ts'
import { Skills } from '../services/Skills.ts'
import type { SkillError } from '../domain/skills.ts'
import { conflict, httpErrors, notFound } from './errors.ts'

const toHttp = httpErrors<SkillError>({
  SkillProposalNotFound: notFound('Proposition de compétence introuvable.'),
  SkillProposalConflict: conflict('Cette proposition a déjà été traitée ou remplacée.'),
})

export const SkillsLive = HttpApiBuilder.group(
  Api,
  'skills',
  Effect.fn(function* (handlers) {
    const skills = yield* Skills
    return handlers
      .handle('state', () => toHttp(skills.state()))
      .handle('decide', ({ payload }) => toHttp(skills.decide(payload.id, payload)))
  }),
)
