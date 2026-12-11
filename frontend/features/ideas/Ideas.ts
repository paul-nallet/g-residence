import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { Text } from '../../components/Text.ts'
import { dateLabel } from '../../lib/format.ts'
import { refetch } from '../../effect/queries.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { ActionButton } from '../../components/Button.ts'
import { Segmented } from '../../components/Segmented.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { TextAreaField } from '../../components/Fields.ts'
import { Token, type Tone } from '../../components/Token.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { DataTable, Pagination } from '../../components/Table.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { FeedbackKind, PAGE_SIZE, type FeedbackEntry } from '../../../src/domain/feedback.ts'
import { FeedbackCreate as CreateFeedback, FeedbackList as ListFeedback } from '../../api/feedback.ts'

const kinds: Record<FeedbackKind, { readonly label: string; readonly plural: string; readonly tone: Tone }> = {
  idea: { label: 'Idée', plural: 'Idées', tone: 'blue' },
  feature: { label: 'Fonctionnalité', plural: 'Fonctionnalités', tone: 'green' },
  bug: { label: 'Bug', plural: 'Bugs', tone: 'red' },
}
const kindValues = FeedbackKind.literals

const Filter = Schema.Literals(['all', ...kindValues])

export const IdeasMessage = UiSchema.TaggedEnum({
  UpdatedFilter: { filter: Filter },
  ChangedPage: { page: Schema.Number },
  RequestedOpenEditor: {},
  RequestedCloseEditor: {},
  UpdatedEditorKind: { kind: FeedbackKind },
  UpdatedEditorMessage: { message: Schema.String },
  SubmittedEditor: {},
  SucceededCreateFeedback: {},
  FailedCreateFeedback: { error: Schema.String },
  RequestedRetry: {},
})

const RetryFeedback = refetch('feedback/Retry', ListFeedback)

export const IdeasNoDeps = Html.component({
  name: 'Ideas',
  props: Schema.Struct({ me: Me }),
  model: Schema.Struct({
    filter: Filter,
    page: Schema.Number,
    editing: Schema.Boolean,
    kind: FeedbackKind,
    message: Schema.String,
    error: Schema.String,
    success: Schema.String,
  }),
  message: IdeasMessage,
  queries: {
    feedback: {
      query: ListFeedback,
      args: ({ model }) => ({ query: { page: model.page, ...(model.filter === 'all' ? {} : { kind: model.filter }) } }),
    },
  },
}).make({
  init: () => ({ filter: 'all', page: 1, editing: false, kind: 'idea', message: '', error: '', success: '' }),
  update: {
    UpdatedFilter: ($, { filter }) => $.evolve({ filter, page: 1 }),
    ChangedPage: ($, { page }) => $.evolve({ page }),
    RequestedOpenEditor: $ => $.evolve({ editing: true, kind: 'idea', message: '', error: '', success: '' }),
    RequestedCloseEditor: $ => $.evolve({ editing: false }),
    UpdatedEditorKind: ($, { kind }) => $.evolve({ kind }),
    UpdatedEditorMessage: ($, { message }) => $.evolve({ message }),
    SubmittedEditor: $ => {
      if (!$.model.message.trim()) return $.model
      return $.evolve({ error: '' }).run(
        CreateFeedback.make({ payload: { kind: $.model.kind, message: $.model.message } }).pipe(
          Command.match({
            onSuccess: () => IdeasMessage.SucceededCreateFeedback(),
            onFailure: error => IdeasMessage.FailedCreateFeedback({ error: errorMessage(error) }),
          }),
        ),
      )
    },
    SucceededCreateFeedback: $ => {
      return $.evolve({ editing: false, message: '', success: 'Merci, votre retour a bien été envoyé.' })
    },
    FailedCreateFeedback: ($, { error }) => $.evolve({ error }),
    RequestedRetry: $ => $.run(RetryFeedback.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { me } = h.props
    const busy = h.isRunning(CreateFeedback)
    const table = (items: ReadonlyArray<FeedbackEntry>, total: number) => {
      if (!items.length) {
        return Text(h).children(
          model.filter === 'all' ? 'Aucun retour pour le moment.' : 'Aucun retour de ce type pour le moment.',
        )
      }
      return h.div(
        DataTable(h, {
          label: 'Retours de la boîte à idées',
          rows: items,
          rowKey: row => row.id,
          columns: [
            {
              key: 'kind',
              header: 'Type',
              nowrap: true,
              cell: row => Token(h, kinds[row.kind].label, kinds[row.kind].tone),
            },
            { key: 'message', header: 'Message', cell: row => row.message },
            { key: 'author', header: 'Auteur', nowrap: true, hidden: me.role === 'cleaner', cell: row => row.author },
            { key: 'created_at', header: 'Date', nowrap: true, cell: row => dateLabel(row.created_at) },
          ],
        }),
        Pagination(h, {
          label: 'Pagination des retours',
          page: model.page,
          total,
          pageSize: PAGE_SIZE,
          onPage: page => IdeasMessage.ChangedPage({ page }),
        }),
      )
    }
    return Page(h, {
      title: 'Boîte à idées',
      description: 'Proposez une amélioration, demandez une fonctionnalité ou signalez un bug de l’application.',
      actions: [
        ActionButton(h, { label: 'Proposer', variant: 'primary', onPress: IdeasMessage.RequestedOpenEditor() }),
      ],
      children: [
        Segmented(h, {
          key: 'filter',
          label: 'Filtrer par type',
          value: model.filter,
          options: [
            { value: 'all' as const, label: 'Tout' },
            ...kindValues.map(kind => ({ value: kind, label: kinds[kind].plural })),
          ],
          onUpdate: filter => IdeasMessage.UpdatedFilter({ filter }),
        }),
        model.success ? Feedback(h, { success: model.success }) : null,
        AsyncResult.match(h.queries.feedback, {
          onInitial: () => Loading(h, { error: '', retry: IdeasMessage.RequestedRetry() }),
          onFailure: () => Loading(h, { error: resultError(h.queries.feedback), retry: IdeasMessage.RequestedRetry() }),
          onSuccess: ({ value }) => table(value.items, value.total),
        }),
        EditorDialog(h, {
          open: model.editing,
          title: 'Proposer une idée ou signaler un bug',
          submitLabel: 'Envoyer',
          busy,
          disabled: !model.message.trim(),
          error: model.error,
          onClose: IdeasMessage.RequestedCloseEditor(),
          onSubmit: IdeasMessage.SubmittedEditor(),
          children: [
            Segmented(h, {
              key: 'kind',
              label: 'Type de retour',
              value: model.kind,
              options: kindValues.map(kind => ({ value: kind, label: kinds[kind].label })),
              onUpdate: kind => IdeasMessage.UpdatedEditorKind({ kind }),
            }),
            TextAreaField(h, {
              key: 'message',
              label: model.kind === 'bug' ? 'Que s’est-il passé ?' : 'Votre proposition',
              description:
                model.kind === 'bug'
                  ? 'Indiquez la page concernée, ce que vous avez fait et ce que vous attendiez.'
                  : 'Décrivez le besoin et ce qu’il vous ferait gagner au quotidien.',
              value: model.message,
              required: true,
              autoFocus: true,
              rows: 6,
              maxLength: 2000,
              onUpdate: message => IdeasMessage.UpdatedEditorMessage({ message }),
            }),
          ],
        }),
      ],
    })
  },
})

export const Ideas = IdeasNoDeps.pipe(Component.provide(Layer.mergeAll(ListFeedback.layer, CreateFeedback.layer)))
