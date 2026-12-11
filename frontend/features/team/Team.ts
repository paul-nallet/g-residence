import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { Card } from '../../components/Card.ts'
import { dateLabel } from '../../lib/format.ts'
import { Token } from '../../components/Token.ts'
import { refetch } from '../../effect/queries.ts'
import { CopyText } from '../../effect/browser.ts'
import { Span, Text } from '../../components/Text.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { roleLabels, roleOptions } from '../../lib/labels.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { stack } from '../../../styled-system/patterns/index.js'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { Me, Member, Role } from '../../../src/domain/accounts.ts'
import { SelectField, TextAreaField, TextField } from '../../components/Fields.ts'
import {
  TeamInvite as InviteMember,
  TeamList as ListTeam,
  TeamMember as UpdateMember,
  TeamRevoke as RevokeInvitation,
} from '../../api/team.ts'

const Dialog = Schema.Union([
  Schema.TaggedStruct('Invite', { email: Schema.String, role: Role }),
  Schema.TaggedStruct('Member', { member: Member, role: Role, disabled: Schema.Boolean }),
  Schema.TaggedStruct('Revoke', { id: Schema.String, email: Schema.String }),
])

export const TeamMessage = UiSchema.TaggedEnum({
  RequestedInvite: {},
  RequestedMember: { member: Member },
  RequestedRevoke: { id: Schema.String, email: Schema.String },
  RequestedCloseDialog: {},
  UpdatedEmail: { email: Schema.String },
  UpdatedRole: { role: Role },
  ToggledDisabled: {},
  SubmittedDialog: {},
  SucceededInvite: { token: Schema.String, email: Schema.String },
  SucceededSave: { message: Schema.String },
  FailedSave: { error: Schema.String },
  RequestedCopyLink: {},
  CopiedLink: { copied: Schema.Boolean },
  RequestedRetry: {},
})

const RetryTeam = refetch('team/Retry', ListTeam)

const done = (message: string) => {
  return Command.match({
    onSuccess: () => TeamMessage.SucceededSave({ message }),
    onFailure: (error: unknown) => TeamMessage.FailedSave({ error: errorMessage(error) }),
  })
}

