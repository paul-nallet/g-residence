import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { Link, Text } from '../../components/Text.ts'
import { Pagination } from '../../components/Table.ts'
import { ActionButton } from '../../components/Button.ts'
import { instantLabel } from '../../components/Journal.ts'
import { StockDecide, StockPending } from '../../api/stock.ts'
import { ProposalDecision } from '../../../src/domain/shared.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { resultError, errorMessage } from '../../effect/errors.ts'
import { amount, MovementEditor, movementLabels } from './editors.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { STOCK_DRAFTS_PAGE_SIZE, StockProposal, StockDecisionResult } from '../../../src/domain/stock.ts'

export const DraftUpdate = Schema.Struct({
  id: StockProposal.fields.id,
  state: Schema.Literals(['applied', 'dismissed', 'replaced']),
})
const Changes = UiSchema.TaggedEnum({ Changed: DraftUpdate.fields })
const Draft = UiSchema.TaggedEnum({
  Decide: { id: Schema.String, ...ProposalDecision.fields },
  Decided: { id: StockProposal.fields.id, ...StockDecisionResult.fields },
  Failed: { error: Schema.String },
  Retry: {},
  Edit: { draft: Schema.NullOr(StockProposal) },
  Saved: { message: Schema.String },
  Page: { page: Schema.Number },
})
const retry = refetch('stock/RetryDrafts', StockPending)
export const StockDraftsNoDeps = Html.component({
  name: 'StockDrafts',
  props: Schema.Struct({ itemId: Schema.String, today: Schema.String, showEmpty: Schema.optionalKey(Schema.Boolean) }),
  model: Schema.Struct({
    page: Schema.Number,
    editing: Schema.NullOr(StockProposal),
    error: Schema.String,
    success: Schema.String,
    busy: Schema.Boolean,
  }),
  message: Draft,
  events: Changes,
  queries: {
    pending: {
      query: StockPending,
      args: ({ props, model }) => ({ query: { page: model.page, itemId: props.itemId } }),
    },
  },
}).make({
  init: () => ({ page: 1, editing: null, error: '', success: '', busy: false }),
  update: {
    Decide: ($, { id, decision }) => {
      if ($.model.busy) return $
      return $.evolve({ busy: true, success: '', error: '' }).run(
        StockDecide.make({ params: { id }, payload: { decision } }).pipe(
          Command.match({
            onSuccess: result => Draft.Decided({ id, ...result }),
            onFailure: error => Draft.Failed({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    Decided: ($, { id, movement_id }) => {
      return $.evolve({
        page: 1,
        busy: false,
        success: movement_id
          ? 'Mouvement enregistré · Référence ' + movement_id
          : 'Proposition refusée. Stock inchangé.',
      }).emit(Changes.Changed({ id, state: movement_id ? 'applied' : 'dismissed' }))
    },
    Failed: ($, { error }) => $.evolve({ error, busy: false }).run(retry.make().pipe(Command.asNoop)),
    Retry: $ => $.run(retry.make().pipe(Command.asNoop)),
    Edit: ($, { draft }) => $.evolve({ editing: draft, error: '', success: '' }),
    Saved: ($, { message }) => {
      if (!$.model.editing) return $
      return $.evolve({ editing: null, page: 1, success: message }).emit(
        Changes.Changed({ id: $.model.editing.id, state: 'replaced' }),
      )
    },
    Page: ($, { page }) => $.evolve({ page, error: '', success: '' }),
  },
  view: (h, model) => {
    const edit = model.editing
    return h.div.class(stack({ gap: '2' })).children(
      Feedback(h, { success: model.success, error: model.error }),
      AsyncResult.match(h.queries.pending, {
        onInitial: () => null,
        onFailure: () => Loading(h, { error: resultError(h.queries.pending), retry: Draft.Retry() }),
        onSuccess: ({ value }) => {
          if (!value.total && model.page === 1)
            return h.props.showEmpty ? Text(h, { tone: 'muted' }).children('Aucun mouvement en attente.') : null
          return Card(h, {
            title: 'Mes mouvements à confirmer',
            children: [
              ...value.items.map(draft => {
                return h.div
                  .key(draft.id)
                  .class(stack({ gap: '2' }))
                  .children(
                    Link(h, '#stock/' + draft.item_id, [
                      draft.name +
                        ' · ' +
                        movementLabels[draft.kind] +
                        ' · ' +
                        amount(draft.quantity, draft.unit) +
                        ' · ' +
                        dateLabel(draft.occurred_on),
                    ]),
                    Text(h, { bold: true }).children(
                      'Stock ' +
                        amount(draft.quantity_before, draft.unit) +
                        ' → ' +
                        amount(draft.quantity_after, draft.unit),
                    ),
                    draft.comment ? Text(h).children(draft.comment) : null,
                    draft.stale
                      ? Text(h, { tone: 'warning' }).children(
                          'Délai dépassé ou article modifié. Vérifiez le stock actuel de ' +
                            draft.current_name +
                            ' (' +
                            amount(draft.current_quantity, draft.current_unit) +
                            ').',
                        )
                      : Text(h, { tone: 'muted' }).children(
                          'À confirmer avant le ' + instantLabel(draft.expires_at) + ' (Paris).',
                        ),
                    h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
                      draft.stale
                        ? null
                        : ActionButton(h, {
                            label: 'Confirmer le mouvement',
                            disabled: model.busy,
                            variant: 'primary',
                            onPress: Draft.Decide({ id: draft.id, decision: 'approve' }),
                          }).attr('aria-label', 'Confirmer le mouvement de ' + draft.name),
                      ActionButton(h, {
                        label: 'Modifier',
                        disabled: model.busy,
                        onPress: Draft.Edit({ draft }),
                      }).attr('aria-label', 'Modifier le mouvement de ' + draft.name),
                      ActionButton(h, {
                        label: 'Refuser',
                        variant: 'ghost',
                        disabled: model.busy,
                        onPress: Draft.Decide({ id: draft.id, decision: 'reject' }),
                      }).attr('aria-label', 'Refuser le mouvement de ' + draft.name),
                    ),
                  )
              }),
              Pagination(h, {
                label: 'Mouvements à confirmer',
                page: model.page,
                total: value.total,
                pageSize: STOCK_DRAFTS_PAGE_SIZE,
                onPage: page => Draft.Page({ page }),
              }),
            ],
          })
        },
      }),
      edit
        ? MovementEditor(h, {
            key: edit.id,
            props: {
              draft: edit,
              kind: edit.kind,
              today: h.props.today,
              item: {
                id: edit.item_id,
                name: edit.current_name,
                unit: edit.current_unit,
                quantity: edit.current_quantity,
              },
            },
            onEmit: { Closed: () => Draft.Edit({ draft: null }), Saved: ({ message }) => Draft.Saved({ message }) },
          })
        : null,
    )
  },
})
export const StockDrafts = StockDraftsNoDeps.pipe(
  Component.provide(Layer.mergeAll(StockDecide.layer, StockPending.layer)),
)
