// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'visits' } as const

export class VisitsTemplates extends UiHttpApi.QueryService<VisitsTemplates>()('visits/templates', {
  ...target,
  endpoint: 'templates',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class VisitsTemplate extends UiHttpApi.QueryService<VisitsTemplate>()('visits/template', {
  ...target,
  endpoint: 'template',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class VisitsList extends UiHttpApi.QueryService<VisitsList>()('visits/list', {
  ...target,
  endpoint: 'list',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class VisitsDetail extends UiHttpApi.QueryService<VisitsDetail>()('visits/detail', {
  ...target,
  endpoint: 'detail',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class VisitsCreateDirect extends UiHttpApi.CommandService<VisitsCreateDirect>()('visits/createDirect', {
  ...target,
  endpoint: 'createDirect',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsCreateTemplate extends UiHttpApi.CommandService<VisitsCreateTemplate>()('visits/createTemplate', {
  ...target,
  endpoint: 'createTemplate',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsUpdateTemplate extends UiHttpApi.CommandService<VisitsUpdateTemplate>()('visits/updateTemplate', {
  ...target,
  endpoint: 'updateTemplate',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsCreate extends UiHttpApi.CommandService<VisitsCreate>()('visits/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsPlan extends UiHttpApi.CommandService<VisitsPlan>()('visits/plan', {
  ...target,
  endpoint: 'plan',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsPoint extends UiHttpApi.CommandService<VisitsPoint>()('visits/point', {
  ...target,
  endpoint: 'point',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsAct extends UiHttpApi.CommandService<VisitsAct>()('visits/act', {
  ...target,
  endpoint: 'act',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}

export class VisitsIssue extends UiHttpApi.CommandService<VisitsIssue>()('visits/issue', {
  ...target,
  endpoint: 'issue',
  invalidates: () => [VisitsTemplates, VisitsTemplate, VisitsList, VisitsDetail],
}) {}
