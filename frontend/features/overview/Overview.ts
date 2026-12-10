import { Html } from 'effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { Command, Component, UiSchema } from 'effect/ui'
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Coffee,
  Droplets,
  Package,
  Wrench,
} from 'lucide'

import { LotsList } from '../../api/lots.ts'
import { StockList } from '../../api/stock.ts'
import { Card } from '../../components/Card.ts'
import { Page } from '../../components/Page.ts'
import { StaysAction } from '../../api/stays.ts'
import { MetersList } from '../../api/meters.ts'
import { paramsOf } from '../../effect/params.ts'
import { RevenueList } from '../../api/revenue.ts'
import { Me } from '../../../src/domain/accounts.ts'
import { EditorEvents } from '../../effect/editor.ts'
import { addDays } from '../../../src/domain/rules.ts'
import { setHashParams } from '../../effect/browser.ts'
import { Badge, Token } from '../../components/Token.ts'
import type { IconNode } from '../../components/Icon.ts'
import { EditorDialog } from '../../components/Dialog.ts'
import { List, ListItem } from '../../components/List.ts'
import { Heading, Link, Span } from '../../components/Text.ts'
import { Feedback, Loading } from '../../components/Feedback.ts'
import { errorMessage, resultError } from '../../effect/errors.ts'
import { SwitchField, TextField } from '../../components/Fields.ts'
import { Event, OVERDUE_LIMIT } from '../../../src/domain/agenda.ts'
import { ActionButton, LinkButton } from '../../components/Button.ts'
import { CalendarList, CalendarOverdue } from '../../api/calendar.ts'
import { TechnicalIssues, TechnicalWorks } from '../../api/technical.ts'
import { grid, hstack, stack } from '../../../styled-system/patterns/index.js'
import { CleaningReadiness, CleaningReviews, CleaningTasks } from '../../api/cleaning.ts'
import { type CleaningTask, isReady, REVIEW_LIMIT } from '../../../src/domain/cleaning.ts'
import { dateLabel, monthYearLabel, weekdayLabel, longDateLabel } from '../../lib/format.ts'
import { CommentIcon, plural, readinessCount, taskComments, taskTarget } from '../cleaning/status.ts'
import { eventHref, EventStateToken, eventKindLabels, eventSubject, StateToken } from '../agenda/events.ts'

type ActionTone = 'error' | 'warning' | 'info'
interface ActionOptions {
  readonly key: string
  readonly tone: ActionTone
  readonly icon: IconNode
  readonly label: string
  readonly description: string
  readonly done: string
  readonly href?: string | undefined
  readonly count: number
}

const movementKinds: ReadonlyArray<Event['kind']> = ['entry', 'exit', 'inspection_entry', 'inspection_exit']

const ConfirmMessage = UiSchema.TaggedEnum({
  ChangedDate: { date: Schema.String },
  RequestedClose: {},
  Submitted: {},
  Succeeded: {},
  Failed: { error: Schema.String },
})

export const ConfirmMovement = Html.component({
  name: 'ConfirmMovement',
  props: Schema.Struct({ event: Event, today: Schema.String }),
  model: Schema.Struct({ date: Schema.String, error: Schema.String }),
  message: ConfirmMessage,
  events: EditorEvents,
})
  .make({
    init: ({ props: { event, today } }) => ({ date: event.date > today ? today : event.date, error: '' }),
    update: {
      ChangedDate: ($, { date }) => $.evolve({ date }),
      RequestedClose: $ => $.emit(EditorEvents.Closed()),
      Submitted: $ => {
        const { event } = $.props
        const action = event.kind === 'exit' ? 'exit' : 'entry'
        return $.evolve({ error: '' }).run(
          StaysAction.make({
            params: { id: event.id.split(':')[0] ?? '' },
            payload: { action, date: $.model.date },
          }).pipe(
            Command.match({
              onSuccess: () => ConfirmMessage.Succeeded(),
              onFailure: error => ConfirmMessage.Failed({ error: errorMessage(error) }),
            }),
          ),
        )
      },
      Succeeded: $ => {
        return $.emit(
          EditorEvents.Saved({ message: $.props.event.kind === 'exit' ? 'Sortie confirmée.' : 'Entrée confirmée.' }),
        )
      },
      Failed: ($, { error }) => $.evolve({ error }),
    },
    view: (h, model) => {
      const { event, today } = h.props
      return EditorDialog(h, {
        open: true,
        title: event.kind === 'exit' ? 'Confirmer la sortie réelle' : 'Confirmer l’entrée réelle',
        description: eventSubject(event) + (event.resident ? ' · ' + event.resident : ''),
        submitLabel: 'Confirmer',
        busy: h.isRunning(StaysAction),
        disabled: !model.date,
        error: model.error,
        onClose: ConfirmMessage.RequestedClose(),
        onSubmit: ConfirmMessage.Submitted(),
        children: [
          TextField(h, {
            key: 'date',
            label: 'Date réelle',
            type: 'date',
            max: today,
            required: true,
            value: model.date,
            onUpdate: date => ConfirmMessage.ChangedDate({ date }),
          }),
        ],
      })
    },
  })
  .pipe(Component.provide(StaysAction.layer))

