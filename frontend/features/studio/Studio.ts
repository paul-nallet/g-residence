import { Form } from 'effect/ui/kit'
import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { RotateCcw, Sparkles, X } from 'lucide'
import { Command, Component, UiSchema } from 'effect/ui'

import { StockMove } from '../../api/stock.ts'
import { Icon } from '../../components/Icon.ts'
import { Card } from '../../components/Card.ts'
import { Token } from '../../components/Token.ts'
import { MetersRecord } from '../../api/meters.ts'
import { errorMessage } from '../../effect/errors.ts'
import { Banner } from '../../components/Feedback.ts'
import { Span, Text } from '../../components/Text.ts'
import { CleaningStatus } from '../../api/cleaning.ts'
import { Markdown } from '../../components/Markdown.ts'
import { ActionButton } from '../../components/Button.ts'
import { TextAreaField } from '../../components/Fields.ts'
import { StudioAsk, StudioStatus } from '../../api/studio.ts'
import { chat } from '../../../styled-system/recipes/index.js'
import { CloseStudio, CurrentRoute } from '../../effect/browser.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { StudioProposal, StudioStep, StudioStatus as StudioStatusValue } from '../../../src/domain/studio.ts'

const Entry = Schema.Union([
  Schema.TaggedStruct('User', { content: Schema.String }),
  Schema.TaggedStruct('Assistant', {
    content: Schema.String,
    steps: Schema.Array(StudioStep),
    proposals: Schema.Array(StudioProposal),
  }),
  Schema.TaggedStruct('Notice', { content: Schema.String }),
])
type Entry = typeof Entry.Type
const ProposalState = Schema.Literals(['applied', 'dismissed'])

export const StudioMessage = UiSchema.TaggedEnum({
  ChangedDraft: { draft: Schema.String },
  Submitted: {},
  ReadRoute: { route: Schema.String },
  Answered: { content: Schema.String, steps: Schema.Array(StudioStep), proposals: Schema.Array(StudioProposal) },
  Failed: { error: Schema.String },
  RequestedApply: { key: Schema.String, proposal: StudioProposal },
  Applied: { key: Schema.String, summary: Schema.String },
  ApplyFailed: { error: Schema.String },
  Dismissed: { key: Schema.String },
  RequestedReset: {},
  RequestedClose: {},
})

