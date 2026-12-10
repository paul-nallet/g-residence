import { describe, test } from 'node:test'

import { Locator, Story } from 'effect/ui/testing'
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'

import { AuthLogin } from '../../api/auth.ts'
import { SignedIn } from '../../effect/browser.ts'
import { scenario } from '../../testing/run.ts'
import { AuthMessage, AuthNoDeps } from './Auth.ts'

const login = { setup: false, allowed: false, invite: '' }

describe('Connexion', () => {
  test(
    'connecte puis prévient le cadre de l’application',
    scenario(function* () {
      const s = yield* Story.make(AuthNoDeps, login)
      s.send(AuthMessage.Changed({ field: 'email', value: 'gestion@gresidence.test' }))
      s.send(AuthMessage.Changed({ field: 'password', value: 'secret' }))
      s.send(AuthMessage.Submitted()).expectExact(AuthLogin)
      s.resolve(AuthLogin, {
        id: 'u1',
        name: 'Julien Morel',
        email: 'gestion@gresidence.test',
        role: 'manager',
        residenceId: 'r1',
        residenceName: 'Les Tilleuls',
      }).expectExact(SignedIn)
      s.resolve(SignedIn, undefined)
    }),
  )

  test(
    'présente l’invitation sans demander l’email',
    scenario(function* () {
      const s = yield* HtmlScene.make(AuthNoDeps, { ...login, invite: 'jeton' })
      s.loaded('preview', { email: 'nina@gresidence.test', role: 'cleaner', residenceName: 'Les Tilleuls' })
        .expect(Locator.text('Les Tilleuls · Ménage · nina@gresidence.test'))
        .toExist()
        .expect(HtmlLocator.role('button', { name: 'Activer mon compte' }))
        .toExist()
        .expect(HtmlLocator.role('textbox', { name: 'Email' }))
        .toBeAbsent()
    }),
  )

  test(
    'verrouille l’installation non autorisée',
    scenario(function* () {
      const s = yield* HtmlScene.make(AuthNoDeps, { ...login, setup: true })
      s.expect(
        Locator.text('L’installation est verrouillée. Configurez l’email administrateur côté serveur.'),
      ).toExist()
    }),
  )
})
