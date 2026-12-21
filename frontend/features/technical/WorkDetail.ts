import { Html } from 'effect/ui/html'
import { Layer, Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { savedOr } from '../../effect/editor.ts'
import { StateToken } from '../agenda/events.ts'
import { refetch } from '../../effect/queries.ts'
import { Token } from '../../components/Token.ts'
import { setCrumb } from '../../effect/browser.ts'
import { PriorityToken } from '../cleaning/status.ts'
import { DataTable } from '../../components/Table.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionMenu } from '../../components/ActionMenu.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { ProposalDecision } from '../../../src/domain/shared.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { resultError, errorMessage } from '../../effect/errors.ts'
import { instantLabel, Journal } from '../../components/Journal.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { IssueToken, noteLabels, noteTones, periodLabel, WorkToken } from './shared.ts'
import { InterventionEditor, NoteEditor, WorkActionEditor, WorkEditor } from './editors.ts'
import { Intervention, WorkActionKind, InterventionResult } from '../../../src/domain/technical.ts'
import { TechnicalWork, TechnicalDecideIntervention, TechnicalForgetInterventionDefaults } from '../../api/technical.ts'

const Editing = Schema.Union([
  Schema.TaggedStruct('Edit', {}),
  Schema.TaggedStruct('Action', { action: WorkActionKind }),
  Schema.TaggedStruct('Note', {}),
  Schema.TaggedStruct('Intervention', { intervention: Schema.NullOr(Intervention) }),
])
type Editing = typeof Editing.Type

export const WorkDetailMessage = UiSchema.TaggedEnum({
  RequestedDecision: { id: Schema.String, ...ProposalDecision.fields },
  Decided: InterventionResult.fields,
  Failed: { error: Schema.String },
  RequestedForget: {},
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
  model: Schema.Struct({
    editing: Schema.NullOr(Editing),
    success: Schema.String,
    error: Schema.String,
    deciding: Schema.Boolean,
  }),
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
  init: () => ({ editing: null, success: '', error: '', deciding: false }),
  update: {
    RequestedDecision: ($, { id, decision }) => {
      if ($.model.deciding) return $
      return $.evolve({ deciding: true, error: '', success: '' }).run(
        TechnicalDecideIntervention.make({ params: { id }, payload: { decision } }).pipe(
          Command.match({
            onSuccess: result => WorkDetailMessage.Decided(result),
            onFailure: error => WorkDetailMessage.Failed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Decided: ($, { intervention_id }) => {
      return $.evolve({
        deciding: false,
        success: intervention_id
          ? 'Intervention planifiée · Référence ' + intervention_id
          : 'Proposition refusée. Aucune intervention créée.',
      })
    },
    Failed: ($, { error }) => $.evolve({ deciding: false, error }).run(RetryWork.make().pipe(Command.asNoop)),
    RequestedForget: $ => {
      return $.evolve({ error: '', success: '' }).run(
        TechnicalForgetInterventionDefaults.make({}).pipe(
          savedOr(
            () => {
              return WorkDetailMessage.SavedEditor({
                message: 'Habitudes oubliées. Seules vos prochaines interventions seront prises en compte.',
              })
            },
            error => WorkDetailMessage.Failed({ error }),
          ),
        ),
      )
    },
    LoadedWork: ($, { title }) => $.run(setCrumb(title)),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '', error: '' }),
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
        const draft = work.proposal
        const usualSupplier = work.suppliers.find(item => item.id === work.usual_supplier_id)
        const habits = [work.usual_duration && work.usual_duration + ' min', usualSupplier?.name]
          .filter(Boolean)
          .join(' · ')
        const prepare = edit({ _tag: 'Intervention', intervention: null })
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
            Feedback(h, { success: model.success, error: model.error }),
            draft
              ? Card(h, {
                  title: 'Intervention à confirmer',
                  description: draft.work_title,
                  children: [
                    Text(h, { bold: true }).children(
                      instantLabel(draft.starts_at) + ' (Paris) · ' + draft.duration + ' min',
                    ),
                    Text(h).children(draft.supplier ?? 'Sans fournisseur'),
                    draft.report ? Text(h).children('Compte rendu · ' + draft.report) : null,
                    draft.stale || closed
                      ? Text(h, { tone: 'warning' }).children(
                          'Proposition expirée ou dossier modifié. Vérifiez les données avant de préparer une nouvelle proposition.',
                        )
                      : Text(h, { tone: 'muted' }).children(
                          'À confirmer avant le ' +
                            instantLabel(draft.expires_at) +
                            ' (Paris). Le rendez-vous sera ajouté au calendrier interne. Aucun message ne sera envoyé.',
                        ),
                    h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                      !draft.stale && !closed
                        ? ActionButton(h, {
                            label: 'Confirmer l’intervention',
                            variant: 'primary',
                            disabled: model.deciding,
                            onPress: WorkDetailMessage.RequestedDecision({ id: draft.id, decision: 'approve' }),
                          })
                        : null,
                      !closed
                        ? ActionButton(h, {
                            label: 'Modifier la proposition',
                            disabled: model.deciding,
                            onPress: prepare,
                          })
                        : null,
                      ActionButton(h, {
                        label: 'Refuser',
                        variant: 'ghost',
                        disabled: model.deciding,
                        onPress: WorkDetailMessage.RequestedDecision({ id: draft.id, decision: 'reject' }),
                      }),
                    ),
                  ],
                })
              : null,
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
              h.div
                .class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' }))
                .children(
                  Heading(h, 2).children('Interventions'),
                  closed
                    ? Span(h, { tone: 'muted', size: 'sm' }).children(
                        'Rouvrez le chantier pour planifier une intervention.',
                      )
                    : null,
                  !closed && draft ? Token(h, 'Proposition en attente') : null,
                  !closed && !draft ? ActionButton(h, { label: 'Planifier une intervention', onPress: prepare }) : null,
                ),
              habits
                ? h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                    Span(h, { tone: 'muted' }).children('Vos trois dernières interventions · ' + habits),
                    ActionButton(h, {
                      label: 'Oublier ces habitudes',
                      variant: 'ghost',
                      size: 'sm',
                      busy: h.isRunning(TechnicalForgetInterventionDefaults),
                      onPress: WorkDetailMessage.RequestedForget(),
                    }),
                  )
                : null,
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
                : null,
              !draft && !work.interventions.length && !closed
                ? Text(h).children(
                    'Aucune intervention. Planifiez un rendez-vous technique pour qu’il apparaisse au calendrier.',
                  )
                : null,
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

export const WorkDetail = WorkDetailNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(TechnicalWork.layer, TechnicalDecideIntervention.layer, TechnicalForgetInterventionDefaults.layer),
  ),
)
