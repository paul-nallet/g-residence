import { Effect, Schema } from 'effect'

import { Api } from '../api/Api.ts'
import type { Tool } from './StudioTool.ts'
import type { AiToolSpec } from './AiProvider.ts'
import { InvalidInput } from '../domain/errors.ts'
import { CurrentUser } from '../domain/CurrentUser.ts'
import type { StudioActionInfo, StudioProposal } from '../domain/studio.ts'

// oxlint-disable-next-line gresidence/schema-data -- contient des codecs Effect non sérialisables
type RuntimeEndpoint = {
  readonly identifier: string
  readonly method: string
  readonly path: string
  readonly params?: Schema.Codec<unknown, unknown> | undefined
  readonly query?: Schema.Codec<unknown, unknown> | undefined
  readonly payload: ReadonlyMap<string, { readonly schemas: ReadonlyArray<Schema.Codec<unknown, unknown>> }>
}
// oxlint-disable-next-line gresidence/schema-data -- contient des codecs Effect non sérialisables
type RuntimeGroup = { readonly endpoints: Readonly<Record<string, RuntimeEndpoint>> }

// oxlint-disable-next-line gresidence/schema-data -- contient des codecs Effect non sérialisables
type Descriptor = {
  readonly group: string
  readonly endpoint: string
  readonly method: string
  readonly path: string
  readonly summary: string
  readonly fields: ReadonlyArray<string>
  readonly schema: Schema.Codec<unknown, unknown>
}

const groupDefinitions = [
  ['buildings', 'Bâtiments'],
  ['lots', 'Lots et mouvements'],
  ['stays', 'Séjours'],
  ['notices', 'Préavis'],
  ['inspections', 'États des lieux'],
  ['meters', 'Relevés'],
  ['visits', 'Visites techniques'],
  ['stock', 'Stocks'],
  ['revenue', 'Prestations'],
  ['cleaning', 'Ménage'],
  ['technical', 'Technique'],
  ['calendar', 'Calendrier'],
  ['reports', 'Rapports'],
  ['feedback', 'Boîte à idées'],
] as const

const verbs: Readonly<Record<string, string>> = {
  list: 'Lister',
  detail: 'Détail',
  options: 'Options',
  readings: 'Relevés',
  movements: 'Mouvements',
  trend: 'Tendance',
  pending: 'Propositions en attente',
  proposals: 'Brouillons',
  usualType: 'Type habituel',
  year: 'Année',
  entries: 'Entrées',
  template: 'Modèle',
  templates: 'Modèles',
  supplier: 'Fournisseur',
  suppliers: 'Fournisseurs',
  places: 'Lieux',
  work: 'Chantier',
  works: 'Travaux',
  issues: 'Signalements',
  task: 'Tâche',
  tasks: 'Tâches',
  reviews: 'Vérifications',
  day: 'Journée',
  readiness: 'Préparation',
  consumption: 'Consommation',
  overdue: 'En retard',
  weekly: 'Bilan hebdomadaire',
  create: 'Créer',
  update: 'Modifier',
  archive: 'Archiver',
  action: 'Changer l’état',
  createView: 'Créer une vue',
  updateView: 'Modifier une vue',
  removeView: 'Supprimer une vue',
  prepare: 'Préparer une proposition',
  decide: 'Décider d’une proposition',
  forgetTypes: 'Oublier les types habituels',
  createTemplate: 'Créer un modèle',
  updateTemplate: 'Modifier un modèle',
  removeTemplate: 'Supprimer un modèle',
  bulk: 'Traiter en masse',
  order: 'Réordonner',
  status: 'Changer le statut',
  checklist: 'Enregistrer la checklist',
  checkAll: 'Tout cocher',
  comment: 'Ajouter un commentaire',
  review: 'Vérifier la tâche',
  item: 'Modifier un point',
  createIssue: 'Créer un signalement',
  cleanliness: 'Changer la propreté',
  createPlace: 'Créer un lieu',
  updatePlace: 'Modifier un lieu',
  createSupplier: 'Créer un fournisseur',
  updateSupplier: 'Modifier un fournisseur',
  updateIssue: 'Modifier un signalement',
  createWork: 'Créer des travaux',
  updateWork: 'Modifier des travaux',
  actWork: 'Changer l’état des travaux',
  addNote: 'Ajouter une note',
  prepareIntervention: 'Préparer une intervention',
  decideIntervention: 'Décider d’une intervention',
  forgetInterventionDefaults: 'Oublier les habitudes d’intervention',
  createIntervention: 'Créer une intervention',
  updateIntervention: 'Modifier une intervention',
  createDirect: 'Créer une visite',
  plan: 'Planifier',
  point: 'Modifier un point',
  act: 'Agir sur une visite',
  issue: 'Créer un signalement depuis la visite',
  record: 'Enregistrer',
  correct: 'Corriger',
  threshold: 'Modifier le seuil',
  move: 'Enregistrer un mouvement',
  withdraw: 'Retirer',
  remove: 'Supprimer',
}

