import { Html } from 'effect/ui/html'
import { Layer, Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { PointStateToken } from './points.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { Card } from '../../components/Card.ts'
import { StateToken } from '../agenda/events.ts'
import { refetch } from '../../effect/queries.ts'
import { toTSV } from '../../../src/domain/rules.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionButton } from '../../components/Button.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { CopyText, setCrumb } from '../../effect/browser.ts'
import { VisitsDetail, VisitsIssue } from '../../api/visits.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { ActEditor, PlanEditor, PointEditor, VisitAct } from './editors.ts'
import { frequencyLabels, pointStateLabels, type VisitDetail as Visit, VisitPoint } from '../../../src/domain/visits.ts'

const Editing = Schema.Union([
  Schema.TaggedStruct('Point', { point: VisitPoint }),
  Schema.TaggedStruct('Plan', {}),
  Schema.TaggedStruct('Act', { action: VisitAct }),
])
type Editing = typeof Editing.Type

export const VisitDetailMessage = UiSchema.TaggedEnum({
  LoadedVisit: { name: Schema.String },
  RequestedEdit: { editing: Editing },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedCopy: { text: Schema.String },
  Copied: { ok: Schema.Boolean },
  RequestedIssue: { pointId: Schema.String },
  IssueCreated: {},
  IssueFailed: { error: Schema.String },
  RequestedRetry: {},
})

const RetryVisit = refetch('visits/RetryDetail', VisitsDetail)
const edit = (editing: Editing) => VisitDetailMessage.RequestedEdit({ editing })

const reportText = (visit: Visit) => {
  const date = visit.completed_on ?? visit.scheduled_on
  return toTSV([
    ['Visite', 'Bâtiment', 'Date', 'Statut', 'Zone', 'Point', 'Constat', 'Observation', 'Auteur', 'Signalement'],
    ...visit.points.map(point => {
      return [
        visit.name,
        visit.building,
        date,
        visit.status === 'done' ? 'Réalisée' : 'Annulée',
        point.zone,
        point.label,
        pointStateLabels[point.state],
        point.note,
        point.actor,
        point.issue_id ? 'Créé' : '',
      ]
    }),
    [visit.name, visit.building, date, 'Compte rendu', '', '', '', visit.report, visit.actor, ''],
  ])
}

export const VisitDetailNoDeps = Html.component({
  name: 'TechnicalVisit',
  props: Schema.Struct({ id: Schema.String, today: Schema.String }),
  model: Schema.Struct({ editing: Schema.NullOr(Editing), success: Schema.String, error: Schema.String }),
  message: VisitDetailMessage,
  queries: {
    visit: {
      query: VisitsDetail,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: visit => VisitDetailMessage.LoadedVisit({ name: visit.name }),
        })
      },
    },
  },
}).make({
  init: () => ({ editing: null, success: '', error: '' }),
  update: {
    LoadedVisit: ($, { name }) => $.run(setCrumb(name)),
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '', error: '' }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedCopy: ($, { text }) => {
      return $.evolve({ success: '', error: '' }).run(
        CopyText.make({ text }).pipe(Command.map(ok => VisitDetailMessage.Copied({ ok }))),
      )
    },
    Copied: ($, { ok }) => {
      return ok
        ? $.evolve({ success: 'Compte rendu copié pour Excel.' })
        : $.evolve({ error: 'Copie impossible : autorisez le presse-papiers puis réessayez.' })
    },
    RequestedIssue: ($, { pointId }) => {
      return $.evolve({ success: '', error: '' }).run(
        VisitsIssue.make({ params: { id: $.props.id, pointId } }).pipe(
          Command.match({
            onSuccess: () => VisitDetailMessage.IssueCreated(),
            onFailure: error => VisitDetailMessage.IssueFailed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    IssueCreated: $ => $.evolve({ success: 'Signalement créé.' }),
    IssueFailed: ($, { error }) => $.evolve({ error }),
    RequestedRetry: $ => $.run(RetryVisit.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today, id } = h.props
    const onEmit = {
      Closed: () => VisitDetailMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => VisitDetailMessage.SavedEditor({ message }),
    }
    const retry = VisitDetailMessage.RequestedRetry()
    return AsyncResult.match(h.queries.visit, {
      onInitial: () => Loading(h, { error: '', retry }),
      onFailure: () => Loading(h, { error: resultError(h.queries.visit), retry }),
      onSuccess: ({ value: visit }) => {
        const editable = visit.status === 'planned'
        const ready = visit.points.every(point => point.state !== 'pending')
        const zones = [...new Set(visit.points.map(point => point.zone))]
        const editing = model.editing
        const pointAction = (point: VisitPoint) => {
          if (editable) {
            return ActionButton(h, {
              label: point.state === 'pending' ? 'Saisir le constat' : 'Modifier',
              size: 'sm',
              onPress: edit({ _tag: 'Point', point }),
            }).attr('aria-label', 'Constat : ' + point.label)
          }
          if (point.issue_id) {
            return Link(h, '#technical/signalements?statut=all&q=' + encodeURIComponent(point.label), [
              'Voir le signalement',
            ])
          }
          if (point.state !== 'issue' || visit.status !== 'done') return null
          return ActionButton(h, {
            label: 'Créer un signalement',
            size: 'sm',
            busy: h.isRunning(VisitsIssue),
            onPress: VisitDetailMessage.RequestedIssue({ pointId: point.id }),
          }).attr('aria-label', 'Créer un signalement : ' + point.label)
        }
        return Page(h, {
          title: visit.name,
          description: [
            visit.building,
            dateLabel(visit.completed_on ?? visit.scheduled_on),
            frequencyLabels[visit.frequency],
          ].join(' · '),
          actions: editable
            ? [
                ActionButton(h, { label: 'Reporter', onPress: edit({ _tag: 'Plan' }) }),
                ActionButton(h, { label: 'Annuler la visite', onPress: edit({ _tag: 'Act', action: 'cancel' }) }),
                ActionButton(h, {
                  label: 'Terminer la visite',
                  variant: 'primary',
                  disabled: !ready,
                  onPress: edit({ _tag: 'Act', action: 'finish' }),
                }),
              ]
            : [
                ActionButton(h, {
                  label: 'Copier le compte rendu',
                  onPress: VisitDetailMessage.RequestedCopy({ text: reportText(visit) }),
                }),
              ],
          children: [
            h.div
              .class(hstack({ gap: '2', flexWrap: 'wrap' }))
              .children(
                StateToken(h, visit.status),
                Span(h, { tone: 'muted' }).children(
                  `${visit.handled}/${visit.total} points traités · ${visit.anomalies} anomalie${visit.anomalies > 1 ? 's' : ''}`,
                ),
              ),
            Feedback(h, { error: model.error, success: model.success }),
            editable && !ready
              ? Span(h, { tone: 'muted', size: 'sm' }).children(
                  'Traitez chaque point avant de terminer. « Non vérifié » exige une explication.',
                )
              : null,
            editable
              ? null
              : Text(h).children(
                  (visit.actor ? 'Réalisée par ' + visit.actor + '. ' : '') +
                    (visit.report || 'Aucun commentaire général.'),
                ),
            h.div.class(stack({ gap: '4' })).children(
              zones.map(zone => {
                return h.div.key(zone).children(
                  Card(h, {
                    title: zone,
                    children: [
                      List(h, {
                        label: zone,
                        dividers: true,
                        children: visit.points
                          .filter(point => point.zone === zone)
                          .map(point => {
                            return ListItem(h, {
                              key: point.id,
                              label: point.label,
                              description: [point.note, point.actor && 'Constat par ' + point.actor]
                                .filter(Boolean)
                                .join(' · '),
                              end: [
                                h.span
                                  .class(hstack({ gap: '2', flexWrap: 'wrap', justify: 'flex-end' }))
                                  .children(PointStateToken(h, point.state), pointAction(point)),
                              ],
                            })
                          }),
                      }),
                    ],
                  }),
                )
              }),
            ),
            editing?._tag === 'Point'
              ? PointEditor(h, {
                  key: 'point:' + editing.point.id,
                  props: { visitId: id, point: editing.point },
                  onEmit,
                })
              : null,
            editing?._tag === 'Plan'
              ? PlanEditor(h, {
                  key: 'plan',
                  props: {
                    template: null,
                    visit: { id, name: visit.name, building: visit.building, scheduled_on: visit.scheduled_on },
                    today,
                  },
                  onEmit,
                })
              : null,
            editing?._tag === 'Act'
              ? ActEditor(h, {
                  key: 'act:' + editing.action,
                  props: { visitId: id, action: editing.action, today },
                  onEmit,
                })
              : null,
          ],
        })
      },
    })
  },
})

export const TechnicalVisit = VisitDetailNoDeps.pipe(
  Component.provide(Layer.mergeAll(VisitsDetail.layer, VisitsIssue.layer)),
)
