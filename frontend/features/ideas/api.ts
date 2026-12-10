import { UiHttpApi } from 'effect/ui'

import { Api } from '../../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../../effect/ApiClient.ts'

export class ListFeedback extends UiHttpApi.QueryService<ListFeedback>()('feedback/List', {
  api: Api,
  client: ApiClient,
  group: 'feedback',
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CreateFeedback extends UiHttpApi.CommandService<CreateFeedback>()('feedback/Create', {
  api: Api,
  client: ApiClient,
  group: 'feedback',
  endpoint: 'create',
  invalidates: () => [ListFeedback],
}) {}