const modelActions = new Set([
  'create',
  'update',
  'createView',
  'updateView',
  'createTemplate',
  'updateTemplate',
  'createPlace',
  'updatePlace',
  'createSupplier',
  'updateSupplier',
  'createIssue',
  'updateIssue',
  'createWork',
  'updateWork',
  'addNote',
  'prepare',
  'prepareIntervention',
  'createIntervention',
  'updateIntervention',
  'createDirect',
  'record',
  'correct',
  'move',
])

const awaiting = 'Action proposée. Elle sera appliquée après confirmation du gestionnaire.'

const groups = Api.groups as unknown as Readonly<Record<string, RuntimeGroup>>

const payloadSchema = (endpoint: RuntimeEndpoint) => {
  return endpoint.payload.get('application/json')?.schemas[0] ?? [...endpoint.payload.values()][0]?.schemas[0]
}

const descriptors: ReadonlyArray<Descriptor> = groupDefinitions.flatMap(([group, groupLabel]) => {
  const runtime = groups[group]
  if (!runtime) return []
  return Object.values(runtime.endpoints)
    .filter(endpoint => endpoint.method !== 'HEAD')
    .map(endpoint => {
      const payload = payloadSchema(endpoint)
      const requestFields: Record<string, Schema.Codec<unknown, unknown>> = {
        ...(endpoint.params ? { params: endpoint.params } : {}),
        ...(endpoint.query ? { query: endpoint.query } : {}),
        ...(payload ? { payload } : {}),
      }
      const schema = Schema.Struct({
        action: Schema.Literal(endpoint.identifier),
        ...requestFields,
      })
      const verb = verbs[endpoint.identifier] ?? endpoint.identifier
      return {
        group,
        endpoint: endpoint.identifier,
        method: endpoint.method,
        path: endpoint.path,
        summary: `${verb} · ${groupLabel}`,
        fields: Object.keys(requestFields),
        schema,
      }
    })
})

export const studioActionInfos: ReadonlyArray<StudioActionInfo> = descriptors.map(descriptor => {
  return {
    group: descriptor.group,
    endpoint: descriptor.endpoint,
    label: descriptor.summary,
    method: descriptor.method,
    path: descriptor.path,
    fields: descriptor.fields,
  }
})

export const studioActionTools = (): ReadonlyArray<Tool> => {
  return groupDefinitions.flatMap(([group, groupLabel]) => {
    const entries = descriptors.filter(
      descriptor => descriptor.group === group && descriptor.method !== 'GET' && modelActions.has(descriptor.endpoint),
    )
    if (!entries.length) return []
    const byEndpoint = new Map(entries.map(descriptor => [descriptor.endpoint, descriptor]))
    const parameters: Record<string, unknown> = {
      type: 'object',
      properties: { action: { type: 'string', enum: entries.map(descriptor => descriptor.endpoint) } },
      oneOf: entries.map(descriptor => Schema.toJsonSchemaDocument(descriptor.schema).schema),
    }
    const spec: AiToolSpec = {
      name: `donnees_${group}`,
      description:
        `Propose une action sur la rubrique ${groupLabel}. Fournis action et les champs params, query ou payload attendus. ` +
        'Toute action reste une proposition à confirmer par le gestionnaire ; ne prétends jamais qu’elle est appliquée. ' +
        entries.map(descriptor => `${descriptor.endpoint} : ${descriptor.summary}`).join(' ; '),
      parameters,
    }
    return [
      {
        ...spec,
        label: `Actions · ${groupLabel}`,
        run: (input, propose): Effect.Effect<string, unknown, CurrentUser> => {
          return Effect.gen(function* () {
            const named = yield* Schema.decodeUnknownEffect(Schema.Struct({ action: Schema.String }))(input)
            const descriptor = byEndpoint.get(named.action)
            if (!descriptor) return yield* new InvalidInput({ message: 'Action inconnue.' })
            const decoded = yield* Schema.decodeUnknownEffect(descriptor.schema)(input)
            const { action: _action, ...request } = decoded as { readonly action: string } & Record<string, unknown>
            const proposal: Extract<StudioProposal, { readonly kind: 'action' }> = {
              kind: 'action',
              summary: descriptor.summary,
              group: descriptor.group,
              endpoint: descriptor.endpoint,
              request,
            }
            propose(proposal)
            return awaiting
          })
        },
      },
    ]
  })
}
