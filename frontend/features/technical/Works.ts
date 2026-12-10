import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { Board } from '../../components/Board.ts'
import { paramsOf } from '../../effect/params.ts'
import { priorityFilterOptions } from './Issues.ts'
import { resultError } from '../../effect/errors.ts'
import { NavTabs } from '../../components/NavTabs.ts'
import { PriorityToken } from '../cleaning/status.ts'
import { Link, Span } from '../../components/Text.ts'
import { setHashParams } from '../../effect/browser.ts'
import { Badge, Token } from '../../components/Token.ts'
import { ActionButton } from '../../components/Button.ts'
import { WorkEditor, WorkMoveEditor } from './editors.ts'
import { instantLabel } from '../../components/Journal.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { SelectField, TextField } from '../../components/Fields.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { PriorityFilter, worksQuery, WorksTable } from './WorksTable.ts'
import { TechnicalOptions, TechnicalWorks } from '../../api/technical.ts'
import { locationChoices, periodLabel, sections, workDestinations, workHref } from './shared.ts'
import { PAGE_SIZE, WorkFilter, WorkStatus, workStatusLabels, type WorkSummary } from '../../../src/domain/technical.ts'

const WorksView = Schema.Literals(['tableau', 'liste'])
const columns = WorkStatus.literals
type Column = WorkStatus

const Pages = Schema.Struct({
  to_plan: Schema.Number,
  planned: Schema.Number,
  in_progress: Schema.Number,
  done: Schema.Number,
  cancelled: Schema.Number,
})
const firstPages = { to_plan: 1, planned: 1, in_progress: 1, done: 1, cancelled: 1 }

const Editing = Schema.Union([
  Schema.TaggedStruct('Create', {}),
  Schema.TaggedStruct('Move', { id: Schema.String, target: WorkStatus }),
])
type Editing = typeof Editing.Type

const workFilterLabels: Record<WorkFilter, string> = { active: 'En cours et à venir', all: 'Tous', ...workStatusLabels }

export const WorksMessage = UiSchema.TaggedEnum({
  ChangedSearch: { q: Schema.String },
  ChangedStatus: { status: WorkFilter },
  ChangedPriority: { priority: PriorityFilter },
  ChangedLocation: { location: Schema.String },
  ChangedSupplier: { supplier: Schema.String },
  ChangedView: { view: WorksView },
  ChangedColumnPage: { column: WorkStatus, page: Schema.Number },
  RequestedEdit: { editing: Editing },
  Moved: { id: Schema.String, from: Schema.String, to: Schema.String },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  Ignored: {},
})

const edit = (editing: Editing) => WorksMessage.RequestedEdit({ editing })

const Model = Schema.Struct({
  q: Schema.String,
  status: WorkFilter,
  priority: PriorityFilter,
  location: Schema.String,
  supplier: Schema.String,
  view: WorksView,
  pages: Pages,
  editing: Schema.NullOr(Editing),
  success: Schema.String,
  error: Schema.String,
})
type Model = typeof Model.Type

const columnQuery = (column: Column) => {
  return {
    query: TechnicalWorks,
    debounce: '250 millis' as const,
    args: ({ model }: { readonly model: Model }) => {
      return { query: { ...worksQuery(model), status: column, page: model.pages[column] } }
    },
  }
}

const visibleColumns = (status: WorkFilter) => {
  return columns.filter(column => {
    if (status === 'all') return true
    return status === 'active' ? column !== 'cancelled' : column === status
  })
}

const schedule = (work: WorkSummary) => {
  if (work.status === 'done' && work.actual_end) return 'Terminé le ' + dateLabel(work.actual_end)
  if (work.planned_start && work.planned_end) return periodLabel(work.planned_start, work.planned_end)
  if (work.planned_start) return 'Début prévu · ' + dateLabel(work.planned_start)
  if (work.planned_end) return 'Fin prévue · ' + dateLabel(work.planned_end)
  return ''
}

const filterReset = { pages: firstPages, success: '', error: '' }