export const TeamNoDeps = Html.component({
  name: 'Team',
  props: Schema.Struct({ me: Me, origin: Schema.String }),
  model: Schema.Struct({
    dialog: Schema.NullOr(Dialog),
    error: Schema.String,
    success: Schema.String,
    link: Schema.String,
    linkEmail: Schema.String,
    copy: Schema.String,
  }),
  message: TeamMessage,
  queries: { team: { query: ListTeam, args: () => ({}) } },
}).make({
  init: () => ({ dialog: null, error: '', success: '', link: '', linkEmail: '', copy: '' }),
  update: {
    RequestedInvite: $ => $.evolve({ dialog: { _tag: 'Invite', email: '', role: 'manager' }, error: '', success: '' }),
    RequestedMember: ($, { member }) => {
      return $.evolve({
        dialog: { _tag: 'Member', member, role: member.role, disabled: Boolean(member.disabled) },
        error: '',
        success: '',
      })
    },
    RequestedRevoke: ($, { id, email }) => $.evolve({ dialog: { _tag: 'Revoke', id, email }, error: '', success: '' }),
    RequestedCloseDialog: $ => $.evolve({ dialog: null }),
    UpdatedEmail: ($, { email }) => {
      const dialog = $.model.dialog
      return dialog?._tag === 'Invite' ? $.evolve({ dialog: { ...dialog, email } }) : $.model
    },
    UpdatedRole: ($, { role }) => {
      const dialog = $.model.dialog
      return dialog?._tag === 'Invite' || dialog?._tag === 'Member'
        ? $.evolve({ dialog: { ...dialog, role } })
        : $.model
    },
    ToggledDisabled: $ => {
      const dialog = $.model.dialog
      return dialog?._tag === 'Member' ? $.evolve({ dialog: { ...dialog, disabled: !dialog.disabled } }) : $.model
    },
    SubmittedDialog: $ => {
      const dialog = $.model.dialog
      if (!dialog) return $.model
      const next = $.evolve({ error: '' })
      if (dialog._tag === 'Invite') {
        const email = dialog.email.trim().toLowerCase()
        return next.run(
          InviteMember.make({ payload: { email: dialog.email, role: dialog.role } }).pipe(
            Command.match({
              onSuccess: ({ token }) => TeamMessage.SucceededInvite({ token, email }),
              onFailure: error => TeamMessage.FailedSave({ error: errorMessage(error) }),
            }),
          ),
        )
      }
      if (dialog._tag === 'Member') {
        return next.run(
          UpdateMember.make({
            params: { id: dialog.member.id },
            payload: { role: dialog.role, disabled: dialog.disabled },
          }).pipe(done('Enregistrement effectué.')),
        )
      }
      return next.run(RevokeInvitation.make({ params: { id: dialog.id } }).pipe(done('Invitation révoquée.')))
    },
    SucceededInvite: ($, { token, email }) => {
      return $.evolve({
        dialog: null,
        link: $.props.origin + '/?invite=' + encodeURIComponent(token),
        linkEmail: email,
        copy: '',
      })
    },
    SucceededSave: ($, { message }) => {
      const dialog = $.model.dialog
      const revoked = dialog?._tag === 'Revoke' && dialog.email === $.model.linkEmail
      return $.evolve({ dialog: null, success: message, ...(revoked ? { link: '' } : {}) })
    },
    FailedSave: ($, { error }) => $.evolve({ error }),
    RequestedCopyLink: $ => {
      return $.run(
        CopyText.make({ text: $.model.link }).pipe(Command.map(copied => TeamMessage.CopiedLink({ copied }))),
      )
    },
    CopiedLink: ($, { copied }) => {
      return $.evolve({
        copy: copied ? 'Lien copié.' : 'Sélectionnez le lien ci-dessus pour le copier manuellement.',
      })
    },
    RequestedRetry: $ => $.run(RetryTeam.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { me } = h.props
    const busy = h.isRunning(InviteMember) || h.isRunning(UpdateMember) || h.isRunning(RevokeInvitation)
    const dialog = model.dialog
    const dialogView = () => {
      if (dialog?._tag === 'Invite') {
        return EditorDialog(h, {
          key: 'invite',
          open: true,
          title: 'Inviter une personne',
          submitLabel: 'Créer le lien d’invitation',
          busy,
          error: model.error,
          onClose: TeamMessage.RequestedCloseDialog(),
          onSubmit: TeamMessage.SubmittedDialog(),
          children: [
            TextField(h, {
              key: 'email',
              label: 'Email de la personne',
              type: 'email',
              required: true,
              autoFocus: true,
              value: dialog.email,
              onUpdate: email => TeamMessage.UpdatedEmail({ email }),
            }),
            SelectField(h, {
              key: 'role',
              label: 'Rôle',
              value: dialog.role,
              options: roleOptions,
              onUpdate: role => {
                return role ? TeamMessage.UpdatedRole({ role }) : TeamMessage.UpdatedRole({ role: 'manager' })
              },
            }),
            Text(h).children(
              'Le lien est valable 7 jours et utilisable une seule fois. Aucun email n’est envoyé automatiquement.',
            ),
          ],
        })
      }
      if (dialog?._tag === 'Member') {
        return EditorDialog(h, {
          key: 'member',
          open: true,
          title: 'Accès de ' + dialog.member.name,
          submitLabel: 'Enregistrer',
          busy,
          error: model.error,
          onClose: TeamMessage.RequestedCloseDialog(),
          onSubmit: TeamMessage.SubmittedDialog(),
          children: [
            SelectField(h, {
              key: 'role',
              label: 'Rôle',
              value: dialog.role,
              options: roleOptions,
              onUpdate: role => {
                return role ? TeamMessage.UpdatedRole({ role }) : TeamMessage.UpdatedRole({ role: 'manager' })
              },
            }),
            ActionButton(h, {
              label: dialog.disabled ? 'Réactiver le compte' : 'Désactiver le compte',
              onPress: TeamMessage.ToggledDisabled(),
            }),
            Text(h).children(
              (dialog.disabled ? 'Le compte sera désactivé.' : 'Le compte restera actif.') +
                ' Les sessions existantes seront révoquées à l’enregistrement.',
            ),
          ],
        })
      }
      if (dialog?._tag === 'Revoke') {
        return EditorDialog(h, {
          key: 'revoke',
          open: true,
          title: 'Révoquer l’invitation',
          submitLabel: 'Révoquer',
          danger: true,
          busy,
          error: model.error,
          onClose: TeamMessage.RequestedCloseDialog(),
          onSubmit: TeamMessage.SubmittedDialog(),
          children: [Text(h).children('Le lien de cette invitation ne permettra plus de créer un compte.')],
        })
      }
      return null
    }
    return Page(h, {
      title: 'Équipe',
      description: `Comptes et accès à ${me.residenceName}.`,
      actions: [
        ActionButton(h, { label: 'Inviter une personne', variant: 'primary', onPress: TeamMessage.RequestedInvite() }),
      ],
      children: [
        Feedback(h, { success: model.success }),
        model.link
          ? h.div.class(stack({ gap: '3' })).children(
              TextAreaField(h, {
                key: 'link',
                readOnly: true,
                label: 'Lien d’invitation à transmettre',
                value: model.link,
                rows: 2,
                onUpdate: () => TeamMessage.CopiedLink({ copied: false }),
              }),
              h.div(ActionButton(h, { label: 'Copier le lien', onPress: TeamMessage.RequestedCopyLink() })),
              model.copy ? Text(h).attr('role', 'status').children(model.copy) : null,
              Text(h, { tone: 'muted' }).children(
                'Ce lien ne sera affiché qu’ici. Vous pouvez révoquer l’invitation et en créer une nouvelle si vous le perdez.',
              ),
            )
          : null,
        AsyncResult.match(h.queries.team, {
          onInitial: () => Loading(h, { error: '', retry: TeamMessage.RequestedRetry() }),
          onFailure: () => Loading(h, { error: resultError(h.queries.team), retry: TeamMessage.RequestedRetry() }),
          onSuccess: ({ value }) => {
            return h.div.class(stack({ gap: '5' })).children(
              Card(h, {
                title: 'Membres',
                children: [
                  List(h, {
                    label: 'Membres',
                    dividers: true,
                    children: value.members.map(person => {
                      return ListItem(h, {
                        key: person.id,
                        dividers: true,
                        label: person.name,
                        description: person.email + ' · ' + roleLabels[person.role],
                        end: [
                          person.disabled ? Token(h, 'Désactivé') : null,
                          person.id === me.id
                            ? Span(h, { tone: 'muted' }).children('Votre compte')
                            : ActionButton(h, {
                                label: 'Gérer l’accès',
                                onPress: TeamMessage.RequestedMember({ member: person }),
                              }),
                        ],
                      })
                    }),
                  }),
                ],
              }),
              Card(h, {
                title: 'Invitations en attente',
                children: [
                  value.invitations.length
                    ? List(h, {
                        label: 'Invitations en attente',
                        dividers: true,
                        children: value.invitations.map(item => {
                          return ListItem(h, {
                            key: item.id,
                            dividers: true,
                            label: item.email,
                            description: roleLabels[item.role] + ' · expire le ' + dateLabel(item.expires_at),
                            end: [
                              ActionButton(h, {
                                label: 'Révoquer',
                                onPress: TeamMessage.RequestedRevoke({ id: item.id, email: item.email }),
                              }),
                            ],
                          })
                        }),
                      })
                    : Text(h, { tone: 'muted' }).children('Aucune invitation en attente.'),
                ],
              }),
            )
          },
        }),
        dialogView(),
      ],
    })
  },
})

export const Team = TeamNoDeps.pipe(
  Component.provide(Layer.mergeAll(ListTeam.layer, InviteMember.layer, RevokeInvitation.layer, UpdateMember.layer)),
)
