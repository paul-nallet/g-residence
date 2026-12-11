// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'revenue' } as const

export class RevenueList extends UiHttpApi.QueryService<RevenueList>()('revenue/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class RevenueYear extends UiHttpApi.QueryService<RevenueYear>()('revenue/year', {
  ...target,
  endpoint: 'year',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class RevenueDetail extends UiHttpApi.QueryService<RevenueDetail>()('revenue/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class RevenueEntries extends UiHttpApi.QueryService<RevenueEntries>()('revenue/entries', {
  ...target,
  endpoint: 'entries',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class RevenueCreate extends UiHttpApi.CommandService<RevenueCreate>()('revenue/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [RevenueList, RevenueYear, RevenueDetail, RevenueEntries],
}) {}

export class RevenueUpdate extends UiHttpApi.CommandService<RevenueUpdate>()('revenue/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => [RevenueList, RevenueYear, RevenueDetail, RevenueEntries],
}) {}

export class RevenueRecord extends UiHttpApi.CommandService<RevenueRecord>()('revenue/record', {
  ...target,
  endpoint: 'record',
  invalidates: () => [RevenueList, RevenueYear, RevenueDetail, RevenueEntries],
}) {}

export class RevenueCorrect extends UiHttpApi.CommandService<RevenueCorrect>()('revenue/correct', {
  ...target,
  endpoint: 'correct',
  invalidates: () => [RevenueList, RevenueYear, RevenueDetail, RevenueEntries],
}) {}
