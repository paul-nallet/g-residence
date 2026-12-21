import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { LotEditor } from './editors.ts'
import { Card } from '../../components/Card.ts'
import { refetch } from '../../effect/queries.ts'
import { navigate } from '../../effect/browser.ts'
import { Text, Link } from '../../components/Text.ts'
import { Pagination } from '../../components/Table.ts'
import { ActionButton } from '../../components/Button.ts'
import { instantLabel } from '../../components/Journal.ts'
import { LotsDecide, LotsProposals } from '../../api/lots.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { ProposalDecision } from '../../../src/domain/shared.ts'
import { resultError, errorMessage } from '../../effect/errors.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { LotProposal, LotDecisionResult, LOT_PROPOSALS_PAGE_SIZE } from '../../../src/domain/lots.ts'

const DraftMessage = UiSchema.TaggedEnum({
  RequestedDecision: { id: Schema.String, ...ProposalDecision.fields },
  Decided: LotDecisionResult.fields,
  Failed: { error: Schema.String },
  Retried: {},
  Editing: { draft: Schema.NullOr(LotProposal) },
  Saved: { message: Schema.String },
  ChangedPage: { page: Schema.Number },
})
const retry = refetch('lots/RetryDrafts', LotsProposals)
const reasons = {
  expired: 'Délai dépassé. Vérifiez le brouillon et mettez-le à jour pour renouveler la demande.',
  building: 'Le bâtiment a changé. Vérifiez le bâtiment avant de poursuivre.',
  number: 'Ce numéro est déjà utilisé. Vérifiez aussi les lots archivés.',
}

export const LotDraftsNoDeps = Html.component({
  name: 'LotDrafts',
  props: Schema.Struct({ focus: Schema.String }),
  model: Schema.Struct({
    page: Schema.Number,
    editing: Schema.NullOr(LotProposal),
    error: Schema.String,
    success: Schema.String,
    busy: Schema.Boolean,
  }),
  message: DraftMessage,
  queries: {
    drafts: { query: LotsProposals, args: ({ props, model }) => ({ query: { page: model.page, focus: props.focus } }) },
  },
}).make({
  init: () => ({ page: 1, editing: null, error: '', success: '', busy: false }),
  update: {
    RequestedDecision: ($, { id, decision }) => {
      if ($.model.busy) return $
      return $.evolve({ busy: true, success: '', error: '' }).run(
        LotsDecide.make({ params: { id }, payload: { decision } }).pipe(
          Command.match({
            onSuccess: result => DraftMessage.Decided(result),
            onFailure: error => DraftMessage.Failed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Decided: ($, { lot_id }) => {
      return lot_id
        ? $.evolve({ busy: false }).run(navigate('#lots/' + lot_id))
        : $.evolve({ busy: false, page: 1, success: 'Brouillon refusé. Aucun lot créé.' })
    },
    Failed: ($, { error }) => $.evolve({ error, busy: false }).run(retry.make().pipe(Command.asNoop)),
    Retried: $ => $.run(retry.make().pipe(Command.asNoop)),
    ChangedPage: ($, { page }) => $.evolve({ page, success: '', error: '' }),
    Editing: ($, { draft }) => $.evolve({ editing: draft, error: '', success: '' }),
    Saved: ($, { message }) => {
      const updated = $.evolve({ editing: null, page: 1, success: message })
      return $.props.focus ? updated.run(navigate('#lots')) : updated
    },
  },
  view: (h, model) => {
    const focus = h.props.focus
    return h.div.class(stack({ gap: '2' })).children(
      Feedback(h, { success: model.success, error: model.error }),
      AsyncResult.match(h.queries.drafts, {
        onInitial: () => null,
        onFailure: () => Loading(h, { error: resultError(h.queries.drafts), retry: DraftMessage.Retried() }),
        onSuccess: ({ value }) => {
          if (focus && model.page === 1 && !value.items.some(item => item.id === focus) && !model.success)
            return Text(h).children(
              'Ce brouillon n’est plus en attente. ',
              Link(h, '#lots', ['Voir mes brouillons de lots']),
            )
          if (!value.total && model.page === 1) return null
          return Card(h, {
            title: 'Mes brouillons de lots',
            description: 'La confirmation crée un lot libre dans cette résidence, sans occupant.',
            children: [
              ...value.items.map(draft => {
                return h.div
                  .key(draft.id)
                  .class(stack({ gap: '2' }))
                  .children(
                    Text(h, { bold: true }).children('Lot ' + draft.number + ' · ' + draft.building_name),
                    Text(h).children(
                      'Étage ' + (draft.floor || 'non renseigné') + ' · Type ' + (draft.type || 'non renseigné'),
                    ),
                    draft.blocked
                      ? Text(h, { tone: 'warning' }).children(reasons[draft.blocked])
                      : Text(h, { tone: 'muted' }).children(
                          'À confirmer avant le ' + instantLabel(draft.expires_at) + ' (Paris).',
                        ),
                    h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                      draft.blocked
                        ? null
                        : ActionButton(h, {
                            label: 'Créer le lot ' + draft.number,
                            variant: 'primary',
                            disabled: model.busy,
                            onPress: DraftMessage.RequestedDecision({ id: draft.id, decision: 'approve' }),
                          }),
                      ActionButton(h, {
                        label: 'Modifier',
                        disabled: model.busy,
                        onPress: DraftMessage.Editing({ draft }),
                      }).attr('aria-label', 'Modifier le brouillon du lot ' + draft.number),
                      ActionButton(h, {
                        label: 'Refuser',
                        variant: 'ghost',
                        disabled: model.busy,
                        onPress: DraftMessage.RequestedDecision({ id: draft.id, decision: 'reject' }),
                      }).attr('aria-label', 'Refuser le lot ' + draft.number),
                    ),
                  )
              }),
              Pagination(h, {
                label: 'Pagination des brouillons',
                page: model.page,
                total: value.total,
                pageSize: LOT_PROPOSALS_PAGE_SIZE,
                onPage: page => DraftMessage.ChangedPage({ page }),
              }),
            ],
          })
        },
      }),
      model.editing
        ? LotEditor(h, {
            key: model.editing.id,
            props: { lot: null, draft: model.editing },
            onEmit: {
              Closed: () => DraftMessage.Editing({ draft: null }),
              Saved: ({ message }) => DraftMessage.Saved({ message }),
            },
          })
        : null,
    )
  },
})

export const LotDrafts = LotDraftsNoDeps.pipe(Component.provide(Layer.mergeAll(LotsProposals.layer, LotsDecide.layer)))
