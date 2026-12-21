// Généré par scripts/generate-ui-api.ts depuis src/api/Api.ts : ne pas modifier.
import { UiHttpApi } from 'effect/ui'

import { Api } from '../../src/api/Api.ts'
import { ApiClient, residenceKeys } from '../effect/ApiClient.ts'

const target = { api: Api, client: ApiClient, group: 'technical' } as const

export class TechnicalOptions extends UiHttpApi.QueryService<TechnicalOptions>()('technical/options', {
  ...target,
  endpoint: 'options',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalPlaces extends UiHttpApi.QueryService<TechnicalPlaces>()('technical/places', {
  ...target,
  endpoint: 'places',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalSuppliers extends UiHttpApi.QueryService<TechnicalSuppliers>()('technical/suppliers', {
  ...target,
  endpoint: 'suppliers',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalSupplier extends UiHttpApi.QueryService<TechnicalSupplier>()('technical/supplier', {
  ...target,
  endpoint: 'supplier',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalIssues extends UiHttpApi.QueryService<TechnicalIssues>()('technical/issues', {
  ...target,
  endpoint: 'issues',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalWorks extends UiHttpApi.QueryService<TechnicalWorks>()('technical/works', {
  ...target,
  endpoint: 'works',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalWork extends UiHttpApi.QueryService<TechnicalWork>()('technical/work', {
  ...target,
  endpoint: 'work',
  staleTime: '30 seconds',
  reactivityKeys: () => residenceKeys,
}) {}

export class TechnicalPendingInterventions extends UiHttpApi.QueryService<TechnicalPendingInterventions>()(
  'technical/pendingInterventions',
  {
    ...target,
    endpoint: 'pendingInterventions',
    staleTime: '30 seconds',
    reactivityKeys: () => residenceKeys,
  },
) {}

export class TechnicalCreatePlace extends UiHttpApi.CommandService<TechnicalCreatePlace>()('technical/createPlace', {
  ...target,
  endpoint: 'createPlace',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalUpdatePlace extends UiHttpApi.CommandService<TechnicalUpdatePlace>()('technical/updatePlace', {
  ...target,
  endpoint: 'updatePlace',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalCreateSupplier extends UiHttpApi.CommandService<TechnicalCreateSupplier>()(
  'technical/createSupplier',
  {
    ...target,
    endpoint: 'createSupplier',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalUpdateSupplier extends UiHttpApi.CommandService<TechnicalUpdateSupplier>()(
  'technical/updateSupplier',
  {
    ...target,
    endpoint: 'updateSupplier',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalCreateIssue extends UiHttpApi.CommandService<TechnicalCreateIssue>()('technical/createIssue', {
  ...target,
  endpoint: 'createIssue',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalUpdateIssue extends UiHttpApi.CommandService<TechnicalUpdateIssue>()('technical/updateIssue', {
  ...target,
  endpoint: 'updateIssue',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalCreateWork extends UiHttpApi.CommandService<TechnicalCreateWork>()('technical/createWork', {
  ...target,
  endpoint: 'createWork',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalUpdateWork extends UiHttpApi.CommandService<TechnicalUpdateWork>()('technical/updateWork', {
  ...target,
  endpoint: 'updateWork',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalActWork extends UiHttpApi.CommandService<TechnicalActWork>()('technical/actWork', {
  ...target,
  endpoint: 'actWork',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalAddNote extends UiHttpApi.CommandService<TechnicalAddNote>()('technical/addNote', {
  ...target,
  endpoint: 'addNote',
  invalidates: () => {
    return [
      TechnicalOptions,
      TechnicalPlaces,
      TechnicalSuppliers,
      TechnicalSupplier,
      TechnicalIssues,
      TechnicalWorks,
      TechnicalWork,
      TechnicalPendingInterventions,
    ]
  },
}) {}

export class TechnicalPrepareIntervention extends UiHttpApi.CommandService<TechnicalPrepareIntervention>()(
  'technical/prepareIntervention',
  {
    ...target,
    endpoint: 'prepareIntervention',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalDecideIntervention extends UiHttpApi.CommandService<TechnicalDecideIntervention>()(
  'technical/decideIntervention',
  {
    ...target,
    endpoint: 'decideIntervention',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalForgetInterventionDefaults extends UiHttpApi.CommandService<TechnicalForgetInterventionDefaults>()(
  'technical/forgetInterventionDefaults',
  {
    ...target,
    endpoint: 'forgetInterventionDefaults',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalCreateIntervention extends UiHttpApi.CommandService<TechnicalCreateIntervention>()(
  'technical/createIntervention',
  {
    ...target,
    endpoint: 'createIntervention',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}

export class TechnicalUpdateIntervention extends UiHttpApi.CommandService<TechnicalUpdateIntervention>()(
  'technical/updateIntervention',
  {
    ...target,
    endpoint: 'updateIntervention',
    invalidates: () => {
      return [
        TechnicalOptions,
        TechnicalPlaces,
        TechnicalSuppliers,
        TechnicalSupplier,
        TechnicalIssues,
        TechnicalWorks,
        TechnicalWork,
        TechnicalPendingInterventions,
      ]
    },
  },
) {}
