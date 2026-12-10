import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { visitHref } from './points.ts'
import { PlanEditor } from './editors.ts'
import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { Link, Text } from '../../components/Text.ts'
import { VisitsTemplates } from '../../api/visits.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { setHashParams } from '../../effect/browser.ts'
import { SelectField } from '../../components/Fields.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { frequencyLabels, VisitTemplateSummary } from '../../../src/domain/visits.ts'

const PAGE_SIZE = 20
const Archive = Schema.Literals(['no', 'yes'])

export const TemplatesMessage = UiSchema.TaggedEnum({
  ChangedBuilding: { building: Schema.String },
  ChangedArchive: { archive: Archive },
  ChangedPage: { page: Schema.Number },
  RequestedPlan: { template: VisitTemplateSummary },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryTemplates = refetch('visits/RetryTemplates', VisitsTemplates)

export const TemplatesNoDeps = Html.component({
  name: 'VisitTemplates',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    building: Schema.String,
    archive: Archive,
    page: Schema.Number,
    plan: Schema.NullOr(VisitTemplateSummary),
    success: Schema.String,
  }),
  message: TemplatesMessage,
  queries: {
    templates: {
      query: VisitsTemplates,
      args: ({ model }) => ({ query: { building: model.building, archived: model.archive, page: model.page } }),
    },
    buildings: { query: BuildingsList, args: () => ({}) },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    return {
      building: params.get('batiment') ?? '',
      archive: params.get('archive') === 'yes' ? 'yes' : 'no',
      page: pageParam(params),
      plan: null,
      success: '',
    }
  },
  update: {
    ChangedBuilding: ($, { building }) => {
      return $.evolve({ building, page: 1 }).run(setHashParams({ batiment: building, page: '' }))
    },
    ChangedArchive: ($, { archive }) => {
      return $.evolve({ archive, page: 1 }).run(setHashParams({ archive: archive === 'no' ? '' : archive, page: '' }))
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedPlan: ($, { template }) => $.evolve({ plan: template, success: '' }),
    ClosedEditor: $ => $.evolve({ plan: null }),
    SavedEditor: ($, { message }) => $.evolve({ plan: null, success: message }),
    RequestedRetry: $ => $.run(RetryTemplates.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
    const retry = TemplatesMessage.RequestedRetry()
    return Page(h, {
      title: 'Modèles de visite',
      description: 'Préparer des checklists réutilisables, sans obligation pour planifier une visite.',
      actions: [
        LinkButton(h, { label: 'Voir les visites', href: '#visits' }),
        LinkButton(h, { label: 'Nouveau modèle', variant: 'primary', href: '#visits/templates/new' }),
      ],
      children: [
        Feedback(h, { success: model.success }),
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
          SelectField(h, {
            key: 'building',
            label: 'Bâtiment',
            value: model.building || 'all',
            options: [
              { value: 'all', label: 'Tous les bâtiments' },
              ...buildings.map(building => ({ value: building.id, label: building.name })),
            ],
            onUpdate: value => TemplatesMessage.ChangedBuilding({ building: value === 'all' ? '' : value }),
          }),
          SelectField(h, {
            key: 'archive',
            label: 'Afficher',
            value: model.archive,
            options: [
              { value: 'no', label: 'Modèles actifs' },
              { value: 'yes', label: 'Modèles archivés' },
            ],
            onUpdate: archive => TemplatesMessage.ChangedArchive({ archive: archive || 'no' }),
          }),
        ),
        AsyncResult.match(h.queries.templates, {
          onInitial: () => Loading(h, { error: '', retry }),
          onFailure: () => Loading(h, { error: resultError(h.queries.templates), retry }),
          onSuccess: ({ value: page }) => {
            if (!page.total)
              return Text(h).children('Aucun modèle. Vous pouvez en créer un ou planifier directement une visite.')
            return h.div.class(stack({ gap: '3' })).children(
              DataTable(h, {
                label: 'Modèles de visite',
                rows: page.items,
                rowKey: row => row.id,
                columns: [
                  { key: 'name', header: 'Modèle', cell: row => Link(h, '#visits/templates/' + row.id, [row.name]) },
                  { key: 'building', header: 'Bâtiment', cell: row => row.building },
                  { key: 'frequency', header: 'Fréquence', cell: row => frequencyLabels[row.frequency] },
                  { key: 'points', header: 'Points', cell: row => String(row.point_count) },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return row.planned_id
                        ? LinkButton(h, { label: 'Ouvrir la visite', size: 'sm', href: visitHref(row.planned_id) })
                        : ActionButton(h, {
                            label: 'Planifier une visite',
                            size: 'sm',
                            disabled: row.archived,
                            onPress: TemplatesMessage.RequestedPlan({ template: row }),
                          }).attr('aria-label', 'Planifier une visite : ' + row.name)
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des modèles',
                page: model.page,
                total: page.total,
                pageSize: PAGE_SIZE,
                onPage: next => TemplatesMessage.ChangedPage({ page: next }),
              }),
            )
          },
        }),
        model.plan
          ? PlanEditor(h, {
              key: 'plan:' + model.plan.id,
              props: { template: model.plan, visit: null, today: h.props.today },
              onEmit: {
                Closed: () => TemplatesMessage.ClosedEditor(),
                Saved: ({ message }) => TemplatesMessage.SavedEditor({ message }),
              },
            })
          : null,
      ],
    })
  },
})

export const VisitTemplates = TemplatesNoDeps.pipe(
  Component.provide(Layer.mergeAll(VisitsTemplates.layer, BuildingsList.layer)),
)
