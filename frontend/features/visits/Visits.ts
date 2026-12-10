import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { visitHref } from './points.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { StateToken } from '../agenda/events.ts'
import { refetch } from '../../effect/queries.ts'
import { Token } from '../../components/Token.ts'
import { resultError } from '../../effect/errors.ts'
import { BuildingsList } from '../../api/buildings.ts'
import { setHashParams } from '../../effect/browser.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { VisitsList, VisitsTemplates } from '../../api/visits.ts'
import { SelectField, TextField } from '../../components/Fields.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { NewVisitEditor, PlanEditor, ScheduleEditor } from './editors.ts'
import { frequencyLabels, VisitTemplateSummary } from '../../../src/domain/visits.ts'

const PAGE_SIZE = 20
const VisitStatus = Schema.Literals(['all', 'planned', 'done', 'cancelled'])
const VisitsView = Schema.Literals(['visites', 'echeances'])
const statusOptions = [
  { value: 'all', label: 'Toutes' },
  { value: 'planned', label: 'Prévues' },
  { value: 'done', label: 'Réalisées' },
  { value: 'cancelled', label: 'Annulées' },
] as const

const Editing = Schema.Union([
  Schema.TaggedStruct('New', {}),
  Schema.TaggedStruct('Plan', { template: VisitTemplateSummary }),
  Schema.TaggedStruct('Schedule', { template: VisitTemplateSummary }),
])
type Editing = typeof Editing.Type

