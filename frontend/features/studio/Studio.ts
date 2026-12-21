import { Form } from 'effect/ui/kit'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide'
import { Command, Component, UiSchema } from 'effect/ui'
import { Cause, Effect, Layer, Option, Schema, Stream } from 'effect'

import { Icon } from '../../components/Icon.ts'
import { Card } from '../../components/Card.ts'
import { LotsProposals } from '../../api/lots.ts'
import { workHref } from '../technical/shared.ts'
import { refetch } from '../../effect/queries.ts'
import { Token } from '../../components/Token.ts'
import { MetersRecord } from '../../api/meters.ts'
import { StudioStatus } from '../../api/studio.ts'
import { Loader } from '../../components/Loader.ts'
import { toJson } from '../../../src/domain/json.ts'
import { errorMessage } from '../../effect/errors.ts'
import { ApiClient } from '../../effect/ApiClient.ts'
import { Banner } from '../../components/Feedback.ts'
import { CleaningStatus } from '../../api/cleaning.ts'
import { Markdown } from '../../components/Markdown.ts'
import { LotIssuesCard } from '../technical/LotIssues.ts'
import { instantLabel } from '../../components/Journal.ts'
import { Link, Span, Text } from '../../components/Text.ts'
import { StockDecide, StockPending } from '../../api/stock.ts'
import { chat } from '../../../styled-system/recipes/index.js'
import { SkillsDecide, SkillsState } from '../../api/skills.ts'
import { DraftUpdate, StockDrafts } from '../stock/StockDrafts.ts'
import { CloseStudio, CurrentRoute } from '../../effect/browser.ts'
import { SelectField, TextAreaField } from '../../components/Fields.ts'
import { ActionButton, ToggleButton } from '../../components/Button.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { StockDistribution, StockTimeline } from '../stock/StockCharts.ts'
import { TechnicalPendingInterventions, TechnicalWork } from '../../api/technical.ts'
import {
  StudioProposal,
  StudioStep,
  StudioStatus as StudioStatusValue,
  StockContext,
  StudioInput,
  stockNavigation,
  StockSource,
} from '../../../src/domain/studio.ts'

const Entry = Schema.Union([
  Schema.TaggedStruct('User', { content: Schema.String }),
  Schema.TaggedStruct('Assistant', {
    content: Schema.String,
    context: Schema.optionalKey(StockContext),
    steps: Schema.Array(StudioStep),
    proposals: Schema.Array(StudioProposal),
  }),
  Schema.TaggedStruct('Notice', { content: Schema.String }),
])
type Entry = typeof Entry.Type
const ProposalState = DraftUpdate.fields.state

const Selection = Schema.Struct({ id: StockSource.fields.id, name: StockSource.fields.name, page: Schema.String })
const StudioActionResult = Schema.Struct({ ok: Schema.Boolean, error: Schema.String, value: Schema.Unknown })
export const StudioMessage = UiSchema.TaggedEnum({
  DraftChanged: DraftUpdate.fields,
  ToggledStocks: {},
  ToggledPending: {},
  SelectedItem: { selection: Schema.NullOr(Selection) },
  ChangedDraft: { draft: Schema.String },
  Submitted: {},
  Suggested: { content: Schema.String },
  ReadRoute: { route: Schema.String },
  Streamed: { text: Schema.String },
  Answered: {
    context: Schema.optionalKey(StockContext),
    content: Schema.String,
    steps: Schema.Array(StudioStep),
    proposals: Schema.Array(StudioProposal),
  },
  Failed: { error: Schema.String },
  RequestedApply: { key: Schema.String, proposal: StudioProposal },
  Applied: { key: Schema.String, summary: Schema.String },
  ApplyFailed: { error: Schema.String },
  Dismissed: { key: Schema.String },
  RequestedReject: { key: Schema.String, id: Schema.String },
  RequestedSkillDecision: { id: Schema.String, decision: Schema.Literals(['approve', 'reject']) },
  SkillDecided: {},
  SkillFailed: { error: Schema.String },
  ToggledData: {},
  ChangedDataAction: { action: Schema.String },
  ChangedDataRequest: { value: Schema.String },
  SubmittedDataAction: {},
  DataActionResult: { result: Schema.String },
  DataActionFailed: { error: Schema.String },
  RequestedReset: {},
  RequestedClose: {},
})

