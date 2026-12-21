// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'stock' } as const

export class StockList extends UiHttpApi.QueryService<StockList>()('stock/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StockPending extends UiHttpApi.QueryService<StockPending>()('stock/pending', {
  ...target,
  endpoint: 'pending',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StockDetail extends UiHttpApi.QueryService<StockDetail>()('stock/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StockMovements extends UiHttpApi.QueryService<StockMovements>()('stock/movements', {
  ...target,
  endpoint: 'movements',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StockTrend extends UiHttpApi.QueryService<StockTrend>()('stock/trend', {
  ...target,
  endpoint: 'trend',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class StockCreateView extends UiHttpApi.CommandService<StockCreateView>()('stock/createView', {
  ...target,
  endpoint: 'createView',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockUpdateView extends UiHttpApi.CommandService<StockUpdateView>()('stock/updateView', {
  ...target,
  endpoint: 'updateView',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockRemoveView extends UiHttpApi.CommandService<StockRemoveView>()('stock/removeView', {
  ...target,
  endpoint: 'removeView',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockPrepare extends UiHttpApi.CommandService<StockPrepare>()('stock/prepare', {
  ...target,
  endpoint: 'prepare',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockDecide extends UiHttpApi.CommandService<StockDecide>()('stock/decide', {
  ...target,
  endpoint: 'decide',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockCreate extends UiHttpApi.CommandService<StockCreate>()('stock/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockUpdate extends UiHttpApi.CommandService<StockUpdate>()('stock/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockThreshold extends UiHttpApi.CommandService<StockThreshold>()('stock/threshold', {
  ...target,
  endpoint: 'threshold',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockRemove extends UiHttpApi.CommandService<StockRemove>()('stock/remove', {
  ...target,
  endpoint: 'remove',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}

export class StockMove extends UiHttpApi.CommandService<StockMove>()('stock/move', {
  ...target,
  endpoint: 'move',
  invalidates: () => [StockList, StockPending, StockDetail, StockMovements, StockTrend],
}) {}