const applyProposal = (key: string, proposal: StudioProposal) => {
  const outcome = Command.match({
    onSuccess: () => StudioMessage.Applied({ key, summary: proposal.summary }),
    onFailure: (error: unknown) => StudioMessage.ApplyFailed({ error: errorMessage(error) }),
  })
  if (proposal.kind === 'stock_movement') {
    return StockMove.make({ params: { id: proposal.itemId }, payload: proposal.movement }).pipe(outcome)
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

const emptyState = <M>(h: Html.H<M>, available: boolean) => {
  return h.div
    .class(stack({ gap: '1' }))
    .children(
      Text(h, { bold: true }).children(available ? 'Questionnez la résidence' : 'Aucun fournisseur IA'),
      Span(h, { tone: 'muted', size: 'sm' }).children(
        available
          ? 'Ex. « Quels articles sont sous le seuil ? », « Qui entre cette semaine ? ». Les actions proposées attendent votre confirmation.'
          : 'Renseignez AI_PROVIDER et la clé AI_API_KEY dans .dev.vars pour activer le studio.',
      ),
    )
}

const statusToken = <M>(h: Html.H<M>, status: typeof StudioStatusValue.Type | null) => {
  if (!status) return null
  return status.available ? Token(h, status.model, 'blue') : Token(h, 'Non configuré')
}

export const StudioNoDeps = Html.component({
  name: 'Studio',
  props: Schema.Struct({}),
  model: Schema.Struct({
    entries: Schema.Array(Entry),
    draft: Schema.String,
    error: Schema.String,
    states: Schema.Record(Schema.String, ProposalState),
    applying: Schema.NullOr(Schema.String),
  }),
  message: StudioMessage,
  queries: { status: { query: StudioStatus, args: () => ({}) } },
}).make({
  init: () => ({ entries: [], draft: '', error: '', states: {}, applying: null }),
  update: {
    ChangedDraft: ($, { draft }) => $.evolve({ draft }),
    Submitted: $ => {
      const content = $.model.draft.trim()
      if (!content) return $
      return $.evolve({ entries: [...$.model.entries, { _tag: 'User', content }], draft: '', error: '' }).run(
        CurrentRoute.make().pipe(Command.map(route => StudioMessage.ReadRoute({ route }))),
      )
    },
    ReadRoute: ($, { route }) => {
      return $.run(
        StudioAsk.make({ payload: { messages: conversation($.model.entries), route: route.slice(0, 200) } }).pipe(
          Command.match({
            onSuccess: reply => {
              return StudioMessage.Answered({ content: reply.text, steps: reply.steps, proposals: reply.proposals })
            },
            onFailure: error => StudioMessage.Failed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Answered: ($, entry) => $.evolve({ entries: [...$.model.entries, { ...entry, _tag: 'Assistant' }] }),
    Failed: ($, { error }) => $.evolve({ error }),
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
    Dismissed: ($, { key }) => $.evolve({ states: { ...$.model.states, [key]: 'dismissed' } }),
    RequestedReset: $ => $.evolve({ entries: [], error: '', states: {}, applying: null }),
    RequestedClose: $ => $.run(CloseStudio.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const parts = chat()
    const status = AsyncResult.getOrElse(h.queries.status, () => null)
    const available = status?.available ?? false
    const busy = h.isRunning(StudioAsk) || h.isRunning(CurrentRoute)
    const proposal = (entryIndex: number, item: StudioProposal, position: number) => {
      const key = entryIndex + ':' + position
      const state = model.states[key]
      return h.div.key(key).children(
        Card(h, {
          muted: true,
          children: [
            Text(h).children(item.summary),
            state === 'applied' ? Token(h, 'Appliqué', 'green') : null,
            state === 'dismissed' ? Token(h, 'Écarté') : null,
            state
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
                    disabled: model.applying === key,
                    onPress: StudioMessage.Dismissed({ key }),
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
          entry.steps.length
            ? h.div
                .class(parts.steps)
                .attr('aria-label', entry.steps.length + ' consultation(s)')
                .children(
                  entry.steps.map((step, position) => {
                    return h.span.key(String(position)).children(Token(h, step.label, step.ok ? 'neutral' : 'red'))
                  }),
                )
            : null,
          entry.content ? h.div.class(parts.bubble).children(Markdown(h, entry.content)) : null,
          entry.proposals.length
            ? h.div
                .class(stack({ gap: '2', width: '100%' }))
                .children(entry.proposals.map((item, position) => proposal(index, item, position)))
            : null,
        )
    }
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
        h.div
          .class(parts.log)
          .attrs({ 'role': 'log', 'aria-live': 'polite' })
          .children(
            h.div
              .class(parts.messages)
              .children(
                model.entries.length ? model.entries.map(entryView) : [emptyState(h, available)],
                busy ? h.p.class(parts.notice).children('Analyse en cours…') : null,
              ),
          ),
        h.div.class(parts.footer).children(
          Form(h, {
            onEmit: () => StudioMessage.Submitted(),
            view: form => {
              return form.root(h.form.class(parts.composer).attr('novalidate', '')).children(
                TextAreaField(h, {
                  key: 'draft',
                  label: 'Message',
                  hiddenLabel: true,
                  rows: 3,
                  maxLength: 8000,
                  placeholder: 'Posez une question ou décrivez une action…',
                  value: model.draft,
                  disabled: !available || busy,
                  onUpdate: draft => StudioMessage.ChangedDraft({ draft }),
                }),
                model.error ? Banner(h, 'error', model.error) : null,
                h.div.children(
                  ActionButton(h, {
                    label: 'Envoyer',
                    variant: 'primary',
                    type: 'submit',
                    busy,
                    disabled: !available || !model.draft.trim(),
                  }),
                ),
              )
            },
          }),
        ),
      )
  },
})

export const Studio = StudioNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(StudioStatus.layer, StudioAsk.layer, StockMove.layer, MetersRecord.layer, CleaningStatus.layer),
  ),
)