export class StudioAskStream extends Command.Service<StudioAskStream>()('studio/AskStream', {
  args: { payload: StudioInput },
  success: StudioMessage,
  stream: true,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      return ({ payload }) => {
        return Stream.unwrap(
          client.studioEvents.stream({ payload }).pipe(
            Effect.map(events => {
              return events.pipe(
                Stream.map(event => {
                  if (event._tag === 'TextDelta') return StudioMessage.Streamed({ text: event.text })
                  if (event._tag === 'Failed') return StudioMessage.Failed({ error: event.error })
                  return StudioMessage.Answered({
                    ...(event.reply.context ? { context: event.reply.context } : {}),
                    content: event.reply.text,
                    steps: event.reply.steps,
                    proposals: event.reply.proposals,
                  })
                }),
                Stream.catchCause(cause => {
                  return Stream.succeed(StudioMessage.Failed({ error: errorMessage(Cause.squash(cause)) }))
                }),
              )
            }),
            Effect.catch(error => {
              return Effect.succeed(Stream.succeed(StudioMessage.Failed({ error: errorMessage(error) })))
            }),
          ),
        )
      }
    }),
  )
}

export class StudioActionRun extends Command.Service<StudioActionRun>()('studio/ActionRun', {
  args: {
    group: Schema.String,
    endpoint: Schema.String,
    request: Schema.Record(Schema.String, Schema.Unknown),
  },
  success: StudioActionResult,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      return ({ group, endpoint, request }) => {
        const groups = client as unknown as Record<string, unknown>
        const target = groups[group]
        const call =
          target !== null && typeof target === 'object' ? (target as Record<string, unknown>)[endpoint] : undefined
        if (typeof call !== 'function') {
          return Effect.succeed({ ok: false, error: 'Action inconnue.', value: null })
        }
        return Effect.suspend(() => {
          try {
            const effect = (call as (args: unknown) => Effect.Effect<unknown, unknown>).call(target, request)
            return Effect.match(effect, {
              onSuccess: value => ({ ok: true, error: '', value }),
              onFailure: error => ({ ok: false, error: errorMessage(error), value: null }),
            })
          } catch (error) {
            return Effect.succeed({ ok: false, error: errorMessage(error), value: null })
          }
        })
      }
    }),
  )
}

const applyProposal = (key: string, proposal: StudioProposal) => {
  const outcome = Command.match({
    onSuccess: () => StudioMessage.Applied({ key, summary: proposal.summary }),
    onFailure: (error: unknown) => StudioMessage.ApplyFailed({ error: errorMessage(error) }),
  })
  if (proposal.kind === 'stock_movement') {
    return StockDecide.make({ params: { id: proposal.draft.id }, payload: { decision: 'approve' } }).pipe(
      Command.match({
        onSuccess: result => {
          return StudioMessage.Applied({ key, summary: proposal.summary + ' · Référence ' + result.movement_id })
        },
        onFailure: error => StudioMessage.ApplyFailed({ error: errorMessage(error) }),
      }),
    )
  }
  if (proposal.kind === 'action') {
    return StudioActionRun.make({
      group: proposal.group,
      endpoint: proposal.endpoint,
      request: proposal.request,
    }).pipe(
      Command.map(result => {
        if (!result.ok) return StudioMessage.ApplyFailed({ error: result.error })
        return StudioMessage.Applied({ key, summary: proposal.summary })
      }),
    )
  }
  if (proposal.kind === 'meter_reading') {
    return MetersRecord.make({ params: { id: proposal.meterId }, payload: proposal.reading }).pipe(outcome)
  }
  return CleaningStatus.make({ params: { id: proposal.taskId }, payload: proposal.status }).pipe(outcome)
}

const conversation = (entries: ReadonlyArray<Entry>) => {
  return entries.flatMap(entry => {
    if (entry._tag === 'Notice' || !entry.content) return []
    return [{ role: entry._tag === 'User' ? ('user' as const) : ('assistant' as const), content: entry.content }]
  })
}

const notice = (content: string): Entry => ({ _tag: 'Notice', content })

