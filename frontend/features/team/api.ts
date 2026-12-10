import { UiHttpApi } from 'effect/ui'

import { Api } from '../../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'team' } as const

export class ListTeam extends UiHttpApi.QueryService<ListTeam>()('team/List', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class InviteMember extends UiHttpApi.CommandService<InviteMember>()('team/Invite', {
  ...target,
  endpoint: 'invite',
  invalidates: () => [ListTeam],
}) {}

export class RevokeInvitation extends UiHttpApi.CommandService<RevokeInvitation>()('team/Revoke', {
  ...target,
  endpoint: 'revoke',
  invalidates: () => [ListTeam],
}) {}

export class UpdateMember extends UiHttpApi.CommandService<UpdateMember>()('team/Member', {
  ...target,
  endpoint: 'member',
  invalidates: () => [ListTeam],
}) {}
