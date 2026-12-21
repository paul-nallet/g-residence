import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { PriorityFilter } from './WorksTable.ts'
import { refetch } from '../../effect/queries.ts'
import { resultError } from '../../effect/errors.ts'
import { setHashParams } from '../../effect/browser.ts'
import { TechnicalIssues } from '../../api/technical.ts'
import { ActionButton } from '../../components/Button.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { pageParam, paramsOf } from '../../effect/params.ts'
import { PriorityToken, plural } from '../cleaning/status.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { DataTable, Pagination } from '../../components/Table.ts'
import { IssueEditor, priorityOptions, WorkEditor } from './editors.ts'
import { IssueToken, issueLabels, sections, workHref } from './shared.ts'
import { SelectField, TextField, FieldRow } from '../../components/Fields.ts'
import { Issue, IssueStatus, PAGE_SIZE } from '../../../src/domain/technical.ts'

const IssueFilter = Schema.Literals(['all', ...IssueStatus.literals])
const Editing = Schema.Union([
  Schema.TaggedStruct('Issue', { issue: Schema.NullOr(Issue) }),
  Schema.TaggedStruct('Work', { issue: Issue }),
])
type Editing = typeof Editing.Type

export const IssuesMessage = UiSchema.TaggedEnum({
  ClearedLot: {},
  ChangedSearch: { q: Schema.String },
  ChangedStatus: { status: IssueFilter },
  ChangedPriority: { priority: PriorityFilter },
  ChangedPage: { page: Schema.Number },
  RequestedEdit: { editing: Editing },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryIssues = refetch('technical/RetryIssues', TechnicalIssues)
const edit = (editing: Editing) => IssuesMessage.RequestedEdit({ editing })
export const priorityFilterOptions = [{ value: 'all' as const, label: 'Toutes les priorités' }, ...priorityOptions]

export const IssuesNoDeps = Html.component({
  name: 'TechnicalIssues',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    lotId: Schema.String,
    q: Schema.String,
    status: IssueFilter,
    priority: PriorityFilter,
    page: Schema.Number,
    editing: Schema.NullOr(Editing),
    success: Schema.String,
  }),
  message: IssuesMessage,
  queries: {
    issues: {
      query: TechnicalIssues,
      debounce: '250 millis',
      args: ({ model: { lotId, q, status, priority, page } }) => {
        return {
          query: {
            ...(lotId ? { lotId } : {}),
            ...(q.trim() ? { q } : {}),
            ...(priority === 'all' ? {} : { priority }),
            status,
            page,
          },
        }
      },
    },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    return {
      lotId: params.get('lot') ?? '',
      q: params.get('q') ?? '',
      status: IssueFilter.literals.find(value => value === params.get('statut')) ?? 'open',
      priority: PriorityFilter.literals.find(value => value === params.get('priorite')) ?? 'all',
      page: pageParam(params),
      editing: null,
      success: '',
    }
  },
  update: {
    ClearedLot: $ => $.evolve({ lotId: '', page: 1 }).run(setHashParams({ lot: '', page: '' })),
    ChangedSearch: ($, { q }) => $.evolve({ q, page: 1 }).run(setHashParams({ q, page: '' })),
    ChangedStatus: ($, { status }) => {
      return $.evolve({ status, page: 1 }).run(setHashParams({ statut: status === 'open' ? '' : status, page: '' }))
    },
    ChangedPriority: ($, { priority }) => {
      return $.evolve({ priority, page: 1 }).run(
        setHashParams({ priorite: priority === 'all' ? '' : priority, page: '' }),
      )
    },
    ChangedPage: ($, { page }) => $.evolve({ page }).run(setHashParams({ page: page === 1 ? '' : String(page) })),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetry: $ => $.run(RetryIssues.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const retry = IssuesMessage.RequestedRetry()
    const editing = model.editing
    const lot = AsyncResult.getOrElse(h.queries.issues, () => null)?.lot
    const onEmit = {
      Closed: () => IssuesMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => IssuesMessage.SavedEditor({ message }),
    }
    return Page(h, {
      ...sections.issues,
      actions: [
        ActionButton(h, {
          label: 'Signaler un problème',
          disabled: !!model.lotId && (!lot || !!lot.archived),
          variant: 'primary',
          onPress: edit({ _tag: 'Issue', issue: null }),
        }),
      ],
      children: [
        model.lotId
          ? FieldRow(h, 'filters').children(
              lot ? Link(h, '#lots/' + lot.id, ['Lot ' + lot.number + (lot.archived ? ' (archivé)' : '')]) : null,
              ActionButton(h, { label: 'Retirer le filtre de lot', size: 'sm', onPress: IssuesMessage.ClearedLot() }),
            )
          : null,
        FieldRow(h, 'filters').children(
          TextField(h, {
            key: 'q',
            label: 'Rechercher',
            type: 'search',
            placeholder: 'Titre, description, lieu',
            value: model.q,
            onUpdate: q => IssuesMessage.ChangedSearch({ q }),
          }),
          SelectField(h, {
            key: 'priority',
            label: 'Priorité',
            value: model.priority,
            options: priorityFilterOptions,
            onUpdate: priority => IssuesMessage.ChangedPriority({ priority: priority || 'all' }),
          }),
          SelectField(h, {
            key: 'status',
            label: 'État',
            value: model.status,
            options: [
              { value: 'all', label: 'Tous' },
              ...IssueStatus.literals.map(value => ({ value, label: issueLabels[value] })),
            ],
            onUpdate: status => IssuesMessage.ChangedStatus({ status: status || 'open' }),
          }),
        ),
        Feedback(h, { success: model.success }),
        AsyncResult.match(h.queries.issues, {
          onInitial: () => Loading(h, { error: '', retry }),
          onFailure: () => Loading(h, { error: resultError(h.queries.issues), retry }),
          onSuccess: ({ value: page }) => {
            if (!page.items.length) return Text(h).children('Aucun signalement ne correspond à ces critères.')
            return h.div.class(stack({ gap: '3' })).children(
              Span(h, { tone: 'muted', size: 'sm' }).children(
                plural(page.total, 'signalement', 'signalements') +
                  ' · ' +
                  plural(page.open, 'ouvert', 'ouverts') +
                  ' dans la résidence',
              ),
              DataTable(h, {
                label: 'Signalements',
                rows: page.items,
                rowKey: row => row.id,
                columns: [
                  {
                    key: 'title',
                    header: 'Signalement',
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Span(h, { bold: true }).children(row.title),
                          row.description ? Span(h, { tone: 'muted', size: 'xs' }).children(row.description) : null,
                        )
                    },
                  },
                  {
                    key: 'location',
                    header: 'Lieu',
                    cell: row => {
                      if (!row.location) return Span(h, { tone: 'muted' }).children('Parties communes')
                      if (row.location.ref.startsWith('lot:'))
                        return Link(h, '#lots/' + row.location.ref.slice(4), [row.location.label])
                      return row.location.label
                    },
                  },
                  {
                    key: 'reported',
                    header: 'Constaté le',
                    nowrap: true,
                    cell: row => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Span(h).children(dateLabel(row.reported_on)),
                          Span(h, { tone: 'muted', size: 'xs' }).children(row.actor),
                          row.cleaning_task_id
                            ? Link(h, '#cleaning/' + row.cleaning_task_id, ['Depuis un ménage'])
                            : null,
                        )
                    },
                  },
                  { key: 'priority', header: 'Priorité', cell: row => PriorityToken(h, row.priority) },
                  { key: 'status', header: 'État', cell: row => IssueToken(h, row.status) },
                  {
                    key: 'work',
                    header: 'Travaux',
                    cell: row => {
                      if (row.work_id) return Link(h, workHref(row.work_id), [row.work_title ?? 'Chantier'])
                      if (row.status !== 'open') return '—'
                      return ActionButton(h, {
                        label: 'Créer des travaux',
                        size: 'sm',
                        onPress: edit({ _tag: 'Work', issue: row }),
                      }).attr('aria-label', 'Créer des travaux pour ' + row.title)
                    },
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    cell: row => {
                      return ActionButton(h, {
                        label: 'Modifier',
                        size: 'sm',
                        onPress: edit({ _tag: 'Issue', issue: row }),
                      }).attr('aria-label', 'Modifier le signalement ' + row.title)
                    },
                  },
                ],
              }),
              Pagination(h, {
                label: 'Pagination des signalements',
                page: model.page,
                total: page.total,
                pageSize: PAGE_SIZE,
                onPage: next => IssuesMessage.ChangedPage({ page: next }),
              }),
            )
          },
        }),
        editing?._tag === 'Issue'
          ? IssueEditor(h, {
              key: 'issue:' + (editing.issue?.id ?? 'new'),
              props: { issue: editing.issue, today: h.props.today, initialLocation: lot ? 'lot:' + lot.id : '' },
              onEmit,
            })
          : null,
        editing?._tag === 'Work'
          ? WorkEditor(h, { key: 'work:' + editing.issue.id, props: { work: null, issue: editing.issue }, onEmit })
          : null,
      ],
    })
  },
})

export const Issues = IssuesNoDeps.pipe(Component.provide(TechnicalIssues.layer))
