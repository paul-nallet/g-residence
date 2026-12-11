// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'cleaning' } as const

export class CleaningOptions extends UiHttpApi.QueryService<CleaningOptions>()('cleaning/options', {
  ...target,
  endpoint: 'options',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningTemplates extends UiHttpApi.QueryService<CleaningTemplates>()('cleaning/templates', {
  ...target,
  endpoint: 'templates',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningTasks extends UiHttpApi.QueryService<CleaningTasks>()('cleaning/tasks', {
  ...target,
  endpoint: 'tasks',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningReviews extends UiHttpApi.QueryService<CleaningReviews>()('cleaning/reviews', {
  ...target,
  endpoint: 'reviews',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningLotTasks extends UiHttpApi.QueryService<CleaningLotTasks>()('cleaning/lotTasks', {
  ...target,
  endpoint: 'lotTasks',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningMovements extends UiHttpApi.QueryService<CleaningMovements>()('cleaning/movements', {
  ...target,
  endpoint: 'movements',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningTask extends UiHttpApi.QueryService<CleaningTask>()('cleaning/task', {
  ...target,
  endpoint: 'task',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningDay extends UiHttpApi.QueryService<CleaningDay>()('cleaning/day', {
  ...target,
  endpoint: 'day',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningReadiness extends UiHttpApi.QueryService<CleaningReadiness>()('cleaning/readiness', {
  ...target,
  endpoint: 'readiness',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class CleaningCreateTemplate extends UiHttpApi.CommandService<CleaningCreateTemplate>()(
  'cleaning/createTemplate',
  {
    ...target,
    endpoint: 'createTemplate',
    invalidates: () => {
      return [
        CleaningOptions,
        CleaningTemplates,
        CleaningTasks,
        CleaningReviews,
        CleaningLotTasks,
        CleaningMovements,
        CleaningTask,
        CleaningDay,
        CleaningReadiness,
      ]
    },
  },
) {}

export class CleaningUpdateTemplate extends UiHttpApi.CommandService<CleaningUpdateTemplate>()(
  'cleaning/updateTemplate',
  {
    ...target,
    endpoint: 'updateTemplate',
    invalidates: () => {
      return [
        CleaningOptions,
        CleaningTemplates,
        CleaningTasks,
        CleaningReviews,
        CleaningLotTasks,
        CleaningMovements,
        CleaningTask,
        CleaningDay,
        CleaningReadiness,
      ]
    },
  },
) {}

export class CleaningRemoveTemplate extends UiHttpApi.CommandService<CleaningRemoveTemplate>()(
  'cleaning/removeTemplate',
  {
    ...target,
    endpoint: 'removeTemplate',
    invalidates: () => {
      return [
        CleaningOptions,
        CleaningTemplates,
        CleaningTasks,
        CleaningReviews,
        CleaningLotTasks,
        CleaningMovements,
        CleaningTask,
        CleaningDay,
        CleaningReadiness,
      ]
    },
  },
) {}

export class CleaningCreate extends UiHttpApi.CommandService<CleaningCreate>()('cleaning/create', {
  ...target,
  endpoint: 'create',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningBulk extends UiHttpApi.CommandService<CleaningBulk>()('cleaning/bulk', {
  ...target,
  endpoint: 'bulk',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningOrder extends UiHttpApi.CommandService<CleaningOrder>()('cleaning/order', {
  ...target,
  endpoint: 'order',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningUpdate extends UiHttpApi.CommandService<CleaningUpdate>()('cleaning/update', {
  ...target,
  endpoint: 'update',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningStatus extends UiHttpApi.CommandService<CleaningStatus>()('cleaning/status', {
  ...target,
  endpoint: 'status',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningChecklist extends UiHttpApi.CommandService<CleaningChecklist>()('cleaning/checklist', {
  ...target,
  endpoint: 'checklist',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningCheckAll extends UiHttpApi.CommandService<CleaningCheckAll>()('cleaning/checkAll', {
  ...target,
  endpoint: 'checkAll',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningComment extends UiHttpApi.CommandService<CleaningComment>()('cleaning/comment', {
  ...target,
  endpoint: 'comment',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningReview extends UiHttpApi.CommandService<CleaningReview>()('cleaning/review', {
  ...target,
  endpoint: 'review',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningItem extends UiHttpApi.CommandService<CleaningItem>()('cleaning/item', {
  ...target,
  endpoint: 'item',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningCreateIssue extends UiHttpApi.CommandService<CleaningCreateIssue>()('cleaning/createIssue', {
  ...target,
  endpoint: 'createIssue',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}

export class CleaningCleanliness extends UiHttpApi.CommandService<CleaningCleanliness>()('cleaning/cleanliness', {
  ...target,
  endpoint: 'cleanliness',
  invalidates: () => {
    return [
      CleaningOptions,
      CleaningTemplates,
      CleaningTasks,
      CleaningReviews,
      CleaningLotTasks,
      CleaningMovements,
      CleaningTask,
      CleaningDay,
      CleaningReadiness,
    ]
  },
}) {}
