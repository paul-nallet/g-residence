// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'buildings' } as const

export class BuildingsList extends UiHttpApi.QueryService<BuildingsList>()('buildings/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class BuildingsCreate extends UiHttpApi.CommandService<BuildingsCreate>()('buildings/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [BuildingsList],
}) {}
