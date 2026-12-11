import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing'
import { Locator, Story } from 'effect/ui/testing'

import { me, scenario } from '../../testing/run.ts'
import { TeamMessage, TeamNoDeps } from './Team.ts'
import { TeamInvite as InviteMember } from '../../api/team.ts'

const team = {
  members: [{ id: 'u1', name: 'Julien Morel', email: 'gestion@gresidence.test', role: 'manager', disabled: 0 }],
  invitations: [],
} as const

describe('Team', () => {
  test(
    'crée un lien d’invitation',
    scenario(function* () {
      const s = yield* Story.make(TeamNoDeps, { me, origin: 'https://residence.test' })
      s.given(model => model, { team })
      s.send(TeamMessage.RequestedInvite()).send(TeamMessage.UpdatedEmail({ email: 'Nouveau@Test.fr ' }))
      s.send(TeamMessage.SubmittedDialog()).expectExact(InviteMember)
      s.resolve(InviteMember, { token: 'abc' })
      assert.equal(s.model.link, 'https://residence.test/?invite=abc')
      assert.equal(s.model.linkEmail, 'nouveau@test.fr')
      assert.equal(s.model.dialog, null)
    }),
  )

  test(
    'ne propose pas de gérer son propre compte',
    scenario(function* () {
      const s = yield* HtmlScene.make(TeamNoDeps, { me, origin: '' })
      s.loaded('team', team)
        .expect(HtmlLocator.role('button', { name: 'Gérer l’accès' }))
        .toBeAbsent()
        .expect(Locator.text('Votre compte'))
        .toExist()
    }),
  )
})
