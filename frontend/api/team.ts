// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'team' } as const

export class TeamList extends UiHttpApi.QueryService<TeamList>()('team/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TeamInvite extends UiHttpApi.CommandService<TeamInvite>()('team/invite', {
  ...target,
  endpoint: 'invite',
  invalidates: () => [TeamList],
}) {}

export class TeamRevoke extends UiHttpApi.CommandService<TeamRevoke>()('team/revoke', {
  ...target,
  endpoint: 'revoke',
  invalidates: () => [TeamList],
}) {}

export class TeamMember extends UiHttpApi.CommandService<TeamMember>()('team/member', {
  ...target,
  endpoint: 'member',
  invalidates: () => [TeamList],
}) {}
