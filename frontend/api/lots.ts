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

export class LotsProposals extends UiHttpApi.QueryService<LotsProposals>()('lots/proposals', {
  ...target,
  endpoint: 'proposals',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class LotsUsualType extends UiHttpApi.QueryService<LotsUsualType>()('lots/usualType', {
  ...target,
  endpoint: 'usualType',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class LotsDetail extends UiHttpApi.QueryService<LotsDetail>()('lots/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class LotsPrepare extends UiHttpApi.CommandService<LotsPrepare>()('lots/prepare', {
  ...target,
  endpoint: 'prepare',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}

export class LotsDecide extends UiHttpApi.CommandService<LotsDecide>()('lots/decide', {
  ...target,
  endpoint: 'decide',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}

export class LotsForgetTypes extends UiHttpApi.CommandService<LotsForgetTypes>()('lots/forgetTypes', {
  ...target,
  endpoint: 'forgetTypes',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}

export class LotsCreate extends UiHttpApi.CommandService<LotsCreate>()('lots/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}

export class LotsUpdate extends UiHttpApi.CommandService<LotsUpdate>()('lots/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}

export class LotsArchive extends UiHttpApi.CommandService<LotsArchive>()('lots/archive', {
  ...target,
  endpoint: 'archive',
  invalidates: () => [LotsList, LotsProposals, LotsUsualType, LotsDetail],
}) {}
