// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'lots' } as const

export class LotsList extends UiHttpApi.QueryService<LotsList>()('lots/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class LotsDetail extends UiHttpApi.QueryService<LotsDetail>()('lots/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class LotsCreate extends UiHttpApi.CommandService<LotsCreate>()('lots/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [LotsList, LotsDetail],
}) {}

export class LotsUpdate extends UiHttpApi.CommandService<LotsUpdate>()('lots/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => [LotsList, LotsDetail],
}) {}

export class LotsArchive extends UiHttpApi.CommandService<LotsArchive>()('lots/archive', {
  ...target,
  endpoint: 'archive',
  invalidates: () => [LotsList, LotsDetail],
}) {}