const emptyState = <M>(h: Html.H<M>, available: boolean, canManage: boolean) => {
  const example = canManage
    ? 'Demandez « Prépare le lot 205, bâtiment A » ou, depuis un chantier, « Prépare une intervention demain à 14 h ».'
    : 'Demandez « Quels ménages sont prévus cette semaine ? »'
  return h.div
    .class(stack({ gap: '1' }))
    .children(
      Text(h, { bold: true }).children(available ? 'Questionnez la résidence' : 'Aucun fournisseur IA'),
      Span(h, { tone: 'muted', size: 'sm' }).children(
        available ? example : 'Vous pouvez continuer à travailler directement dans les rubriques de la résidence.',
      ),
      canManage ? Link(h, '#stock', ['Voir les stocks et les mouvements en attente']) : null,
      canManage ? Link(h, '#lots', ['Créer un lot ou reprendre un brouillon']) : null,
      canManage ? Link(h, '#lots', ['Rechercher un lot et vérifier ses signalements']) : null,
    )
}

const statusToken = <M>(h: Html.H<M>, status: typeof StudioStatusValue.Type | null) => {
  if (!status) return null
  return status.available ? Token(h, status.model, 'blue') : Token(h, 'Non configuré')
}

export const RefreshStocks = refetch('studio/RefreshStocks', StockPending)
const RefreshLots = refetch('studio/RefreshLots', LotsProposals)
const RefreshWork = refetch('studio/RefreshWork', TechnicalWork)
const RefreshPending = refetch('studio/RefreshPending', TechnicalPendingInterventions)
export const StudioNoDeps = Html.component({
  name: 'Studio',
  props: Schema.Struct({
    canManage: Schema.Boolean,
    page: Schema.optionalKey(Schema.String),
    label: Schema.optionalKey(Schema.String),
    today: Schema.optionalKey(Schema.String),
  }),
  model: Schema.Struct({
    entries: Schema.Array(Entry),
    focused: Schema.Boolean,
    selection: Schema.NullOr(Selection),
    pendingStocks: Schema.Boolean,
    historyStart: Schema.Number,
    draft: Schema.String,
    error: Schema.String,
    states: Schema.Record(Schema.String, ProposalState),
    applying: Schema.NullOr(Schema.String),
    streaming: Schema.Boolean,
    dataOpen: Schema.Boolean,
    dataAction: Schema.String,
    dataRequest: Schema.String,
    dataResult: Schema.String,
    dataError: Schema.String,
  }),
  message: StudioMessage,
  queries: {
    pending: { query: TechnicalPendingInterventions, args: ({ props }) => (props.canManage ? {} : undefined) },
    status: { query: StudioStatus, args: () => ({}) },
    skill: { query: SkillsState, args: ({ props }) => (props.canManage ? {} : undefined) },
  },
}).make({
  init: () => {
    return {
      focused: false,
      selection: null,
      pendingStocks: false,
      historyStart: 0,
      entries: [],
      draft: '',
      error: '',
      states: {},
      applying: null,
      streaming: false,
      dataOpen: false,
      dataAction: '',
      dataRequest: '{}',
      dataResult: '',
      dataError: '',
    }
  },
  update: {
    DraftChanged: ($, { id, state }) => $.evolve({ states: { ...$.model.states, ['stock:' + id]: state } }),
    ToggledStocks: $ => {
      return $.evolve({
        focused: !$.model.focused,
        selection: null,
        pendingStocks: false,
        historyStart: $.model.entries.length,
      })
    },
    ToggledPending: $ => {
      if ($.model.pendingStocks) return $.evolve({ pendingStocks: false })
      return $.evolve({ pendingStocks: true }).run(RefreshStocks.make().pipe(Command.asNoop))
    },
    SelectedItem: ($, { selection }) => $.evolve({ selection, focused: true, pendingStocks: false }),
    ChangedDraft: ($, { draft }) => $.evolve({ draft }),
    Submitted: $ => {
      const content = $.model.draft.trim()
      if (!content) return $
      return $.evolve({
        entries: [...$.model.entries, { _tag: 'User', content }],
        draft: '',
        error: '',
        pendingStocks: false,
        streaming: false,
      }).run(CurrentRoute.make().pipe(Command.map(route => StudioMessage.ReadRoute({ route }))))
    },
    Suggested: ($, { content: value }) => {
      const content = value.trim()
      if (!content) return $
      return $.evolve({
        entries: [...$.model.entries, { _tag: 'User', content }],
        draft: '',
        error: '',
        pendingStocks: false,
        streaming: false,
      }).run(CurrentRoute.make().pipe(Command.map(route => StudioMessage.ReadRoute({ route }))))
    },
    ReadRoute: ($, { route }) => {
      const page = route.split('?')[0] ?? ''
      const { focused, selection, historyStart, entries } = $.model
      const selected = selection?.page === page ? selection : null
      const stock = selected ? { _tag: 'Item' as const, id: selected.id, flows: false } : stockNavigation(route)
      const messages = conversation(entries.slice(historyStart)).slice(-40)
      const mode = focused ? { skill: 'stocks' as const } : {}
      const context = stock && $.props.canManage ? { stock } : {}
      return $.run(StudioAskStream.make({ payload: { messages, route: page.slice(0, 200), ...mode, ...context } }))
    },
    Streamed: ($, { text }) => {
      const last = $.model.entries.at(-1)
      if ($.model.streaming && last?._tag === 'Assistant') {
        return $.evolve({
          entries: [...$.model.entries.slice(0, -1), { ...last, content: last.content + text }],
        })
      }
      return $.evolve({
        streaming: true,
        entries: [...$.model.entries, { _tag: 'Assistant', content: text, steps: [], proposals: [] }],
      })
    },
    Answered: ($, entry) => {
      const last = $.model.entries.at(-1)
      const answer = { ...entry, _tag: 'Assistant' as const }
      const entries =
        $.model.streaming && last?._tag === 'Assistant'
          ? [...$.model.entries.slice(0, -1), answer]
          : [...$.model.entries, answer]
      const updated = $.evolve({ streaming: false, entries })
      if (entry.proposals.some(proposal => proposal.kind === 'stock_movement'))
        return updated.run(RefreshStocks.make().pipe(Command.asNoop))
      if (entry.steps.some(step => step.lot)) return updated.run(RefreshLots.make().pipe(Command.asNoop))
      return entry.steps.some(step => step.pending)
        ? updated.run(RefreshWork.make().pipe(Command.asNoop)).run(RefreshPending.make().pipe(Command.asNoop))
        : updated
    },
    Failed: ($, { error }) => $.evolve({ streaming: false, error }),
    RequestedApply: ($, { key, proposal }) => {
      return $.evolve({ applying: key }).run(applyProposal(key, proposal))
    },
    Applied: ($, { key, summary }) => {
      return $.evolve({
        applying: null,
        states: { ...$.model.states, [key]: 'applied' },
        entries: [...$.model.entries, notice('Appliqué : ' + summary)],
      })
    },
    ApplyFailed: ($, { error }) => {
      return $.evolve({ applying: null, entries: [...$.model.entries, notice('Échec : ' + error)] })
    },
    RequestedReject: ($, { key, id }) => {
      return $.evolve({ applying: key }).run(
        StockDecide.make({ params: { id }, payload: { decision: 'reject' } }).pipe(
          Command.match({
            onSuccess: () => StudioMessage.Dismissed({ key }),
            onFailure: error => StudioMessage.ApplyFailed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Dismissed: ($, { key }) => $.evolve({ applying: null, states: { ...$.model.states, [key]: 'dismissed' } }),
    RequestedSkillDecision: ($, { id, decision }) => {
      return $.run(
        SkillsDecide.make({ payload: { id, decision } }).pipe(
          Command.match({
            onSuccess: () => StudioMessage.SkillDecided(),
            onFailure: error => StudioMessage.SkillFailed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    SkillDecided: $ => $,
    SkillFailed: ($, { error }) => $.evolve({ entries: [...$.model.entries, notice('Compétence : ' + error)] }),
    ToggledData: $ => $.evolve({ dataOpen: !$.model.dataOpen, dataError: '', dataResult: '' }),
    ChangedDataAction: ($, { action }) => $.evolve({ dataAction: action, dataError: '', dataResult: '' }),
    ChangedDataRequest: ($, { value }) => $.evolve({ dataRequest: value }),
    SubmittedDataAction: $ => {
      const [group, endpoint] = $.model.dataAction.split('/')
      if (!group || !endpoint) return $.evolve({ dataError: 'Choisissez une action.' })
      const parsed = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))(
        $.model.dataRequest.trim() || '{}',
      )
      if (Option.isNone(parsed)) return $.evolve({ dataError: 'Requête JSON invalide.' })
      return $.evolve({ dataError: '', dataResult: '' }).run(
        StudioActionRun.make({ group, endpoint, request: parsed.value }).pipe(
          Command.map(result => {
            if (!result.ok) return StudioMessage.DataActionFailed({ error: result.error })
            const rendered =
              result.value === undefined || result.value === null ? 'Action exécutée.' : toJson(result.value)
            return StudioMessage.DataActionResult({ result: rendered })
          }),
        ),
      )
    },
    DataActionResult: ($, { result }) => $.evolve({ dataResult: result, dataError: '' }),
    DataActionFailed: ($, { error }) => $.evolve({ dataError: error, dataResult: '' }),
    RequestedReset: $ => {
      return $.evolve({
        focused: false,
        selection: null,
        pendingStocks: false,
        historyStart: 0,
        entries: [],
        error: '',
        states: {},
        applying: null,
        streaming: false,
        dataOpen: false,
        dataAction: '',
        dataRequest: '{}',
        dataResult: '',
        dataError: '',
      })
    },
    RequestedClose: $ => $.run(CloseStudio.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const parts = chat()
    const pending = AsyncResult.getOrElse(h.queries.pending, () => [])
    const status = AsyncResult.getOrElse(h.queries.status, () => null)
    const skill = AsyncResult.getOrElse(h.queries.skill, () => null)
    const available = status?.available ?? false
    const actions = status?.actions ?? []
    const selectedAction = actions.find(action => action.group + '/' + action.endpoint === model.dataAction)
    const busy = h.isRunning(StudioAskStream) || h.isRunning(CurrentRoute) || h.isRunning(StudioActionRun)
    const page = h.props.page ?? ''
    const selected = model.selection?.page === page ? model.selection : null
    const onItem = page.startsWith('stock/')
    const showStocks = h.props.canManage && (model.focused || onItem || page === 'stock')
    const scope = onItem ? 'Fiche article' : 'Liste et filtres actifs'
    const pageLabel = page === 'stock' || onItem ? h.props.label || scope : 'Tous les articles'
    const contextLabel = selected?.name ?? pageLabel
    const shortcut = (label: string, content: string) => {
      return ActionButton(h, {
        label,
        size: 'sm',
        disabled: busy || !!model.draft,
        onPress: StudioMessage.Suggested({ content }),
      })
    }
    const proposal = (entryIndex: number, item: StudioProposal, position: number) => {
      const key = entryIndex + ':' + position
      const reviewing = model.pendingStocks && showStocks && item.kind === 'stock_movement'
      const state =
        item.kind === 'stock_movement'
          ? (model.states['stock:' + item.draft.id] ?? model.states[key])
          : model.states[key]
      return h.div.key(key).children(
        Card(h, {
          muted: true,
          children: [
            Text(h).children(item.summary),
            item.kind === 'action'
              ? h.details.children(
                  h.summary.children('Voir la demande'),
                  h.pre.class(parts.payload).children(toJson(item.request)),
                )
              : null,
            item.kind === 'stock_movement' && item.draft.comment ? Text(h).children(item.draft.comment) : null,
            item.kind === 'stock_movement'
              ? Link(h, '#stock/' + item.draft.item_id, [
                  state ? 'Ouvrir l’article' : 'Revoir sur la fiche · avant le ' + instantLabel(item.draft.expires_at),
                ])
              : null,
            state === 'applied' ? Token(h, 'Appliqué', 'green') : null,
            state === 'replaced' ? Token(h, 'Remplacé') : null,
            state === 'dismissed' ? Token(h, 'Écarté') : null,
            state || reviewing
              ? null
              : h.div.class(hstack({ gap: '2' })).children(
                  ActionButton(h, {
                    label: 'Appliquer',
                    size: 'sm',
                    busy: model.applying === key,
                    disabled: model.applying !== null && model.applying !== key,
                    onPress: StudioMessage.RequestedApply({ key, proposal: item }),
                  }),
                  ActionButton(h, {
                    label: 'Écarter',
                    size: 'sm',
                    variant: 'ghost',
                    disabled: model.applying !== null,
                    onPress:
                      item.kind === 'stock_movement'
                        ? StudioMessage.RequestedReject({ key, id: item.draft.id })
                        : StudioMessage.Dismissed({ key }),
                  }),
                ),
          ],
        }),
      )
    }
    const entryView = (entry: Entry, index: number) => {
      if (entry._tag === 'Notice') return h.p.key(String(index)).class(parts.notice).children(entry.content)
      if (entry._tag === 'User') {
        return h.div
          .key(String(index))
          .class(parts.message)
          .attr('data-role', 'user')
          .children(h.div.class(parts.bubble).children(entry.content))
      }
      return h.div
        .key(String(index))
        .class(parts.message)
        .attr('data-role', 'assistant')
        .children(
          entry.context
            ? Text(h, { tone: 'muted', size: 'xs' }).children(
                [
                  'Stocks · v' + entry.context.version,
                  entry.context.item?.name,
                  entry.context.year,
                  entry.context.viewName,
                  entry.context.categoryName,
                  entry.context.searchActive ? 'Recherche active' : '',
                  instantLabel(entry.context.at),
                ]
                  .filter(Boolean)
                  .join(' · '),
              )
            : null,
          entry.steps.length
            ? h.div
                .class(parts.steps)
                .attr('aria-label', entry.steps.length + ' consultation(s)')
                .children(
                  entry.steps.map((step, position) => {
                    return h.span
                      .key(String(position))
                      .children(Token(h, step.ok ? step.label : step.label + ' · Échec', step.ok ? 'neutral' : 'red'))
                  }),
                )
            : null,
          entry.content ? h.div.class(parts.bubble).children(Markdown(h, entry.content)) : null,
          entry.steps.map((step, position) => {
            if (step.stock) {
              const { levels, q, level, page: resultPage, items, total, at, view, category } = step.stock
              const params = new URLSearchParams({
                q,
                niveau: level,
                page: String(resultPage),
                vue: view,
                categorie: category,
              })
              const href = '#stock?' + params.toString()
              return h.div
                .key('stocks:' + position)
                .class(stack({ gap: '2', width: '100%' }))
                .children(
                  Text(h, { bold: true }).children('Stocks · ' + instantLabel(at)),
                  q ? Text(h).children('Recherche « ' + q + ' »') : null,
                  StockDistribution(h, levels),
                  items.slice(0, 5).map(item => {
                    return h.div.key(item.id).children(
                      Link(h, '#stock/' + item.id, [
                        item.name + ' · ' + item.quantity + ' ' + item.unit + ' · seuil ' + item.threshold,
                      ]),
                      ActionButton(h, {
                        label: 'Choisir',
                        size: 'sm',
                        variant: 'ghost',
                        disabled: busy,
                        onPress: StudioMessage.SelectedItem({ selection: { id: item.id, name: item.name, page } }),
                      }).attr('aria-label', 'Choisir ' + item.name + ' dans le Studio'),
                    )
                  }),
                  Link(h, href, ['Voir les résultats dans Stocks (' + total + ')']),
                )
            }
            if (step.trend) {
              const { item, trend, at, flows } = step.trend
              const href = '#stock/' + item.id + '?annee=' + trend.year + (flows ? '&graphique=mouvements' : '')
              return h.div
                .key('trend:' + position)
                .class(stack({ gap: '2', width: '100%', minWidth: '0' }))
                .children(
                  Link(h, href, [[item.name, trend.year, item.unit].filter(Boolean).join(' · ')]),
                  Text(h, { tone: 'muted' }).children('Consulté le ' + instantLabel(at)),
                  StockTimeline(h, trend, item.threshold, flows),
                )
            }
            if (step.lot)
              return h.div
                .key('lot:' + position)
                .children(
                  Link(h, '#lots?proposition=' + encodeURIComponent(step.lot.id), [
                    'Vérifier le lot ' + step.lot.number + ' · ' + step.lot.building_name,
                  ]),
                )
            if (step.pending)
              return h.div
                .key('proposal:' + position)
                .children(
                  Link(h, workHref(step.pending.work_id), ['Vérifier sur le chantier · ' + step.pending.work_title]),
                )
            return step.issues ? h.div.key('source:' + position).children(LotIssuesCard(h, step.issues)) : null
          }),
          entry.proposals.length
            ? h.div
                .class(stack({ gap: '2', width: '100%' }))
                .children(entry.proposals.map((item, position) => proposal(index, item, position)))
            : null,
        )
    }
    const dataPanel = Card(h, {
      title: 'Données de la résidence',
      description:
        'Appelle directement une action métier existante, avec les contrôles de droits et de validation du serveur.',
      children: [
        SelectField(h, {
          key: 'data-action',
          label: 'Action',
          value: model.dataAction,
          placeholder: 'Choisir une action',
          options: actions.map(action => {
            return {
              value: action.group + '/' + action.endpoint,
              label: action.label + ' · ' + action.method + ' ' + action.path,
              group: action.group,
            }
          }),
          onUpdate: action => StudioMessage.ChangedDataAction({ action }),
        }),
        selectedAction
          ? Text(h, { tone: 'muted', size: 'xs' }).children(
              selectedAction.method +
                ' ' +
                selectedAction.path +
                ' · champs : ' +
                (selectedAction.fields.length ? selectedAction.fields.join(', ') : 'aucun'),
            )
          : null,
        TextAreaField(h, {
          key: 'data-request',
          label: 'Requête JSON',
          description: 'Objet avec les clés params, query ou payload attendues par l’action.',
          rows: 5,
          value: model.dataRequest,
          onUpdate: value => StudioMessage.ChangedDataRequest({ value }),
        }),
        h.div.class(hstack({ gap: '2' })).children(
          ActionButton(h, {
            label: 'Exécuter l’action',
            variant: 'primary',
            busy: h.isRunning(StudioActionRun),
            disabled: !model.dataAction,
            onPress: StudioMessage.SubmittedDataAction(),
          }),
        ),
        model.dataError ? Banner(h, 'error', model.dataError) : null,
        model.dataResult
          ? h.div
              .class(stack({ gap: '1' }))
              .children(
                Text(h, { bold: true }).children('Résultat'),
                h.pre.class(parts.payload).children(model.dataResult),
              )
          : null,
      ],
    })
    return h.section
      .class(parts.root)
      .attr('aria-label', 'AI Studio')
      .children(
        h.div.class(parts.header).children(
          h.h2.class(parts.title).children(Icon(h, Sparkles), 'AI Studio', statusToken(h, status)),
          h.div.class(hstack({ gap: '1' })).children(
            ActionButton(h, {
              label: 'Nouvelle conversation',
              icon: RotateCcw,
              iconOnly: true,
              size: 'sm',
              variant: 'ghost',
              disabled: busy || model.entries.length === 0,
              onPress: StudioMessage.RequestedReset(),
            }),
            ActionButton(h, {
              label: 'Fermer le studio',
              icon: X,
              iconOnly: true,
              size: 'sm',
              variant: 'ghost',
              onPress: StudioMessage.RequestedClose(),
            }),
          ),
        ),
        h.props.canManage
          ? h.div.class(hstack({ gap: '2', flexWrap: 'wrap', paddingX: '3', paddingY: '2' })).children(
              ToggleButton(h, {
                label: 'Stocks',
                pressed: model.focused,
                size: 'sm',
                disabled: busy,
                onToggle: () => StudioMessage.ToggledStocks(),
              }),
              ToggleButton(h, {
                label: 'Données',
                pressed: model.dataOpen,
                size: 'sm',
                disabled: busy,
                onToggle: () => StudioMessage.ToggledData(),
              }),
              showStocks ? Span(h, { size: 'xs', tone: 'muted' }).children(contextLabel) : null,
              selected
                ? ActionButton(h, {
                    label: 'Retirer la sélection',
                    size: 'sm',
                    variant: 'ghost',
                    disabled: busy,
                    onPress: StudioMessage.SelectedItem({ selection: null }),
                  })
                : null,
            )
          : null,
        h.div
          .class(parts.log)
          .attrs({ 'role': 'log', 'aria-live': 'polite' })
          .children(
            model.dataOpen && h.props.canManage
              ? dataPanel
              : h.div.class(parts.messages).children(
                  !showStocks && !model.entries.length && pending.length
                    ? h.div.class(stack({ gap: '2' })).children(
                        Text(h, { bold: true }).children('Interventions à reprendre'),
                        pending.map(item => {
                          return h.div
                            .key(item.id)
                            .children(
                              Link(h, workHref(item.work_id), [item.work_title + ' · ' + instantLabel(item.starts_at)]),
                            )
                        }),
                      )
                    : null,
                  model.entries.length ? model.entries.map(entryView) : null,
                  !model.entries.length && (!showStocks || !available)
                    ? emptyState(h, available, h.props.canManage)
                    : null,
                  showStocks && !busy
                    ? h.div.class(stack({ gap: '2' })).children(
                        !model.entries.length && available
                          ? Text(h).children('Choisissez une demande ou posez votre question.')
                          : null,
                        available && !model.draft
                          ? h.div
                              .class(hstack({ gap: '2', flexWrap: 'wrap' }))
                              .children(
                                onItem || selected
                                  ? shortcut(
                                      'Niveau de stock',
                                      'Montre le graphique du niveau de stock de cet article.',
                                    )
                                  : shortcut('Ruptures', 'Montre les articles en rupture dans cette sélection.'),
                                onItem || selected
                                  ? shortcut('Mouvements', 'Montre les mouvements mensuels de cet article.')
                                  : shortcut(
                                      'À réapprovisionner',
                                      'Quels articles de cette sélection sont à réapprovisionner ?',
                                    ),
                                shortcut(
                                  'Préparer une sortie',
                                  onItem || selected
                                    ? 'Prépare une sortie de cet article.'
                                    : 'Prépare une sortie de stock.',
                                ),
                              )
                          : null,
                        h.props.today
                          ? ToggleButton(h, {
                              size: 'sm',
                              label: 'Mes mouvements à confirmer',
                              pressed: model.pendingStocks,
                              onToggle: () => StudioMessage.ToggledPending(),
                            })
                          : null,
                        model.pendingStocks && h.props.today
                          ? StockDrafts(h, {
                              key: 'pending-stock:' + (selected?.id ?? page),
                              onEmit: { Changed: ({ id, state }) => StudioMessage.DraftChanged({ id, state }) },
                              props: {
                                today: h.props.today,
                                itemId: selected?.id ?? (onItem ? page.slice(6) : ''),
                                showEmpty: true,
                              },
                            })
                          : null,
                        skill
                          ? h.div.class(stack({ gap: '2' })).children(
                              Text(h, { bold: true }).children('Compétence Stocks · v' + skill.version),
                              skill.pending
                                ? Card(h, {
                                    muted: true,
                                    children: [
                                      Text(h, { bold: true }).children(
                                        'Amélioration proposée · v' + skill.pending.version,
                                      ),
                                      Text(h, { tone: 'muted', size: 'sm' }).children(skill.pending.summary),
                                      h.details.children(
                                        h.summary.children('Lire la procédure proposée'),
                                        Markdown(h, skill.pending.content),
                                      ),
                                      h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                                        ActionButton(h, {
                                          label: 'Publier la compétence',
                                          size: 'sm',
                                          variant: 'primary',
                                          disabled: busy,
                                          onPress: StudioMessage.RequestedSkillDecision({
                                            id: skill.pending.id,
                                            decision: 'approve',
                                          }),
                                        }),
                                        ActionButton(h, {
                                          label: 'Refuser l’amélioration',
                                          size: 'sm',
                                          variant: 'ghost',
                                          disabled: busy,
                                          onPress: StudioMessage.RequestedSkillDecision({
                                            id: skill.pending.id,
                                            decision: 'reject',
                                          }),
                                        }),
                                      ),
                                    ],
                                  })
                                : Span(h, { tone: 'muted', size: 'xs' }).children('Aucune amélioration proposée.'),
                            )
                          : null,
                      )
                    : null,
                  busy && !model.streaming ? Loader(h, { key: 'loader', label: 'Analyse en cours…' }) : null,
                ),
          ),
        model.dataOpen
          ? null
          : h.div.class(parts.footer).children(
              Form(h, {
                onEmit: () => StudioMessage.Submitted(),
                view: form => {
                  return form.root(h.form.class(parts.composer).attr('novalidate', '')).children(
                    h.div.class(parts.composerBox).children(
                      TextAreaField(h, {
                        key: 'draft',
                        label: 'Message',
                        hiddenLabel: true,
                        kind: 'composer',
                        rows: 2,
                        maxLength: 8000,
                        placeholder: 'Posez une question ou décrivez une action…',
                        value: model.draft,
                        disabled: !available || busy,
                        onUpdate: draft => StudioMessage.ChangedDraft({ draft }),
                        onKeyDown: event => {
                          if (event.composing || event.shift || event.key !== 'Enter') return undefined
                          return StudioMessage.Submitted()
                        },
                      }),
                      h.div.class(parts.composerActions).children(
                        ActionButton(h, {
                          label: 'Envoyer',
                          icon: ArrowUp,
                          iconOnly: true,
                          variant: 'primary',
                          type: 'submit',
                          busy,
                          disabled: !available || !model.draft.trim(),
                        }),
                      ),
                    ),
                    model.error ? Banner(h, 'error', model.error) : null,
                    available
                      ? h.p
                          .class(parts.composerHint)
                          .children('Entrée pour envoyer · Maj+Entrée pour une nouvelle ligne')
                      : null,
                  )
                },
              }),
            ),
      )
  },
})

export const Studio = StudioNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      TechnicalPendingInterventions.layer,
      StudioStatus.layer,
      StudioAskStream.layer,
      StudioActionRun.layer,
      SkillsState.layer,
      SkillsDecide.layer,
      StockDecide.layer,
      MetersRecord.layer,
      CleaningStatus.layer,
    ),
  ),
)
