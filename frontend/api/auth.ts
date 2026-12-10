// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'auth' } as const

export class AuthStatus extends UiHttpApi.QueryService<AuthStatus>()('auth/status', {
  ...target,
  endpoint: 'status',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class AuthPreview extends UiHttpApi.QueryService<AuthPreview>()('auth/preview', {
  ...target,
  endpoint: 'preview',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class AuthSetup extends UiHttpApi.CommandService<AuthSetup>()('auth/setup', {
  ...target,
  endpoint: 'setup',
  invalidates: () => [AuthStatus, AuthPreview],
}) {}

export class AuthLogin extends UiHttpApi.CommandService<AuthLogin>()('auth/login', {
  ...target,
  endpoint: 'login',
  invalidates: () => [AuthStatus, AuthPreview],
}) {}

export class AuthLogout extends UiHttpApi.CommandService<AuthLogout>()('auth/logout', {
  ...target,
  endpoint: 'logout',
  invalidates: () => [AuthStatus, AuthPreview],
}) {}

export class AuthAccept extends UiHttpApi.CommandService<AuthAccept>()('auth/accept', {
  ...target,
  endpoint: 'accept',
  invalidates: () => [AuthStatus, AuthPreview],
}) {}
