// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'meters' } as const

export class MetersList extends UiHttpApi.QueryService<MetersList>()('meters/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class MetersDetail extends UiHttpApi.QueryService<MetersDetail>()('meters/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class MetersReadings extends UiHttpApi.QueryService<MetersReadings>()('meters/readings', {
  ...target,
  endpoint: 'readings',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class MetersConsumption extends UiHttpApi.QueryService<MetersConsumption>()('meters/consumption', {
  ...target,
  endpoint: 'consumption',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class MetersCreate extends UiHttpApi.CommandService<MetersCreate>()('meters/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [MetersList, MetersDetail, MetersReadings, MetersConsumption],
}) {}

export class MetersUpdate extends UiHttpApi.CommandService<MetersUpdate>()('meters/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => [MetersList, MetersDetail, MetersReadings, MetersConsumption],
}) {}

export class MetersRecord extends UiHttpApi.CommandService<MetersRecord>()('meters/record', {
  ...target,
  endpoint: 'record',
  invalidates: () => [MetersList, MetersDetail, MetersReadings, MetersConsumption],
}) {}

export class MetersCorrect extends UiHttpApi.CommandService<MetersCorrect>()('meters/correct', {
  ...target,
  endpoint: 'correct',
  invalidates: () => [MetersList, MetersDetail, MetersReadings, MetersConsumption],
}) {}
