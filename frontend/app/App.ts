import { Html } from 'effect/ui/html'
import { Layer, Schema, Stream } from 'effect'
import { Drawer, NavigationLinks } from 'effect/ui/kit'
import { AsyncResult, Reactivity } from 'effect/reactivity'
import { Command, Component, Subscription, UiSchema } from 'effect/ui'
import { ArrowLeft, Menu, PanelLeftClose, PanelLeftOpen, Sparkles } from 'lucide'

import { routeContent } from './routes.ts'
import { AuthLogout } from '../api/auth.ts'
import { Page } from '../components/Page.ts'
import { Icon } from '../components/Icon.ts'
import { Text } from '../components/Text.ts'
import { roleLabels } from '../lib/labels.ts'
import { refetch } from '../effect/queries.ts'
import { SESSION_EXPIRED } from '../lib/api.ts'
import { Me } from '../../src/domain/accounts.ts'
import { residenceChanges } from '../effect/sync.ts'
import { CommandBar } from '../command/CommandBar.ts'
import { residenceKeys } from '../effect/ApiClient.ts'
import { ActionMenu } from '../components/ActionMenu.ts'
import { Banner, Loading } from '../components/Feedback.ts'
import { ForgetSession, Session } from '../effect/session.ts'
import { errorMessage, resultError } from '../effect/errors.ts'
import { navGroups, sectionPages, sections } from './sections.ts'
import { dialog, shell } from '../../styled-system/recipes/index.js'
import { ActionButton, LinkButton, ToggleButton } from '../components/Button.ts'
import {
  ClearInvite,
  crumbChanges,
  GoBack,
  HashRoute,
  hashChanges,
  InstallApp,
  inviteToken,
  installChanges,
  narrowChanges,
  SetTheme,
  SIGNED_IN,
  STUDIO_CLOSE,
  ThemeMode,
  windowEvents,
} from '../effect/browser.ts'

type NavLinksParts = Parameters<Parameters<typeof NavigationLinks>[1]['view']>[0]

const Auth = Component.lazy('Auth', () => import('../features/auth/Auth.ts').then(module => module.Auth))
const Studio = Component.lazy('Studio', () => import('../features/studio/Studio.ts').then(module => module.Studio))

const themeLabels: Record<ThemeMode, string> = { light: 'Clair', dark: 'Sombre', system: 'Système' }
const cleanerSections = ['overview', 'lots', 'calendar', 'cleaning', 'ideas']

export const AppMessage = UiSchema.TaggedEnum({
  Routed: { route: HashRoute },
  Narrowed: { narrow: Schema.Boolean },
  Crumbed: { label: Schema.String },
  Installable: { available: Schema.Boolean },
  ToggledNav: {},
  ToggledDrawer: { open: Schema.Boolean },
  ToggledStudio: {},
  ClosedStudio: {},
  PickedTheme: { value: Schema.String },
  PickedAccount: { value: Schema.String },
  LoggedOut: {},
  FailedLogout: { error: Schema.String },
  Refreshed: {},
  SignedIn: {},
  WentBack: {},
})

const RetrySession = refetch('app/RetrySession', Session)

const visibleSections = (me: Me) => {
  return sections.filter(item => {
    if (me.role === 'cleaner') return cleanerSections.includes(item.id)
    return item.id !== 'team' || me.role === 'admin'
  })
}