export const VisitsMessage = UiSchema.TaggedEnum({
  ChangedView: { view: VisitsView },
  ChangedBuilding: { building: Schema.String },
  ChangedStatus: { status: VisitStatus },
  ChangedSearch: { q: Schema.String },
  ChangedPage: { page: Schema.Number },
  ChangedDuePage: { page: Schema.Number },
  RequestedEdit: { editing: Editing },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryVisits = refetch('visits/RetryList', VisitsList)
const RetryDue = refetch('visits/RetryDue', VisitsTemplates)
const edit = (editing: Editing) => VisitsMessage.RequestedEdit({ editing })

export const VisitsNoDeps = Html.component({
  name: 'TechnicalVisits',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    view: VisitsView,
    building: Schema.String,
    status: VisitStatus,
    q: Schema.String,
    page: Schema.Number,
    duePage: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: VisitsMessage,
  queries: {
    visits: {
      query: VisitsList,
      debounce: '250 millis',
      args: ({ model: { building, status, q, page } }) => ({ query: { building, status, q, page } }),
    },
    due: {
      query: VisitsTemplates,
      args: ({ model }) => ({ query: { building: model.building, page: model.duePage } }),
    },
    buildings: { query: BuildingsList, args: () => ({}) },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    const status = statusOptions.find(option => option.value === params.get('statut'))?.value ?? 'all'
    return {
      view: params.get('vue') === 'echeances' ? 'echeances' : 'visites',
      building: params.get('batiment') ?? '',
      status,
      q: params.get('q') ?? '',
      page: pageParam(params),
      duePage: 1,
      editing: null,
      success: '',
    }
  },
  update: {
    ChangedView: ($, { view }) => {
      return $.evolve({ view, page: 1, duePage: 1 }).run(
        setHashParams({ vue: view === 'visites' ? '' : view, page: '' }),
      )
    },
    ChangedBuilding: ($, { building }) => {
      return $.evolve({ building, page: 1, duePage: 1 }).run(setHashParams({ batiment: building, page: '' }))
    },
    ChangedStatus: ($, { status }) => {
      return $.evolve({ status, page: 1 }).run(setHashParams({ statut: status === 'all' ? '' : status, page: '' }))
    },
    ChangedSearch: ($, { q }) => $.evolve({ q, page: 1 }).run(setHashParams({ q, page: '' })),
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    ChangedDuePage: ($, { page }) => $.evolve({ duePage: page }),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetry: $ => {
      const retry = $.model.view === 'visites' ? RetryVisits : RetryDue
      return $.run(retry.make().pipe(Command.asNoop))
    },
  },
  view: (h, model) => {
    const today = h.props.today
    const buildings = AsyncResult.getOrElse(h.queries.buildings, () => [])
    const due = model.view === 'echeances'
    const editing = model.editing
    const onEmit = {
      Closed: () => VisitsMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => VisitsMessage.SavedEditor({ message }),
    }
    const retry = VisitsMessage.RequestedRetry()
    const visitsTable = AsyncResult.match(h.queries.visits, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.visits), retry }),
      onSuccess: ({ value: page }) => {
        if (!page.total) {
          return Text(h).children(
            model.q || model.building || model.status !== 'all'
              ? 'Aucune visite ne correspond à ces critères.'
              : 'Aucune visite. Planifiez votre première tournée pour commencer le suivi du bâtiment.',
          )
        }
        return h.div.class(stack({ gap: '3' })).children(
          DataTable(h, {
            label: 'Visites techniques',
            rows: page.items,
            rowKey: row => row.id,
            columns: [
              { key: 'name', header: 'Visite', cell: row => Link(h, visitHref(row.id), [row.name]) },
              { key: 'building', header: 'Bâtiment', cell: row => row.building },
              {
                key: 'date',
                header: 'Date',
                nowrap: true,
                cell: row => {
                  return h.div
                    .class(stack({ gap: '1', alignItems: 'flex-start' }))
                    .children(
                      Span(h).children(dateLabel(row.completed_on ?? row.scheduled_on)),
                      row.status === 'planned' && row.scheduled_on < today ? Token(h, 'En retard', 'orange') : null,
                    )
                },
              },
              { key: 'status', header: 'Statut', cell: row => StateToken(h, row.status) },
              {
                key: 'handled',
                header: 'Points traités',
                cell: row => {
                  return `${row.handled}/${row.total} · ${row.anomalies} anomalie${row.anomalies > 1 ? 's' : ''}`
                },
              },
            ],
          }),
          Pagination(h, {
            label: 'Pagination des visites',
            page: model.page,
            total: page.total,
            pageSize: PAGE_SIZE,
            onPage: next => VisitsMessage.ChangedPage({ page: next }),
          }),
        )
      },
    })
    const dueTable = AsyncResult.match(h.queries.due, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.due), retry }),
      onSuccess: ({ value: page }) => {
        if (!page.total)
          return Text(h).children('Les prochaines échéances apparaîtront après avoir planifié une visite récurrente.')
        return h.div.class(stack({ gap: '3' })).children(
          DataTable(h, {
            label: 'Échéances des visites',
            rows: page.items,
            rowKey: row => row.id,
            columns: [
              { key: 'name', header: 'Tournée', cell: row => row.name },
              { key: 'building', header: 'Bâtiment', cell: row => row.building },
              {
                key: 'frequency',
                header: 'Fréquence',
                cell: row => {
                  return ActionButton(h, {
                    label: frequencyLabels[row.frequency],
                    size: 'sm',
                    variant: 'ghost',
                    onPress: edit({ _tag: 'Schedule', template: row }),
                  }).attr('aria-label', 'Modifier la fréquence de ' + row.name)
                },
              },
              {
                key: 'last',
                header: 'Dernière visite',
                nowrap: true,
                cell: row => (row.last_completed ? dateLabel(row.last_completed) : 'Aucune'),
              },
              {
                key: 'next',
                header: 'Prochaine échéance',
                cell: row => {
                  return h.div
                    .class(stack({ gap: '1', alignItems: 'flex-start' }))
                    .children(
                      Span(h).children(row.next_due ? dateLabel(row.next_due) : 'À la demande'),
                      row.next_due && row.next_due < today ? Token(h, 'Échéance dépassée', 'orange') : null,
                      row.planned_on
                        ? Span(h, { tone: 'muted', size: 'xs' }).children('Prévue le ' + dateLabel(row.planned_on))
                        : null,
                    )
                },
              },
              {
                key: 'actions',
                header: 'Actions',
                cell: row => {
                  return row.planned_id
                    ? LinkButton(h, { label: 'Ouvrir', size: 'sm', href: visitHref(row.planned_id) })
                    : ActionButton(h, {
                        label: 'Planifier la prochaine',
                        size: 'sm',
                        onPress: edit({ _tag: 'Plan', template: row }),
                      })
                },
              },
            ],
          }),
          Pagination(h, {
            label: 'Pagination des échéances',
            page: model.duePage,
            total: page.total,
            pageSize: PAGE_SIZE,
            onPage: next => VisitsMessage.ChangedDuePage({ page: next }),
          }),
        )
      },
    })
    return Page(h, {
      title: 'Visites techniques',
      description: 'Contrôler les bâtiments, noter les anomalies et suivre les prochaines visites.',
      actions: [
        ActionButton(h, {
          label: due ? 'Voir les visites' : 'Voir les échéances',
          onPress: VisitsMessage.ChangedView({ view: due ? 'visites' : 'echeances' }),
        }),
        LinkButton(h, { label: 'Modèles', href: '#visits/templates' }),
        ActionButton(h, { label: 'Planifier une visite', variant: 'primary', onPress: edit({ _tag: 'New' }) }),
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
            onUpdate: value => VisitsMessage.ChangedBuilding({ building: value === 'all' ? '' : value }),
          }),
          due
            ? null
            : SelectField(h, {
                key: 'status',
                label: 'Statut',
                value: model.status,
                options: statusOptions,
                onUpdate: status => VisitsMessage.ChangedStatus({ status: status || 'all' }),
              }),
          due
            ? null
            : TextField(h, {
                key: 'q',
                label: 'Rechercher',
                type: 'search',
                placeholder: 'Visite ou bâtiment',
                value: model.q,
                onUpdate: q => VisitsMessage.ChangedSearch({ q }),
              }),
        ),
        due ? dueTable : visitsTable,
        due
          ? Span(h, { tone: 'muted', size: 'sm' }).children(
              'La fréquence part de la dernière visite réalisée. La prochaine tournée reprend les mêmes points à contrôler.',
            )
          : null,
        editing?._tag === 'New'
          ? NewVisitEditor(h, { key: 'new', props: { building: model.building, today }, onEmit })
          : null,
        editing?._tag === 'Plan'
          ? PlanEditor(h, {
              key: 'plan:' + editing.template.id,
              props: { template: editing.template, visit: null, today },
              onEmit,
            })
          : null,
        editing?._tag === 'Schedule'
          ? ScheduleEditor(h, {
              key: 'schedule:' + editing.template.id,
              props: { template: editing.template, today },
              onEmit,
            })
          : null,
      ],
    })
  },
})

export const TechnicalVisits = VisitsNoDeps.pipe(
  Component.provide(Layer.mergeAll(VisitsList.layer, VisitsTemplates.layer, BuildingsList.layer)),
)
