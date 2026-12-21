// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'skills' } as const

export class SkillsState extends UiHttpApi.QueryService<SkillsState>()('skills/state', {
  ...target,
  endpoint: 'state',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class SkillsDecide extends UiHttpApi.CommandService<SkillsDecide>()('skills/decide', {
  ...target,
  endpoint: 'decide',
  invalidates: () => [SkillsState],
}) {}