export const WorksNoDeps = Html.component({
  name: 'TechnicalWorks',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Model,
  message: WorksMessage,
  queries: {
    options: { query: TechnicalOptions, args: () => ({}) },
    to_plan: columnQuery('to_plan'),
    planned: columnQuery('planned'),
    in_progress: columnQuery('in_progress'),
    done: columnQuery('done'),
    cancelled: columnQuery('cancelled'),
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    return {
      q: params.get('q') ?? '',
      status: WorkFilter.literals.find(value => value === params.get('statut')) ?? 'active',
      priority: PriorityFilter.literals.find(value => value === params.get('priorite')) ?? 'all',
      location: params.get('lieu') ?? '',
      supplier: params.get('fournisseur') ?? '',
      view: params.get('vue') === 'liste' ? 'liste' : 'tableau',
      pages: firstPages,
      editing: null,
      success: '',
      error: '',
    }
  },
  update: {
    ChangedSearch: ($, { q }) => $.evolve({ q, ...filterReset }).run(setHashParams({ q })),
    ChangedStatus: ($, { status }) => {
      return $.evolve({ status, ...filterReset }).run(setHashParams({ statut: status === 'active' ? '' : status }))
    },
    ChangedPriority: ($, { priority }) => {
      return $.evolve({ priority, ...filterReset }).run(setHashParams({ priorite: priority === 'all' ? '' : priority }))
    },
    ChangedLocation: ($, { location }) => $.evolve({ location, ...filterReset }).run(setHashParams({ lieu: location })),
    ChangedSupplier: ($, { supplier }) => {
      return $.evolve({ supplier, ...filterReset }).run(setHashParams({ fournisseur: supplier }))
    },
    ChangedView: ($, { view }) => $.evolve({ view }).run(setHashParams({ vue: view === 'tableau' ? '' : view })),
    ChangedColumnPage: ($, { column, page }) => $.evolve({ pages: { ...$.model.pages, [column]: page } }),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '', error: '' }),
    Moved: ($, { id, from, to }) => {
      const source = columns.find(column => column === from)
      const target = columns.find(column => column === to)
      if (!source || !target || source === target) return $
      const work = AsyncResult.getOrElse($.queries[source], () => null)?.items.find(item => item.id === id)
      if (!work) return $
      if (!workDestinations(work).includes(target)) {
        return $.evolve({
          success: '',
          error: `« ${work.title} » ne peut pas passer de « ${workStatusLabels[source]} » à « ${workStatusLabels[target]} ».`,
        })
      }
      return $.evolve({ editing: { _tag: 'Move', id, target }, success: '', error: '' })
    },
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    Ignored: $ => $,
  },
  view: (h, model) => {
    const { today } = h.props
    const options = AsyncResult.getOrElse(h.queries.options, () => null)
    const editing = model.editing
    const onEmit = {
      Closed: () => WorksMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => WorksMessage.SavedEditor({ message }),
    }
    const card = (work: WorkSummary) => {
      const closed = work.status === 'done' || work.status === 'cancelled'
      const when = schedule(work)
      return {
        id: work.id,
        label: work.title,
        content: [
          h.div.class(hstack({ gap: '2', alignItems: 'flex-start', justify: 'space-between' })).children(
            h.div
              .class(stack({ gap: '0.5', minWidth: '0' }))
              .children(
                Link(h, workHref(work.id), [work.title]),
                Span(h, { tone: 'muted', size: 'xs' }).children(work.locations.join(' · ')),
              ),
            ActionMenu(h, {
              key: 'move:' + work.id,
              props: {
                label: 'Déplacer le chantier ' + work.title,
                variant: 'ghost',
                actions: workDestinations(work).map(target => {
                  return { value: target, label: 'Déplacer vers « ' + workStatusLabels[target] + ' »' }
                }),
              },
              onEmit: {
                Picked: ({ value }) => {
                  const target = columns.find(column => column === value)
                  return target ? edit({ _tag: 'Move', id: work.id, target }) : WorksMessage.Ignored()
                },
              },
            }),
          ),
          h.div
            .class(hstack({ gap: '2', flexWrap: 'wrap' }))
            .children(
              PriorityToken(h, work.priority),
              work.next_intervention
                ? Token(h, 'Intervention · ' + instantLabel(work.next_intervention), 'blue')
                : null,
              !closed && work.planned_end && work.planned_end < today ? Token(h, 'Fin prévue dépassée', 'red') : null,
            ),
          work.suppliers.length ? Span(h, { tone: 'muted', size: 'xs' }).children(work.suppliers.join(' · ')) : null,
          when ? Span(h, { tone: 'muted', size: 'xs' }).children(when) : null,
          !work.next_intervention && !closed
            ? Span(h, { tone: 'muted', size: 'xs' }).children('Intervention à prévoir')
            : null,
        ],
      }
    }
    const column = (status: Column) => {
      const result = h.queries[status]
      const page = AsyncResult.getOrElse(result, () => null)
      const current = model.pages[status]
      const pages = Math.ceil((page?.total ?? 0) / PAGE_SIZE)
      const columnBody = () => {
        if (!page) return [Loading(h, { error: resultError(result), retry: WorksMessage.Ignored() })]
        return page.items.length ? undefined : [Span(h, { tone: 'muted', size: 'sm' }).children('Aucun chantier.')]
      }
      return {
        id: status,
        title: workStatusLabels[status],
        count: page ? Badge(h, page.total) : null,
        cards: page?.items.map(card) ?? [],
        body: columnBody(),
        footer:
          pages > 1
            ? [
                ActionButton(h, {
                  label: 'Précédent',
                  size: 'sm',
                  disabled: current === 1,
                  onPress: WorksMessage.ChangedColumnPage({ column: status, page: current - 1 }),
                }).attr('aria-label', 'Page précédente · ' + workStatusLabels[status]),
                `${current} / ${pages}`,
                ActionButton(h, {
                  label: 'Suivant',
                  size: 'sm',
                  disabled: current >= pages,
                  onPress: WorksMessage.ChangedColumnPage({ column: status, page: current + 1 }),
                }).attr('aria-label', 'Page suivante · ' + workStatusLabels[status]),
              ]
            : undefined,
      }
    }
    return Page(h, {
      ...sections.works,
      actions: [
        ActionButton(h, {
          label: 'Nouveau chantier',
          variant: 'primary',
          onPress: edit({ _tag: 'Create' }),
        }),
      ],
      children: [
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
          TextField(h, {
            key: 'q',
            label: 'Rechercher',
            type: 'search',
            placeholder: 'Titre, lieu, fournisseur',
            value: model.q,
            onUpdate: q => WorksMessage.ChangedSearch({ q }),
          }),
          SelectField(h, {
            key: 'priority',
            label: 'Priorité',
            value: model.priority,
            options: priorityFilterOptions,
            onUpdate: priority => WorksMessage.ChangedPriority({ priority: priority || 'all' }),
          }),
          SelectField(h, {
            key: 'status',
            label: 'Statut',
            value: model.status,
            options: WorkFilter.literals.map(value => ({ value, label: workFilterLabels[value] })),
            onUpdate: status => WorksMessage.ChangedStatus({ status: status || 'active' }),
          }),
          SelectField(h, {
            key: 'location',
            label: 'Lieu',
            value: model.location,
            placeholder: 'Tous les lieux',
            options: options ? locationChoices(options) : [],
            onUpdate: location => WorksMessage.ChangedLocation({ location }),
          }),
          SelectField(h, {
            key: 'supplier',
            label: 'Fournisseur',
            value: model.supplier,
            placeholder: 'Tous les fournisseurs',
            options: (options?.suppliers ?? []).map(item => ({ value: item.id, label: item.name })),
            onUpdate: supplier => WorksMessage.ChangedSupplier({ supplier }),
          }),
        ),
        Feedback(h, { error: model.error, success: model.success }),
        NavTabs(h, {
          label: 'Affichage des travaux',
          current: model.view,
          tabs: [
            { id: 'tableau', label: 'Tableau', onPress: WorksMessage.ChangedView({ view: 'tableau' }) },
            { id: 'liste', label: 'Liste', onPress: WorksMessage.ChangedView({ view: 'liste' }) },
          ],
        }),
        model.view === 'liste'
          ? WorksTable(h, {
              key: 'list:' + [model.q, model.status, model.location, model.supplier, model.priority].join('|'),
              props: {
                q: model.q,
                status: model.status,
                location: model.location,
                supplier: model.supplier,
                priority: model.priority,
              },
            })
          : Board(h, {
              key: 'board',
              label: 'Tableau des travaux',
              disabled: editing !== null,
              columns: visibleColumns(model.status).map(column),
              onMove: move => WorksMessage.Moved(move),
            }),
        editing?._tag === 'Create'
          ? WorkEditor(h, { key: 'create', props: { work: null, issue: null }, onEmit })
          : null,
        editing?._tag === 'Move'
          ? WorkMoveEditor(h, {
              key: `move:${editing.id}:${editing.target}`,
              props: { id: editing.id, target: editing.target, today },
              onEmit,
            })
          : null,
      ],
    })
  },
})

export const Works = WorksNoDeps.pipe(Component.provide(Layer.mergeAll(TechnicalOptions.layer, TechnicalWorks.layer)))
