// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'inspections' } as const

export class InspectionsCreate extends UiHttpApi.CommandService<InspectionsCreate>()('inspections/create', {
  ...target,
  endpoint: 'create',
}) {}

export class InspectionsUpdate extends UiHttpApi.CommandService<InspectionsUpdate>()('inspections/update', {
  ...target,
  endpoint: 'update',
}) {}
