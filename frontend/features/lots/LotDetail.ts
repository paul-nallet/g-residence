import { Html } from 'effect/ui/html'
import { Option, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { LotsDetail } from '../../api/lots.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { dateLabel } from '../../lib/format.ts'
import { savedOr } from '../../effect/editor.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { resultError } from '../../effect/errors.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { Journal } from '../../components/Journal.ts'
import { DataTable } from '../../components/Table.ts'
import { TechnicalIssues } from '../../api/technical.ts'
import { SelectField } from '../../components/Fields.ts'
import { LotCleaning } from '../cleaning/LotCleaning.ts'
import { LotIssuesCard } from '../technical/LotIssues.ts'
import { List, ListItem } from '../../components/List.ts'
import { ActionButton } from '../../components/Button.ts'
import { CleaningCleanliness } from '../../api/cleaning.ts'
import { EventList, StateToken } from '../agenda/events.ts'
import { Heading, Span, Text } from '../../components/Text.ts'
import { Cleanliness, Lot } from '../../../src/domain/lots.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { setCrumb, setHashParams } from '../../effect/browser.ts'
import { parisDate, parisTime } from '../../../src/domain/rules.ts'
import { summarizeLotIssues } from '../../../src/domain/technical.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { cleanlinessLabels, CleanlinessToken, hasCleanliness, stayState } from './status.ts'
import {
  type Inspection,
  Notice,
  type Stay,
  Stay as StaySchema,
  Inspection as InspectionSchema,
} from '../../../src/domain/stays.ts'
import {
  ArchiveEditor,
  InspectionEditor,
  LotEditor,
  NoticeEditor,
  StayActionEditor,
  StayEditor,
  WithdrawEditor,
} from './editors.ts'

const Tab = Schema.Literals(['overview', 'stays', 'cleaning', 'history'])
type Tab = typeof Tab.Type

const Editing = Schema.Union([
  Schema.TaggedStruct('Lot', {}),
  Schema.TaggedStruct('Stay', { stay: Schema.NullOr(StaySchema) }),
  Schema.TaggedStruct('Action', { stay: StaySchema, action: Schema.Literals(['entry', 'exit', 'cancel']) }),
  Schema.TaggedStruct('Notice', { stayId: Schema.String, notice: Schema.NullOr(Notice) }),
  Schema.TaggedStruct('Inspection', { stayId: Schema.String, inspection: Schema.NullOr(InspectionSchema) }),
  Schema.TaggedStruct('Archive', {}),
  Schema.TaggedStruct('Withdraw', { notice: Notice }),
])
type Editing = typeof Editing.Type

export const LotDetailMessage = UiSchema.TaggedEnum({
  LoadedLot: { number: Schema.String },
  ChangedTab: { tab: Tab },
  ToggledStay: { id: Schema.String },
  RequestedEdit: { editing: Editing },
  ChangedCleanliness: { lot: Lot, value: Schema.String },
  SavedCleanliness: {},
  FailedCleanliness: { error: Schema.String },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
  RequestedRetryIssues: {},
})

const edit = (editing: Editing) => LotDetailMessage.RequestedEdit({ editing })

const RetryIssues = refetch('lots/RetryIssues', TechnicalIssues)
const RetryLot = refetch('lots/RetryDetail', LotsDetail)

const tabOf = (value: string | null): Tab => Tab.literals.find(tab => tab === value) ?? 'overview'

const inspectionStatus = (inspection: Inspection) => {
  if (inspection.status === 'done') return 'Réalisé le ' + dateLabel(inspection.completed_on ?? '')
  return inspection.status === 'cancelled' ? 'Annulé' : 'Prévu'
}

const nextStay = (stays: ReadonlyArray<Stay>) => {
  return (
    stays.find(stay => !stay.cancelled && stay.actual_start && !stay.actual_end) ??
    stays
      .filter(stay => !stay.cancelled && !stay.actual_start)
      .toSorted((a, b) => a.planned_start.localeCompare(b.planned_start))[0]
  )
}

export const LotDetailNoDeps = Html.component({
  name: 'LotDetail',
  props: Schema.Struct({ id: Schema.String, me: Me, query: Schema.String, today: Schema.String }),
  model: Schema.Struct({
    tab: Tab,
    expanded: Schema.Array(Schema.String),
    editing: Schema.NullOr(Editing),
    success: Schema.String,
    error: Schema.String,
  }),
  message: LotDetailMessage,
  queries: {
    issues: {
      query: TechnicalIssues,
      args: ({ props, model }) => {
        if (props.me.role === 'cleaner' || model.tab !== 'overview') return undefined
        return { query: { lotId: props.id, status: 'open' as const } }
      },
    },
    detail: {
      query: LotsDetail,
      args: ({ props }) => ({ params: { id: props.id } }),
      onChange: result => {
        return Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: detail => LotDetailMessage.LoadedLot({ number: detail.lot.number }),
        })
      },
    },
  },
}).make({
  init: ({ props }) => {
    return {
      tab: tabOf(paramsOf(props.query).get('onglet')),
      expanded: [],
      editing: null,
      success: '',
      error: '',
    }
  },
  update: {
    LoadedLot: ($, { number }) => $.run(setCrumb('Lot ' + number)),
    ChangedTab: ($, { tab }) => $.evolve({ tab }).run(setHashParams({ onglet: tab === 'overview' ? '' : tab })),
    ToggledStay: ($, { id }) => {
      const expanded = $.model.expanded.includes(id)
        ? $.model.expanded.filter(item => item !== id)
        : [...$.model.expanded, id]
      return $.evolve({ expanded })
    },
    RequestedEdit: ($, { editing }) => $.evolve({ editing, success: '', error: '' }),
    ChangedCleanliness: ($, { lot, value }) => {
      const cleanliness = Cleanliness.literals.find(item => item === value)
      if (!cleanliness || cleanliness === lot.cleanliness) return $
      return $.evolve({ error: '', success: '' }).run(
        CleaningCleanliness.make({ params: { id: lot.id }, payload: { cleanliness } }).pipe(
          savedOr(
            () => LotDetailMessage.SavedCleanliness(),
            error => LotDetailMessage.FailedCleanliness({ error }),
          ),
        ),
      )
    },
    SavedCleanliness: $ => $.evolve({ success: 'Propreté mise à jour.' }),
    FailedCleanliness: ($, { error }) => $.evolve({ error }),
    ClosedEditor: $ => $.evolve({ editing: null }),
    SavedEditor: ($, { message }) => $.evolve({ editing: null, success: message }),
    RequestedRetryIssues: $ => $.run(RetryIssues.make().pipe(Command.asNoop)),
    RequestedRetry: $ => $.run(RetryLot.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { id, me, today } = h.props
    const canEdit = me.role !== 'cleaner'
    const tab = canEdit ? model.tab : 'overview'
    const onEmit = {
      Closed: () => LotDetailMessage.ClosedEditor(),
      Saved: ({ message }: { readonly message: string }) => LotDetailMessage.SavedEditor({ message }),
    }
    return AsyncResult.match(h.queries.detail, {
      onInitial: () => {
        return Page(h, {
          title: 'Fiche du lot',
          children: [Loading(h, { error: '', retry: LotDetailMessage.RequestedRetry() })],
        })
      },
      onFailure: () => {
        return Page(h, {
          title: 'Fiche du lot',
          children: [Loading(h, { error: resultError(h.queries.detail), retry: LotDetailMessage.RequestedRetry() })],
        })
      },
      onSuccess: ({ value: { lot, stays, notices, inspections, history, events } }) => {
        const archived = Boolean(lot.archived)
        const stayDetails = (stay: Stay) => {
          const notice = notices.find(item => item.stay_id === stay.id && !item.withdrawn)
          const appointments = inspections.filter(item => item.stay_id === stay.id)
          const closed = Boolean(stay.cancelled) || Boolean(stay.actual_end)
          const open = !stay.cancelled && !archived
          return h.div.class(stack({ gap: '3' })).children(
            h.div
              .class(hstack({ gap: '2', flexWrap: 'wrap' }))
              .children(Heading(h, 3).children(`${stay.first_name} ${stay.last_name}`), StateToken(h, stayState(stay))),
            Text(h).children(`Prévu : ${dateLabel(stay.planned_start)} → ${dateLabel(stay.planned_end ?? '')}`),
            Text(h, { tone: 'muted' }).children(
              `Réel : entrée ${dateLabel(stay.actual_start ?? '')} · sortie ${dateLabel(stay.actual_end ?? '')}`,
            ),
            open
              ? h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                  ActionButton(h, { label: 'Corriger le séjour', onPress: edit({ _tag: 'Stay', stay }) }),
                  ActionButton(h, {
                    label: stay.actual_start ? 'Corriger l’entrée réelle' : 'Confirmer l’entrée réelle',
                    onPress: edit({ _tag: 'Action', stay, action: 'entry' }),
                  }),
                  stay.actual_start
                    ? ActionButton(h, {
                        label: stay.actual_end ? 'Corriger la sortie réelle' : 'Confirmer la sortie réelle',
                        onPress: edit({ _tag: 'Action', stay, action: 'exit' }),
                      })
                    : ActionButton(h, {
                        label: 'Annuler le séjour',
                        variant: 'ghost',
                        onPress: edit({ _tag: 'Action', stay, action: 'cancel' }),
                      }),
                  !closed && !notice
                    ? ActionButton(h, {
                        label: 'Enregistrer un préavis',
                        onPress: edit({ _tag: 'Notice', stayId: stay.id, notice: null }),
                      })
                    : null,
                  ActionButton(h, {
                    label: 'Planifier un état des lieux',
                    onPress: edit({ _tag: 'Inspection', stayId: stay.id, inspection: null }),
                  }),
                )
              : null,
            notice
              ? h.div.class(stack({ gap: '2' })).children(
                  Text(h, { bold: true }).children(
                    `Préavis reçu le ${dateLabel(notice.received_on)} · départ le ${dateLabel(notice.departure_on)}`,
                  ),
                  notice.comment ? Text(h).children(notice.comment) : null,
                  closed
                    ? null
                    : h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                        ActionButton(h, {
                          label: 'Corriger le préavis',
                          onPress: edit({ _tag: 'Notice', stayId: stay.id, notice }),
                        }),
                        ActionButton(h, {
                          label: 'Retirer le préavis',
                          variant: 'ghost',
                          onPress: edit({ _tag: 'Withdraw', notice }),
                        }),
                      ),
                )
              : null,
            notices
              .filter(item => item.stay_id === stay.id && item.withdrawn)
              .map(item => {
                return Span(h, { tone: 'muted', size: 'xs' })
                  .key(item.id)
                  .children(
                    `Préavis retiré · reçu le ${dateLabel(item.received_on)}, départ envisagé le ${dateLabel(item.departure_on)}.`,
                  )
              }),
            appointments.length
              ? h.div.class(stack({ gap: '2' })).children(
                  Heading(h, 3).children('États des lieux'),
                  List(h, {
                    label: 'États des lieux',
                    dividers: true,
                    children: appointments.map(item => {
                      return ListItem(h, {
                        key: item.id,
                        dividers: true,
                        label:
                          (item.kind === 'entry' ? 'Entrée' : 'Sortie') +
                          ' · ' +
                          dateLabel(parisDate(item.starts_at)) +
                          ' à ' +
                          parisTime(item.starts_at),
                        description:
                          `${item.duration} min · ${inspectionStatus(item)}` +
                          (item.comment ? ' · ' + item.comment : ''),
                        end: [
                          StateToken(h, item.status),
                          open
                            ? ActionButton(h, {
                                label: 'Modifier',
                                size: 'sm',
                                onPress: edit({ _tag: 'Inspection', stayId: stay.id, inspection: item }),
                              }).attr('aria-label', 'Modifier le rendez-vous')
                            : null,
                        ],
                      })
                    }),
                  }),
                )
              : null,
          )
        }
        const current = nextStay(stays)
        const overview = h.div.class(stack({ gap: '5' })).children(
          canEdit && current
            ? Card(h, {
                title: current.actual_start ? 'Occupation en cours' : 'Prochaine occupation',
                children: [stayDetails(current)],
              })
            : null,
          canEdit && tab === 'overview'
            ? AsyncResult.match(h.queries.issues, {
                onInitial: () => Text(h, { tone: 'muted' }).children('Lecture des signalements…'),
                onFailure: () => {
                  return Loading(h, {
                    error: resultError(h.queries.issues),
                    retry: LotDetailMessage.RequestedRetryIssues(),
                  })
                },
                onSuccess: ({ value }) => {
                  const summary = summarizeLotIssues(value)
                  return summary ? LotIssuesCard(h, summary) : null
                },
              })
            : null,
          EventList(h, { events, today, title: 'Prochains mouvements et rendez-vous · 30 jours' }),
        )
        const staysPanel = h.div.class(stack({ gap: '4' })).children(
          h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
            Heading(h, 2).children('Occupations'),
            archived
              ? null
              : ActionButton(h, {
                  label: 'Prévoir une occupation',
                  variant: 'primary',
                  onPress: edit({ _tag: 'Stay', stay: null }),
                }),
          ),
          stays.length
            ? DataTable(h, {
                label: 'Occupations du lot',
                rows: stays,
                rowKey: stay => stay.id,
                expanded: stay => (model.expanded.includes(stay.id) ? [stayDetails(stay)] : null),
                columns: [
                  {
                    key: 'toggle',
                    header: 'Détails',
                    cell: stay => {
                      const open = model.expanded.includes(stay.id)
                      return ActionButton(h, {
                        label: open ? 'Masquer' : 'Afficher',
                        variant: 'ghost',
                        size: 'sm',
                        onPress: LotDetailMessage.ToggledStay({ id: stay.id }),
                      }).attrs({
                        'aria-expanded': open ? 'true' : 'false',
                        'aria-label': `Détails du séjour de ${stay.first_name} ${stay.last_name}`,
                      })
                    },
                  },
                  {
                    key: 'resident',
                    header: 'Résident',
                    cell: stay => Span(h, { bold: true }).children(`${stay.first_name} ${stay.last_name}`),
                  },
                  { key: 'status', header: 'Statut', cell: stay => StateToken(h, stayState(stay)) },
                  {
                    key: 'planned',
                    header: 'Dates prévues',
                    cell: stay => {
                      return h.div
                        .class(stack({ gap: '0.5' }))
                        .children(
                          Span(h).children('Entrée : ' + dateLabel(stay.planned_start)),
                          Span(h, { tone: 'muted' }).children('Sortie : ' + dateLabel(stay.planned_end ?? '')),
                        )
                    },
                  },
                  {
                    key: 'start',
                    header: 'Entrée réelle',
                    cell: stay => (stay.actual_start ? dateLabel(stay.actual_start) : 'Non confirmée'),
                  },
                  {
                    key: 'end',
                    header: 'Sortie réelle',
                    cell: stay => (stay.actual_end ? dateLabel(stay.actual_end) : 'Non confirmée'),
                  },
                  {
                    key: 'notice',
                    header: 'Préavis',
                    cell: stay => {
                      const notice = notices.find(item => item.stay_id === stay.id && !item.withdrawn)
                      return notice
                        ? h.div
                            .class(stack({ gap: '0.5' }))
                            .children(
                              Span(h).children('Départ : ' + dateLabel(notice.departure_on)),
                              Span(h, { tone: 'muted' }).children('Reçu le ' + dateLabel(notice.received_on)),
                            )
                        : Span(h, { tone: 'muted' }).children('Aucun préavis actif')
                    },
                  },
                ],
              })
            : Text(h).children('Aucun séjour enregistré pour ce lot.'),
        )
        const editing = model.editing
        return Page(h, {
          title: 'Lot ' + lot.number,
          description: `${lot.building_name} · ${lot.floor ? 'Étage ' + lot.floor + ' · ' : ''}${lot.type || 'Type non précisé'}`,
          actions: [
            StateToken(h, lot.occupancy === 'planned' ? 'Entrée prévue' : lot.occupancy),
            !archived && !canEdit && hasCleanliness(lot) ? CleanlinessToken(h, lot.cleanliness) : null,
            !archived && canEdit && hasCleanliness(lot)
              ? SelectField(h, {
                  key: 'cleanliness',
                  label: 'Propreté',
                  hiddenLabel: true,
                  disabled: h.isRunning(CleaningCleanliness),
                  value: lot.cleanliness,
                  options: Cleanliness.literals.map(value => ({ value, label: cleanlinessLabels[value] })),
                  onUpdate: value => LotDetailMessage.ChangedCleanliness({ lot, value }),
                })
              : null,
            archived ? Token(h, 'Archivé') : null,
            canEdit ? ActionButton(h, { label: 'Modifier le lot', onPress: edit({ _tag: 'Lot' }) }) : null,
            canEdit
              ? ActionButton(h, {
                  label: archived ? 'Restaurer le lot' : 'Archiver le lot',
                  variant: 'ghost',
                  onPress: edit({ _tag: 'Archive' }),
                })
              : null,
          ],
          tabs: canEdit
            ? {
                label: 'Rubriques du lot',
                value: tab,
                items: [
                  { value: 'overview', label: 'Vue d’ensemble' },
                  { value: 'stays', label: 'Occupations' },
                  { value: 'cleaning', label: 'Ménage' },
                  { value: 'history', label: 'Historique' },
                ],
                onSelect: value => {
                  const next = Tab.literals.find(item => item === value)
                  return next ? LotDetailMessage.ChangedTab({ tab: next }) : undefined
                },
              }
            : undefined,
          children: [
            Feedback(h, { error: model.error, success: model.success }),
            tab === 'overview' ? overview : null,
            tab === 'stays' ? staysPanel : null,
            tab === 'cleaning' ? LotCleaning(h, { key: 'cleaning:' + id, props: { lotId: id, archived } }) : null,
            tab === 'history'
              ? Journal(h, {
                  title: 'Historique des modifications',
                  empty: 'Aucune modification enregistrée.',
                  entries: history.map(item => ({ ...item, body: item.action })),
                })
              : null,
            editing?._tag === 'Lot' ? LotEditor(h, { key: 'lot', props: { lot }, onEmit }) : null,
            editing?._tag === 'Stay'
              ? StayEditor(h, {
                  key: 'stay:' + (editing.stay?.id ?? 'new'),
                  props: { lotId: id, stay: editing.stay, today },
                  onEmit,
                })
              : null,
            editing?._tag === 'Action'
              ? StayActionEditor(h, {
                  key: `action:${editing.stay.id}:${editing.action}`,
                  props: { stay: editing.stay, action: editing.action, today },
                  onEmit,
                })
              : null,
            editing?._tag === 'Notice'
              ? NoticeEditor(h, {
                  key: 'notice:' + (editing.notice?.id ?? editing.stayId),
                  props: { stayId: editing.stayId, notice: editing.notice, today },
                  onEmit,
                })
              : null,
            editing?._tag === 'Inspection'
              ? InspectionEditor(h, {
                  key: 'inspection:' + (editing.inspection?.id ?? editing.stayId),
                  props: { stayId: editing.stayId, inspection: editing.inspection, today },
                  onEmit,
                })
              : null,
            editing?._tag === 'Archive' ? ArchiveEditor(h, { key: 'archive', props: { lot }, onEmit }) : null,
            editing?._tag === 'Withdraw'
              ? WithdrawEditor(h, { key: 'withdraw:' + editing.notice.id, props: { notice: editing.notice }, onEmit })
              : null,
          ],
        })
      },
    })
  },
})

export const LotDetail = LotDetailNoDeps.pipe(
  Component.provide(LotsDetail.layer),
  Component.provide(TechnicalIssues.layer),
  Component.provide(CleaningCleanliness.layer),
)