export const App = Html.component({
  name: 'App',
  props: Schema.Struct({ theme: ThemeMode, origin: Schema.String }),
  model: Schema.Struct({
    route: HashRoute,
    narrow: Schema.Boolean,
    crumb: Schema.String,
    installable: Schema.Boolean,
    navCollapsed: Schema.Boolean,
    drawerOpen: Schema.Boolean,
    studioOpen: Schema.Boolean,
    theme: ThemeMode,
    error: Schema.String,
  }),
  message: AppMessage,
  queries: { session: { query: Session, args: () => ({}) } },
})
  .make({
    init: ({ props }) => {
      return {
        route: { path: 'overview', query: '', today: '' },
        narrow: false,
        crumb: '',
        installable: false,
        navCollapsed: false,
        drawerOpen: false,
        studioOpen: false,
        theme: props.theme,
        error: '',
      }
    },
    update: {
      Routed: ($, { route }) => {
        const moved = route.path !== $.model.route.path || route.query !== $.model.route.query
        return $.evolve({
          route,
          drawerOpen: false,
          ...(moved && $.model.narrow ? { studioOpen: false } : {}),
          ...(moved ? { crumb: '' } : {}),
        })
      },
      Narrowed: ($, { narrow }) => $.evolve({ narrow }),
      Crumbed: ($, { label }) => $.evolve({ crumb: label }),
      Installable: ($, { available }) => $.evolve({ installable: available }),
      ToggledNav: $ => $.evolve({ navCollapsed: !$.model.navCollapsed }),
      ToggledDrawer: ($, { open }) => $.evolve({ drawerOpen: open }),
      ToggledStudio: $ => $.evolve({ studioOpen: !$.model.studioOpen, drawerOpen: false }),
      ClosedStudio: $ => $.evolve({ studioOpen: false }),
      PickedTheme: ($, { value }) => {
        const mode = ThemeMode.literals.find(item => item === value)
        return mode ? $.evolve({ theme: mode }).run(SetTheme.make({ mode }).pipe(Command.asNoop)) : $
      },
      PickedAccount: ($, { value }) => {
        if (value === 'install') return $.run(InstallApp.make().pipe(Command.asNoop))
        if (value !== 'logout') return $
        return $.evolve({ error: '' }).run(
          AuthLogout.make({}).pipe(
            Command.match({
              onSuccess: () => AppMessage.LoggedOut(),
              onFailure: error => AppMessage.FailedLogout({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      LoggedOut: $ => {
        return $.run(ForgetSession.make().pipe(Command.asNoop)).run(RetrySession.make().pipe(Command.asNoop))
      },
      FailedLogout: ($, { error }) => $.evolve({ error }),
      Refreshed: $ => $.run(RetrySession.make().pipe(Command.asNoop)),
      WentBack: $ => $.run(GoBack.make().pipe(Command.asNoop)),
      SignedIn: $ => $.run(ClearInvite.make().pipe(Command.asNoop)).run(RetrySession.make().pipe(Command.asNoop)),
    },
    subscriptions: () => {
      return [
        Subscription.make('hash', hashChanges.pipe(Stream.map(route => AppMessage.Routed({ route })))),
        Subscription.make('narrow', narrowChanges.pipe(Stream.map(narrow => AppMessage.Narrowed({ narrow })))),
        Subscription.make('crumb', crumbChanges.pipe(Stream.map(label => AppMessage.Crumbed({ label })))),
        Subscription.make(
          'install',
          installChanges.pipe(Stream.map(available => AppMessage.Installable({ available }))),
        ),
        Subscription.make('expired', windowEvents(SESSION_EXPIRED).pipe(Stream.map(() => AppMessage.Refreshed()))),
        Subscription.make('signedIn', windowEvents(SIGNED_IN).pipe(Stream.map(() => AppMessage.SignedIn()))),
        Subscription.make('studio', windowEvents(STUDIO_CLOSE).pipe(Stream.map(() => AppMessage.ClosedStudio()))),
        Subscription.make(
          'sync',
          residenceChanges.pipe(
            Stream.mapEffect(() => Reactivity.invalidate(residenceKeys)),
            Stream.drain,
          ),
        ),
      ]
    },
    view: (h, model) => {
      const parts = shell()
      const status = AsyncResult.getOrElse(h.queries.session, () => null)
      if (!status) {
        return h.div
          .class(parts.notice)
          .children(Loading(h, { error: resultError(h.queries.session), retry: AppMessage.Refreshed() }))
      }
      const invite = inviteToken()
      if (!status.me || invite) {
        return Auth(h, {
          key: 'auth',
          props: { setup: status.setupRequired, allowed: status.setupAllowed, invite },
          fallback: () => h.div.class(parts.notice).children(Text(h, { tone: 'muted' }).children('Chargement…')),
        })
      }
      const me = status.me
      const { path, query, today } = model.route
      const [destination, id, sub] = path.split('/')
      const section = sections.find(item => item.id === destination) ?? sections[0]
      const visible = visibleSections(me)
      const allowed =
        visible.some(item => item.id === section.id) &&
        !(section.id === 'cleaning' && id === 'fiches' && me.role === 'cleaner')
      const navItem = (
        links: NavLinksParts,
        key: string,
        label: string,
        href: string,
        current: boolean,
        icon?: (typeof sections)[number]['icon'],
      ) => {
        return links
          .link({
            element: h.a.class(parts.item).attrs({ href, ...(icon ? {} : { 'data-sub': '' }) }),
            active: current,
          })
          .key(key)
          .children(icon ? Icon(h, icon) : null, h.span.class(parts.itemLabel).children(label))
      }
      const navigation = (place: 'sidebar' | 'drawer', collapsed: boolean) => {
        const feedback = visible.filter(item => item.group === 'feedback')
        return [
          h.a
            .class(parts.brand)
            .attr('href', '#overview')
            .children(
              h.span.class(parts.brandTitle).children('GResidence'),
              h.span.class(parts.brandSub).children(me.residenceName),
            ),
          NavigationLinks(h, {
            key: place + ':nav',
            props: { orientation: 'vertical' },
            view: links => {
              return links.root(h.nav.class(parts.nav).attr('aria-label', 'Navigation de la résidence')).children(
                navGroups.flatMap(group => {
                  const items = visible.filter(item => item.group === group.id)
                  if (!items.length) return []
                  return [
                    h.div
                      .key(group.id)
                      .class(parts.group)
                      .children(
                        group.isHeaderHidden ? null : h.span.class(parts.groupTitle).children(group.title),
                        links.list(h.ul.class(parts.list).attr('aria-label', group.title)).children(
                          items.map(item => {
                            const pages = (sectionPages[item.id] ?? []).filter(
                              page => !page.managerOnly || me.role !== 'cleaner',
                            )
                            const single = pages.length < 2
                            const main = navItem(
                              links,
                              item.id,
                              item.label,
                              '#' + item.id,
                              single && item.id === section.id,
                              item.icon,
                            )
                            if (single) return links.item(h.li.key(item.id)).children(main)
                            return links.item(h.li.key(item.id)).children(
                              main,
                              links.list(h.ul.class(parts.sub).attr('aria-label', item.label)).children(
                                pages.map(page => {
                                  const current =
                                    item.id === section.id &&
                                    (page.id ? id === page.id : !pages.some(other => other.id && other.id === id))
                                  return links
                                    .item(h.li.key(page.id || 'index'))
                                    .children(
                                      navItem(
                                        links,
                                        item.id + '/' + page.id,
                                        page.label,
                                        '#' + item.id + (page.id ? '/' + page.id : ''),
                                        current,
                                      ),
                                    )
                                }),
                              ),
                            )
                          }),
                        ),
                      ),
                  ]
                }),
              )
            },
          }),
          h.div.class(parts.sidebarFooter).children(
            NavigationLinks(h, {
              key: place + ':feedback',
              props: { orientation: 'vertical' },
              view: links => {
                return links.root(h.nav.attr('aria-label', 'Retours')).children(
                  links.list(h.ul.class(parts.list)).children(
                    feedback.map(item => {
                      return links
                        .item(h.li.key(item.id))
                        .children(navItem(links, item.id, item.label, '#' + item.id, item.id === section.id, item.icon))
                    }),
                  ),
                )
              },
            }),
            place === 'drawer'
              ? ActionButton(h, {
                  label: model.studioOpen ? 'Fermer le studio' : 'AI Studio',
                  icon: Sparkles,
                  variant: 'ghost',
                  onPress: AppMessage.ToggledStudio(),
                })
              : h.button
                  .class(parts.item)
                  .attrs({
                    'type': 'button',
                    'aria-label': collapsed ? 'Déplier la navigation' : 'Replier la navigation',
                  })
                  .on('click', AppMessage.ToggledNav())
                  .children(Icon(h, collapsed ? PanelLeftOpen : PanelLeftClose)),
          ),
        ]
      }
      const detail = Boolean(id || query) && model.crumb
      const crumbs = h.ol
        .class(parts.crumbs)
        .attr('aria-label', 'Rubrique actuelle')
        .children(
          model.narrow
            ? null
            : h.li.class(parts.crumb).children(h.a.attr('href', '#overview').children(me.residenceName)),
          detail && !model.narrow
            ? h.li.class(parts.crumb).children(h.a.attr('href', '#' + section.id).children(section.label))
            : null,
          h.li
            .class(parts.crumb)
            .attr('aria-current', 'page')
            .children(detail ? model.crumb : section.label),
        )
      const content = allowed
        ? routeContent(h, { section: section.id, id, sub, query, me, today, origin: h.props.origin })
        : Page(h, {
            title: 'Accès réservé',
            children: [
              Text(h).children('Cette rubrique n’est pas accessible avec votre rôle.'),
              LinkButton(h, { label: 'Revenir à l’accueil', href: '#overview' }),
            ],
          })
      return h.div.class(parts.root).children(
        h.aside
          .class(parts.sidebar)
          .attrs(model.navCollapsed && !model.narrow ? { 'data-collapsed': '' } : {})
          .children(navigation('sidebar', model.navCollapsed)),
        model.narrow
          ? Drawer(h, {
              key: 'drawer',
              props: { open: model.drawerOpen, swipeDirection: 'left' },
              onEmit: {
                RequestedOpen: () => AppMessage.ToggledDrawer({ open: true }),
                RequestedClose: () => AppMessage.ToggledDrawer({ open: false }),
                Settled: () => undefined,
                Snapped: () => undefined,
              },
              view: d => {
                return h.div.children(
                  d
                    .portal(h.div)
                    ?.children(
                      d.backdrop(h.div.class(dialog().backdrop)),
                      d
                        .popup(h.div.class(parts.drawer))
                        .children(d.title(h.h2.attr('hidden', '')).children('Navigation'), navigation('drawer', false)),
                    ) ?? null,
                )
              },
            })
          : null,
        h.div.class(parts.main).children(
          h.header
            .class(parts.topbar)
            .attr('aria-label', 'Barre supérieure de la résidence')
            .children(
              model.narrow
                ? ActionButton(h, {
                    label: 'Ouvrir la navigation',
                    icon: Menu,
                    iconOnly: true,
                    variant: 'ghost',
                    onPress: AppMessage.ToggledDrawer({ open: true }),
                  })
                : null,
              ActionButton(h, {
                label: 'Retour',
                icon: ArrowLeft,
                iconOnly: true,
                variant: 'ghost',
                onPress: AppMessage.WentBack(),
              }),
              crumbs,
              h.div.class(parts.actions).children(
                model.narrow
                  ? null
                  : ToggleButton(h, {
                      label: 'AI Studio',
                      icon: Sparkles,
                      iconOnly: true,
                      variant: model.studioOpen ? 'secondary' : 'ghost',
                      pressed: model.studioOpen,
                      onToggle: () => AppMessage.ToggledStudio(),
                    }),
                model.narrow
                  ? null
                  : CommandBar(h, {
                      key: 'command',
                      props: { me, destinations: visible.map(item => item.id), compact: false },
                    }),
                model.narrow
                  ? null
                  : ActionMenu(h, {
                      key: 'theme',
                      props: {
                        label: 'Thème',
                        text: themeLabels[model.theme],
                        actions: ThemeMode.literals.map(mode => ({ value: mode, label: themeLabels[mode] })),
                      },
                      onEmit: { Picked: ({ value }) => AppMessage.PickedTheme({ value }) },
                    }),
                ActionMenu(h, {
                  key: 'account',
                  props: {
                    label: 'Compte de ' + me.name + ' · ' + roleLabels[me.role],
                    actions: [
                      ...(model.installable
                        ? [
                            {
                              value: 'install',
                              label: 'Installer l’application',
                              group: me.name + ' · ' + roleLabels[me.role],
                            },
                          ]
                        : []),
                      { value: 'logout', label: 'Se déconnecter', group: me.name + ' · ' + roleLabels[me.role] },
                    ],
                  },
                  onEmit: { Picked: ({ value }) => AppMessage.PickedAccount({ value }) },
                }),
              ),
            ),
          model.error ? h.div.class(parts.notice).children(Banner(h, 'error', model.error)) : null,
          h.div.class(parts.body).children(
            h.div
              .class(parts.content)
              .attr('id', 'contenu')
              .attrs(model.narrow && model.studioOpen ? { 'data-hidden': '' } : {})
              .children(content),
            model.studioOpen
              ? h.aside
                  .class(parts.studio)
                  .attrs({ 'role': 'complementary', 'aria-label': 'AI Studio' })
                  .children(
                    Studio(h, {
                      key: ['studio', me.residenceId, me.id, me.role].join(':'),
                      props: { canManage: me.role !== 'cleaner', page: path, label: model.crumb, today },
                      fallback: () => Text(h, { tone: 'muted' }).children('Chargement…'),
                    }),
                  )
              : null,
          ),
        ),
      )
    },
  })
  .pipe(Component.provide(Layer.mergeAll(Session.layer, AuthLogout.layer)))
