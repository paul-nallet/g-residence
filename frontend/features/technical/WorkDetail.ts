import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { StateToken } from '../agenda/events.ts'
import { refetch } from '../../effect/queries.ts'
import { Token } from '../../components/Token.ts'
import { setCrumb } from '../../effect/browser.ts'
import { resultError } from '../../effect/errors.ts'
import { PriorityToken } from '../cleaning/status.ts'
import { DataTable } from '../../components/Table.ts'
import { TechnicalWork } from '../../api/technical.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { instantLabel, Journal } from '../../components/Journal.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { Intervention, WorkActionKind } from '../../../src/domain/technical.ts'
import { IssueToken, noteLabels, noteTones, periodLabel, WorkToken } from './shared.ts'
import { InterventionEditor, NoteEditor, WorkActionEditor, WorkEditor } from './editors.ts'

const Editing = Schema.Union([
  Schema.TaggedStruct('Edit', {}),
  Schema.TaggedStruct('Action', { action: WorkActionKind }),
  Schema.TaggedStruct('Note', {}),
  Schema.TaggedStruct('Intervention', { intervention: Schema.NullOr(Intervention) }),
])
type Editing = typeof Editing.Type

export const WorkDetailMessage = UiSchema.TaggedEnum({
  LoadedWork: { title: Schema.String },
  RequestedEdit: { editing: Editing },
  PickedMenu: { value: Schema.String },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryWork = refetch('technical/RetryWork', TechnicalWork)
const edit = (editing: Editing) => WorkDetailMessage.RequestedEdit({ editing })
const menuEditing = (value: string): Editing => {
  if (value === 'note') return { _tag: 'Note' }
  if (value === 'cancel') return { _tag: 'Action', action: 'cancel' }
  return { _tag: 'Edit' }
}

export const WorkDetailNoDeps = Html.component({
  name: 'TechnicalWork',
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({ editing: Schema.NullOr(Editing), success: Schema.String }),
  message: WorkDetailMessage,
  queries: {
    work: {
      query: TechnicalWork,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: work => WorkDetailMessage.LoadedWork({ title: work.title }),
        })
      },
    },
  },
}).make({
  init: () => ({ editing: null, success: '' }),
  update: {
    LoadedWork: ($, { title }) => $.run(setCrumb(title)),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '' }),
    PickedMenu: ($, { value }) => $.evolve({ editing: menuEditing(value), success: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetry: $ => $.run(RetryWork.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const retry = WorkDetailMessage.RequestedRetry()
    const { today } = h.props
    return AsyncResult.match(h.queries.work, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.work), retry }),
      onSuccess: ({ value: work }) => {
        const closed = work.status === 'done' || work.status === 'cancelled'
        const editing = model.editing
        const onEmit = {
          Closed: () => WorkDetailMessage.ClosedEditor(),
          Saved: ({ message }: { readonly message: string }) => WorkDetailMessage.SavedEditor({ message }),
        }
        return Page(h, {
          title: work.title,
          description: work.locations.map(location => location.label).join(' · '),
          actions: [
            closed ? ActionButton(h, { label: 'Rouvrir', onPress: edit({ _tag: 'Action', action: 'reopen' }) }) : null,
            !closed && work.status !== 'in_progress'
              ? ActionButton(h, { label: 'Démarrer', onPress: edit({ _tag: 'Action', action: 'start' }) })
              : null,
            closed
              ? null
              : ActionButton(h, {
                  label: 'Terminer',
                  variant: 'primary',
                  onPress: edit({ _tag: 'Action', action: 'finish' }),
                }),
            ActionMenu(h, {
              key: 'work-menu',
              props: {
                label: 'Gérer le chantier',
                actions: [
                  { value: 'edit', label: 'Modifier le chantier' },
                  { value: 'note', label: 'Ajouter au journal' },
                  ...(closed ? [] : [{ value: 'cancel', label: 'Annuler le chantier', danger: true, group: 'Fin' }]),
                ],
              },
              onEmit: { Picked: ({ value }) => WorkDetailMessage.PickedMenu({ value }) },
            }),
          ],
          children: [
            h.div
              .class(hstack({ gap: '2', flexWrap: 'wrap' }))
              .children(WorkToken(h, work.status), PriorityToken(h, work.priority)),
            Feedback(h, { success: model.success }),
            h.section.class(stack({ gap: '2' })).children(
              Heading(h, 2).children('Informations'),
              List(h, {
                label: 'Informations',
                dividers: true,
                children: [
                  ListItem(h, {
                    key: 'planned',
                    label: 'Dates prévues',
                    description: periodLabel(work.planned_start, work.planned_end),
                  }),
                  ListItem(h, {
                    key: 'actual',
                    label: 'Dates réelles',
                    description: work.actual_start
                      ? periodLabel(work.actual_start, work.actual_end)
                      : 'Pas encore démarré',
                  }),
                  work.description
                    ? ListItem(h, { key: 'description', label: 'Description', description: work.description })
                    : null,
                  ListItem(h, {
                    key: 'locations',
                    label: 'Lieux',
                    description: work.locations
                      .map(location => location.label + (location.archived ? ' (archivé)' : ''))
                      .join(', '),
                  }),
                  ...work.issues.map(issue => {
                    return ListItem(h, {
                      key: 'issue:' + issue.id,
                      label: 'Signalement · ' + issue.title,
                      href: '#technical/signalements?statut=all&q=' + encodeURIComponent(issue.title),
                      end: [IssueToken(h, issue.status)],
                    })
                  }),
                ],
              }),
            ),
            h.section.class(stack({ gap: '2' })).children(
              Heading(h, 2).children('Fournisseurs'),
              List(h, {
                label: 'Fournisseurs',
                dividers: true,
                children: work.suppliers.length
                  ? work.suppliers.map(supplier => {
                      return ListItem(h, {
                        key: supplier.id,
                        label: supplier.name,
                        href: '#technical/fournisseurs/' + supplier.id,
                        description: [supplier.trades, supplier.phone, supplier.email].filter(Boolean).join(' · '),
                        end: supplier.archived ? [Token(h, 'Archivé')] : [],
                      })
                    })
                  : [ListItem(h, { key: 'none', label: 'Aucun fournisseur rattaché.' })],
              }),
            ),
            h.section.class(stack({ gap: '2' })).children(
              h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
                Heading(h, 2).children('Interventions'),
                closed
                  ? Span(h, { tone: 'muted', size: 'sm' }).children(
                      'Rouvrez le chantier pour planifier une intervention.',
                    )
                  : ActionButton(h, {
                      label: 'Planifier une intervention',
                      onPress: edit({ _tag: 'Intervention', intervention: null }),
                    }),
              ),
              work.interventions.length
                ? DataTable(h, {
                    label: 'Interventions',
                    rows: work.interventions,
                    rowKey: row => row.id,
                    columns: [
                      {
                        key: 'start',
                        header: 'Rendez-vous',
                        cell: row => {
                          return h.div
                            .class(stack({ gap: '0.5' }))
                            .children(
                              Span(h).children(instantLabel(row.starts_at)),
                              Span(h, { tone: 'muted', size: 'xs' }).children(row.duration + ' min'),
                            )
                        },
                      },
                      { key: 'supplier', header: 'Fournisseur', cell: row => row.supplier ?? '—' },
                      { key: 'status', header: 'État', cell: row => StateToken(h, row.status) },
                      { key: 'report', header: 'Compte rendu', cell: row => row.report || '—' },
                      {
                        key: 'actions',
                        header: 'Actions',
                        cell: row => {
                          return ActionButton(h, {
                            label: 'Modifier',
                            size: 'sm',
                            onPress: edit({ _tag: 'Intervention', intervention: row }),
                          }).attr('aria-label', 'Modifier l’intervention du ' + instantLabel(row.starts_at))
                        },
                      },
                    ],
                  })
                : Text(h).children(
                    'Aucune intervention. Planifiez un rendez-vous technique pour qu’il apparaisse au calendrier.',
                  ),
            ),
            Journal(h, {
              entries: work.notes.map(note => {
                return { ...note, tag: { label: noteLabels[note.kind], tone: noteTones[note.kind] } }
              }),
              action: ActionButton(h, { label: 'Ajouter au journal', onPress: edit({ _tag: 'Note' }) }),
            }),
            editing?._tag === 'Edit' ? WorkEditor(h, { key: 'edit', props: { work, issue: null }, onEmit }) : null,
            editing?._tag === 'Action'
              ? WorkActionEditor(h, {
                  key: 'action:' + editing.action,
                  props: {
                    workId: work.id,
                    title: work.title,
                    openIssues: work.issues.some(issue => issue.status === 'open'),
                    action: editing.action,
                    today,
                  },
                  onEmit,
                })
              : null,
            editing?._tag === 'Note' ? NoteEditor(h, { key: 'note', props: { workId: work.id }, onEmit }) : null,
            editing?._tag === 'Intervention'
              ? InterventionEditor(h, {
                  key: 'intervention:' + (editing.intervention?.id ?? 'new'),
                  props: { work, intervention: editing.intervention, today },
                  onEmit,
                })
              : null,
          ],
        })
      },
    })
  },
})

export const WorkDetail = WorkDetailNoDeps.pipe(Component.provide(TechnicalWork.layer))