export const OverviewMessage = UiSchema.TaggedEnum({
  ToggledDone: { showDone: Schema.Boolean },
  ToggledReviews: {},
  RequestedConfirm: { event: Event },
  ClosedEditor: {},
  SavedEditor: { message: Schema.String },
  RequestedRetry: {},
})

const RetryOverview = Command.make('overview/Retry', {}, () => CalendarList.invalidate())

const value = <A>(result: AsyncResult.AsyncResult<A, unknown>) => AsyncResult.getOrElse(result, () => null)
const isMovement = (event: Event) => event.kind === 'entry' || event.kind === 'exit'
const actionIcon = (action: ActionOptions) => {
  if (action.count === 0) return CheckCircle2
  return action.tone === 'error' ? AlertTriangle : action.icon
}

const managerOnly = <A>(me: Me, args: A) => (me.role === 'cleaner' ? undefined : args)

export const OverviewNoDeps = Html.component({
  name: 'Overview',
  props: Schema.Struct({ me: Me, today: Schema.String, query: Schema.String }),
  model: Schema.Struct({
    showDone: Schema.Boolean,
    reviewsOpen: Schema.Boolean,
    confirming: Schema.NullOr(Event),
    success: Schema.String,
  }),
  message: OverviewMessage,
  queries: {
    lots: { query: LotsList, args: () => ({ query: {} }) },
    occupied: { query: LotsList, args: () => ({ query: { state: 'occupied' as const } }) },
    events: {
      query: CalendarList,
      args: ({ props }) => ({ query: { from: props.today, to: addDays(props.today, 6) } }),
    },
    cleaning: { query: CleaningTasks, args: ({ props }) => ({ query: { from: props.today, to: props.today } }) },
    late: {
      query: CleaningTasks,
      args: ({ props }) => ({ query: { from: addDays(props.today, -7), to: addDays(props.today, -1) } }),
    },
    overdue: { query: CalendarOverdue, args: ({ props }) => managerOnly(props.me, {}) },
    reviews: { query: CleaningReviews, args: ({ props }) => managerOnly(props.me, {}) },
    readiness: {
      query: CleaningReadiness,
      args: ({ props }) => managerOnly(props.me, { query: { day: props.today } }),
    },
    stock: { query: StockList, args: ({ props }) => managerOnly(props.me, { query: { level: 'alert' as const } }) },
    meters: {
      query: MetersList,
      args: ({ props }) => managerOnly(props.me, { query: { month: props.today.slice(0, 7) } }),
    },
    metersPending: {
      query: MetersList,
      args: ({ props }) => {
        return managerOnly(props.me, { query: { month: props.today.slice(0, 7), pending: 'true' as const } })
      },
    },
    issues: {
      query: TechnicalIssues,
      args: ({ props }) => managerOnly(props.me, { query: { status: 'open' as const } }),
    },
    works: {
      query: TechnicalWorks,
      args: ({ props }) => managerOnly(props.me, { query: { status: 'active' as const } }),
    },
    revenue: {
      query: RevenueList,
      args: ({ props }) => managerOnly(props.me, { query: { month: props.today.slice(0, 7) } }),
    },
  },
}).make({
  init: ({ props }) => {
    return { showDone: paramsOf(props.query).get('faites') === '1', reviewsOpen: false, confirming: null, success: '' }
  },
  update: {
    ToggledDone: ($, { showDone }) => $.evolve({ showDone }).run(setHashParams({ faites: showDone ? '1' : '' })),
    ToggledReviews: $ => $.evolve({ reviewsOpen: !$.model.reviewsOpen }),
    RequestedConfirm: ($, { event }) => $.evolve({ confirming: event, success: '' }),
    ClosedEditor: $ => $.evolve({ confirming: null }),
    SavedEditor: ($, { message }) => $.evolve({ confirming: null, success: message }),
    RequestedRetry: $ => $.run(RetryOverview.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { me, today } = h.props
    const manager = me.role !== 'cleaner'
    const month = today.slice(0, 7)
    const q = h.queries
    const retry = OverviewMessage.RequestedRetry()
    const lots = value(q.lots)
    const occupied = value(q.occupied)
    const events = value(q.events)
    const cleaning = value(q.cleaning)
    const late = value(q.late)
    const ready = lots && occupied && events && cleaning
    if (!ready || !late) {
      const error = [
        resultError(q.lots),
        resultError(q.occupied),
        resultError(q.events),
        resultError(q.cleaning),
        resultError(q.late),
      ].find(Boolean)
      return Page(h, {
        title: 'Bonjour ' + me.name,
        description: me.residenceName,
        children: [Loading(h, { error: error ?? '', retry })],
      })
    }
    const overdue = value(q.overdue) ?? []
    const reviews = value(q.reviews) ?? []
    const readiness = value(q.readiness)
    const stock = value(q.stock)
    const meters = value(q.meters)
    const metersPending = value(q.metersPending)
    const issues = value(q.issues)
    const works = value(q.works)
    const revenue = value(q.revenue)
    const todayEvents = events.filter(event => event.date === today)
    const upcoming = events.filter(event => event.date > today && event.status !== 'cancelled')
    const upcomingMovements = upcoming.filter(event => movementKinds.includes(event.kind))
    const lateCleaning = late.filter(task => task.status === 'planned')
    const cleaningActive = cleaning.filter(task => task.status !== 'cancelled')
    const cleaningLeft = cleaningActive.filter(task => task.status === 'planned')
    const stockOut = stock?.items.filter(item => item.level === 'out').length ?? 0
    const stockLow = (stock?.items.length ?? 0) - stockOut
    const meterCount = meters?.total ?? 0
    const meterLeft = metersPending?.total ?? 0
    const sourceCount = revenue?.total ?? 0
    const sourceLeft = revenue?.pending ?? 0
    const period = monthYearLabel(month)
    const managerActions: ReadonlyArray<ActionOptions> = [
      {
        key: 'reviews',
        tone: 'warning',
        icon: ClipboardCheck,
        label: 'Ménages à valider',
        description: 'Ménages terminés en attente de votre vérification : dépliez la liste ci-dessous.',
        done: 'Tous les ménages terminés sont vérifiés.',
        count: reviews.length,
      },
      {
        key: 'readiness',
        tone: readiness?.arrivals.some(lot => !isReady(lot) && lot.arrival === today) ? 'error' : 'warning',
        icon: BedDouble,
        label: 'Lots à préparer',
        description: 'Entrées non prêtes et lots libres sales sans ménage prévu : planifiez-les depuis le planning.',
        done: 'Entrées prêtes et lots libres propres ou planifiés.',
        href: '#cleaning',
        count: readiness ? readinessCount(readiness) : 0,
      },
      {
        key: 'issues',
        tone: 'warning',
        icon: Wrench,
        label: 'Signalements ouverts',
        description: 'Problèmes déclarés en attente de prise en charge.',
        done: 'Aucun signalement ouvert.',
        href: '#technical/signalements',
        count: issues?.open ?? 0,
      },
      {
        key: 'stock',
        tone: stockOut ? 'error' : 'warning',
        icon: Package,
        label: 'Stocks à réapprovisionner',
        description:
          [
            stockOut ? `${plural(stockOut, 'article', 'articles')} en rupture` : '',
            stockLow ? `${plural(stockLow, 'article', 'articles')} sous le seuil d’alerte` : '',
          ]
            .filter(Boolean)
            .join(', ') + '.',
        done: 'Toutes les quantités dépassent leur seuil d’alerte.',
        href: '#stock',
        count: stock?.total ?? 0,
      },
      {
        key: 'meters',
        tone: 'warning',
        icon: Droplets,
        label: 'Relevés de compteurs',
        description: `${meterCount - meterLeft} sur ${meterCount} relevés pour ${period}.`,
        done: `${plural(meterCount, 'compteur relevé', 'compteurs relevés')} pour ${period}.`,
        href: '#meters',
        count: meterLeft,
      },
      {
        key: 'revenue',
        tone: 'info',
        icon: Coffee,
        label: 'Chiffre d’affaires des prestations',
        description: `${sourceCount - sourceLeft} sur ${sourceCount} saisies pour ${period}.`,
        done: `${plural(sourceCount, 'prestation saisie', 'prestations saisies')} pour ${period}.`,
        href: '#services',
        count: sourceLeft,
      },
    ]
    const candidates: ReadonlyArray<ActionOptions> = [
      ...(manager
        ? [
            {
              key: 'overdue',
              tone: 'error' as const,
              icon: CalendarClock,
              label: 'Mouvements à confirmer',
              description:
                'Entrées, sorties ou états des lieux passés, toujours marqués comme prévus : voir la liste ci-dessous.',
              done: 'Aucun mouvement passé à confirmer.',
              count: overdue.length,
            },
          ]
        : []),
      {
        key: 'late-cleaning',
        tone: 'error',
        icon: ClipboardList,
        label: 'Ménages en retard',
        description: 'Tâches des sept derniers jours restées à faire.',
        done: 'Tous les ménages des sept derniers jours sont traités.',
        href: '#cleaning',
        count: lateCleaning.length,
      },
      ...(cleaningActive.length
        ? [
            {
              key: 'cleaning',
              tone: 'info' as const,
              icon: ClipboardList,
              label: manager ? 'Ménages du jour' : 'Mes ménages du jour',
              description: `${cleaningActive.length - cleaningLeft.length} sur ${cleaningActive.length} réalisés.`,
              done: `${plural(cleaningActive.length, 'ménage réalisé', 'ménages réalisés')} aujourd’hui.`,
              href: '#cleaning',
              count: cleaningLeft.length,
            },
          ]
        : []),
      ...(manager ? managerActions : []),
    ]
    const actions = candidates.filter(action => {
      return (action.key !== 'meters' || meterCount > 0) && (action.key !== 'revenue' || sourceCount > 0)
    })
    const pending = actions.filter(action => action.count > 0)
    const completed = actions.filter(action => action.count === 0)
    const shown = model.showDone ? [...pending, ...completed] : pending
    const badgeTones = { error: 'error', warning: 'warning', info: 'accent' } as const

    const eventItem = (event: Event, withDate: boolean) => {
      const due = event.status === 'planned' && event.date <= today
      const confirmable = manager && isMovement(event) && due
      const label = `${event.time ? event.time + ' · ' : ''}${eventSubject(event)}`
      const description = [
        eventKindLabels[event.kind],
        withDate ? dateLabel(event.date) : '',
        event.resident,
        event.duration ? event.duration + ' min' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      return ListItem(h, {
        key: event.id,
        icon: event.kind === 'intervention' ? Wrench : CalendarClock,
        label: confirmable ? Link(h, eventHref(event), [label]) : label,
        description,
        href: confirmable ? undefined : eventHref(event),
        end: [
          confirmable
            ? ActionButton(h, {
                label: 'Confirmer',
                size: 'sm',
                onPress: OverviewMessage.RequestedConfirm({ event }),
              }).attr('aria-label', 'Confirmer : ' + label)
            : EventStateToken(h, event, today),
        ],
      })
    }
    const taskItem = (task: CleaningTask) => {
      return ListItem(h, {
        key: task.id,
        icon: ClipboardList,
        label: taskTarget(task),
        description:
          'Ménage' +
          (manager ? ' · ' + task.agent_name : '') +
          ' · ' +
          (task.total ? task.handled + '/' + task.total + ' points' : 'Sans checklist'),
        href: '#cleaning/' + task.id,
        end: [
          h.span.class(hstack({ gap: '2' })).children(CommentIcon(h, taskComments(task)), StateToken(h, task.status)),
        ],
      })
    }
    const metric = (label: string, figure: string, detail: string, href: string) => {
      return h.a
        .key(label)
        .attrs({ href, 'aria-label': `${label} : ${figure}, ${detail}` })
        .class(stack({ gap: '0', textDecoration: 'none' }))
        .children(
          Card(h, {
            children: [
              Span(h, { tone: 'muted', size: 'sm' }).children(label),
              Span(h, { size: 'lg', bold: true, numeric: true }).children(figure),
              Span(h, { tone: 'muted', size: 'sm' }).children(detail),
            ],
          }),
        )
    }

    return Page(h, {
      title: 'Bonjour ' + me.name,
      description: `${weekdayLabel(today)} ${longDateLabel(today)} · ${me.residenceName}`,
      children: [
        manager
          ? h.div
              .class(hstack({ gap: '2', flexWrap: 'wrap' }))
              .children(
                LinkButton(h, { label: 'Planifier un ménage', icon: ClipboardList, href: '#cleaning' }),
                LinkButton(h, { label: 'Signalements', icon: Wrench, href: '#technical/signalements' }),
                LinkButton(h, { label: 'Sortie de stock', icon: Package, href: '#stock' }),
                LinkButton(h, { label: 'Relever les compteurs', icon: Droplets, href: '#meters' }),
                LinkButton(h, { label: 'Calendrier', icon: CalendarClock, href: '#calendar' }),
              )
          : null,
        Feedback(h, { success: model.success }),
        h.section.class(stack({ gap: '2' })).children(
          h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between' })).children(
            h.div.class(hstack({ gap: '2' })).children(
              Heading(h, 2).children('À traiter'),
              pending.length
                ? Badge(
                    h,
                    pending.reduce((sum, action) => sum + action.count, 0),
                  )
                : null,
            ),
            SwitchField(h, {
              label: `Afficher les tâches faites (${completed.length}/${actions.length})`,
              checked: model.showDone,
              onToggle: showDone => OverviewMessage.ToggledDone({ showDone }),
            }),
          ),
          List(h, {
            label: 'À traiter',
            dividers: true,
            children: [
              ...shown.map(action => {
                const open = action.count > 0
                return ListItem(h, {
                  key: action.key,
                  icon: actionIcon(action),
                  label: action.label,
                  description: open ? action.description : action.done,
                  href: action.href,
                  end: [open ? Badge(h, action.count, badgeTones[action.tone]) : Token(h, 'Fait', 'green')],
                })
              }),
              pending.length === 0 && !model.showDone
                ? ListItem(h, {
                    key: 'all-done',
                    icon: CheckCircle2,
                    label: 'Tout est à jour',
                    description: `${plural(completed.length, 'point vérifié', 'points vérifiés')} : rien ne demande votre attention.`,
                  })
                : null,
            ],
          }),
        ),
        overdue.length
          ? h.section.class(stack({ gap: '2' })).children(
              h.div
                .class(hstack({ gap: '2' }))
                .children(
                  Heading(h, 2).children('Mouvements en retard'),
                  Badge(h, overdue.length >= OVERDUE_LIMIT ? OVERDUE_LIMIT + '+' : overdue.length, 'error'),
                ),
              List(h, {
                label: 'Mouvements en retard',
                dividers: true,
                children: overdue.map(event => eventItem(event, true)),
              }),
            )
          : null,
        reviews.length
          ? h.section.class(stack({ gap: '2' })).children(
              h.div.class(hstack({ gap: '2' })).children(
                ActionButton(h, {
                  label: (model.reviewsOpen ? 'Masquer' : 'Afficher') + ' les ménages à valider',
                  variant: 'ghost',
                  pressed: model.reviewsOpen,
                  onPress: OverviewMessage.ToggledReviews(),
                }),
                Badge(h, reviews.length >= REVIEW_LIMIT ? REVIEW_LIMIT + '+' : reviews.length, 'warning'),
              ),
              model.reviewsOpen
                ? List(h, {
                    label: 'Ménages à valider',
                    dividers: true,
                    children: reviews.map(task => {
                      return ListItem(h, {
                        key: task.id,
                        icon: ClipboardCheck,
                        label: taskTarget(task),
                        description:
                          dateLabel(task.day) +
                          ' · ' +
                          task.agent_name +
                          (task.total ? ' · ' + task.handled + '/' + task.total + ' points' : ''),
                        href: '#cleaning/' + task.id,
                        end: [
                          h.span
                            .class(hstack({ gap: '2' }))
                            .children(
                              task.issues > 0 ? Token(h, plural(task.issues, 'anomalie', 'anomalies'), 'orange') : null,
                              CommentIcon(h, taskComments(task)),
                            ),
                        ],
                      })
                    }),
                  })
                : null,
            )
          : null,
        h.div
          .class(grid({ gap: '3', columns: { base: 1, sm: 2, lg: 4 } }))
          .children(
            metric(
              'Occupation',
              lots.total ? Math.round((occupied.total / lots.total) * 100) + ' %' : '—',
              `${occupied.total} lots occupés sur ${lots.total}`,
              '#lots',
            ),
            metric(
              'Mouvements à venir',
              String(upcomingMovements.length),
              'Entrées, sorties et états des lieux sur sept jours',
              '#calendar',
            ),
            metric(
              'Ménage du jour',
              `${cleaningActive.length - cleaningLeft.length}/${cleaningActive.length}`,
              cleaningActive.length ? 'Tâches réalisées' : 'Aucune tâche prévue',
              '#cleaning',
            ),
            works
              ? metric('Travaux en cours', String(works.active), 'À planifier, planifiés ou commencés', '#technical')
              : null,
          ),
        h.div.class(grid({ gap: '5', columns: { base: 1, lg: 2 } })).children(
          h.section.class(stack({ gap: '2' })).children(
            Heading(h, 2).children('Aujourd’hui'),
            List(h, {
              label: 'Aujourd’hui',
              dividers: true,
              children: [
                ...todayEvents.map(event => eventItem(event, false)),
                ...cleaning.map(taskItem),
                todayEvents.length === 0 && cleaning.length === 0
                  ? ListItem(h, { key: 'empty', label: 'Aucun rendez-vous ni ménage aujourd’hui.' })
                  : null,
              ],
            }),
          ),
          h.section.class(stack({ gap: '2' })).children(
            h.div
              .class(hstack({ gap: '2', justify: 'space-between' }))
              .children(
                Heading(h, 2).children('Les sept prochains jours'),
                LinkButton(h, { label: 'Calendrier', size: 'sm', variant: 'ghost', href: '#calendar' }),
              ),
            List(h, {
              label: 'Les sept prochains jours',
              dividers: true,
              children: [
                ...upcoming.slice(0, 8).map(event => eventItem(event, true)),
                upcoming.length === 0
                  ? ListItem(h, { key: 'empty', label: 'Aucun événement prévu cette semaine.' })
                  : null,
                upcoming.length > 8
                  ? ListItem(h, { key: 'more', label: `Voir les ${upcoming.length} événements`, href: '#calendar' })
                  : null,
              ],
            }),
          ),
        ),
        model.confirming
          ? ConfirmMovement(h, {
              key: 'confirm:' + model.confirming.id,
              props: { event: model.confirming, today },
              onEmit: {
                Closed: () => OverviewMessage.ClosedEditor(),
                Saved: ({ message }) => OverviewMessage.SavedEditor({ message }),
              },
            })
          : null,
      ],
    })
  },
})

export const Overview = OverviewNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      LotsList.layer,
      CalendarList.layer,
      CalendarOverdue.layer,
      CleaningTasks.layer,
      CleaningReviews.layer,
      CleaningReadiness.layer,
      StockList.layer,
      MetersList.layer,
      TechnicalIssues.layer,
      TechnicalWorks.layer,
      RevenueList.layer,
    ),
  ),
)
