import { Form } from 'effect/ui/kit'
import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'

import { Card } from '../../components/Card.ts'
import { roleLabels } from '../../lib/labels.ts'
import { refetch } from '../../effect/queries.ts'
import { SignedIn } from '../../effect/browser.ts'
import { TextField } from '../../components/Fields.ts'
import { Heading, Text } from '../../components/Text.ts'
import { Banner, Loading } from '../../components/Feedback.ts'
import { auth } from '../../../styled-system/recipes/index.js'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { AuthAccept, AuthLogin, AuthPreview, AuthSetup } from '../../api/auth.ts'

const texts = {
  invite: { title: 'Rejoindre la résidence', submit: 'Activer mon compte' },
  setup: { title: 'Créer votre résidence', submit: 'Créer la résidence' },
  login: { title: 'Se connecter', submit: 'Se connecter' },
} as const

export const AuthProps = Schema.Struct({ setup: Schema.Boolean, allowed: Schema.Boolean, invite: Schema.String })
type AuthProps = typeof AuthProps.Type
const AuthModel = Schema.Struct({
  name: Schema.String,
  residenceName: Schema.String,
  email: Schema.String,
  password: Schema.String,
  error: Schema.String,
})
type AuthModel = typeof AuthModel.Type

const modeOf = (props: AuthProps) => {
  if (props.invite) return 'invite'
  return props.setup ? 'setup' : 'login'
}

export const AuthMessage = UiSchema.TaggedEnum({
  Changed: { field: Schema.Literals(['name', 'residenceName', 'email', 'password']), value: Schema.String },
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
  RequestedRetry: {},
})

const changed = (key: 'name' | 'residenceName' | 'email' | 'password') => {
  return (value: string) => {
    return AuthMessage.Changed({ field: key, value })
  }
}

const RetryPreview = refetch('auth/RetryPreview', AuthPreview)

const outcome = Command.match({
  onSuccess: () => AuthMessage.Succeeded(),
  onFailure: (error: unknown) => AuthMessage.Failed({ error: errorMessage(error) }),
})

const submit = (props: AuthProps, model: AuthModel) => {
  if (props.invite) {
    return AuthAccept.make({
      params: { id: props.invite },
      payload: { name: model.name, password: model.password },
    }).pipe(outcome)
  }
  if (props.setup) {
    return AuthSetup.make({
      payload: { name: model.name, residenceName: model.residenceName, email: model.email, password: model.password },
    }).pipe(outcome)
  }
  return AuthLogin.make({ payload: { email: model.email, password: model.password } }).pipe(outcome)
}

export const AuthNoDeps = Html.component({
  name: 'Auth',
  props: AuthProps,
  model: AuthModel,
  message: AuthMessage,
  queries: {
    preview: { query: AuthPreview, args: $ => ($.props.invite ? { params: { id: $.props.invite } } : undefined) },
  },
}).make({
  init: () => ({ name: '', residenceName: '', email: '', password: '', error: '' }),
  update: {
    Changed: ($, { field, value }) => $.evolve({ [field]: value }),
    Submitted: $ => $.evolve({ error: '' }).run(submit($.props, $.model)),
    Succeeded: $ => $.run(SignedIn.make().pipe(Command.asNoop)),
    Failed: ($, { error }) => $.evolve({ error }),
    RequestedRetry: $ => $.run(RetryPreview.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const parts = auth()
    const props = h.props
    const mode = modeOf(props)
    const preview = AsyncResult.getOrElse(h.queries.preview, () => null)
    const waiting = props.invite !== '' && !preview
    const locked = !waiting && props.setup && !props.allowed
    const creating = mode !== 'login'
    const busy = h.isRunning(AuthLogin) || h.isRunning(AuthSetup) || h.isRunning(AuthAccept)
    const form = Form(h, {
      onEmit: () => (busy ? undefined : AuthMessage.Submitted()),
      view: f => {
        return f.root(h.form.class(parts.form).attr('novalidate', '')).children(
          preview
            ? Text(h).children(preview.residenceName + ' · ' + roleLabels[preview.role] + ' · ' + preview.email)
            : null,
          mode === 'setup'
            ? TextField(h, {
                key: 'residenceName',
                label: 'Nom de la résidence',
                required: true,
                value: model.residenceName,
                onUpdate: changed('residenceName'),
              })
            : null,
          creating
            ? TextField(h, {
                key: 'name',
                label: 'Votre nom',
                required: true,
                autoComplete: 'name',
                value: model.name,
                onUpdate: changed('name'),
              })
            : null,
          mode === 'invite'
            ? null
            : TextField(h, {
                key: 'email',
                label: 'Email',
                type: 'email',
                required: true,
                autoComplete: 'username',
                value: model.email,
                onUpdate: changed('email'),
              }),
          TextField(h, {
            key: 'password',
            label: 'Mot de passe',
            type: 'password',
            required: true,
            autoComplete: creating ? 'new-password' : 'current-password',
            description: creating ? '12 caractères minimum.' : undefined,
            value: model.password,
            onUpdate: changed('password'),
          }),
          model.error ? Banner(h, 'error', model.error) : null,
          ActionButton(h, { label: texts[mode].submit, variant: 'primary', type: 'submit', busy }),
        )
      },
    })
    const body = () => {
      if (waiting) {
        return Loading(h, { error: resultError(h.queries.preview), retry: AuthMessage.RequestedRetry() })
      }
      if (locked) {
        return Text(h).children('L’installation est verrouillée. Configurez l’email administrateur côté serveur.')
      }
      return form
    }
    return h.main.class(parts.root).children(
      h.div.class(parts.inner).children(
        Heading(h, 1).children('GResidence'),
        h.p.class(parts.tagline).children('Gestion de résidence étudiante'),
        h.div.class(parts.card).children(
          Card(h, {
            title: texts[mode].title,
            children: [
              body(),
              props.invite ? LinkButton(h, { label: 'Retour à la connexion', href: '/', variant: 'ghost' }) : null,
            ],
          }),
        ),
      ),
    )
  },
})

export const Auth = AuthNoDeps.pipe(
  Component.provide(Layer.mergeAll(AuthPreview.layer, AuthLogin.layer, AuthSetup.layer, AuthAccept.layer)),
)
