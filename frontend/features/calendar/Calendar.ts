import { Schema } from 'effect'
import { Html } from 'effect/ui/html'
import { AsyncResult } from 'effect/reactivity'
import { ChevronLeft, ChevronRight } from 'lucide'
import { Command, Component, UiSchema } from 'effect/ui'

import { Page } from '../../components/Page.ts'
import { refetch } from '../../effect/queries.ts'
import { paramsOf } from '../../effect/params.ts'
import { CalendarList } from '../../api/calendar.ts'
import { resultError } from '../../effect/errors.ts'
import { Span, Text } from '../../components/Text.ts'
import { TextField } from '../../components/Fields.ts'
import { Loading } from '../../components/Feedback.ts'
import { setHashParams } from '../../effect/browser.ts'
import { Token, Badge } from '../../components/Token.ts'
import { ActionButton } from '../../components/Button.ts'
import { Segmented } from '../../components/Segmented.ts'
import { css } from '../../../styled-system/css/index.js'
import type { Event } from '../../../src/domain/agenda.ts'
import { MonthPicker } from '../../components/MonthPicker.ts'
import { calendar } from '../../../styled-system/recipes/index.js'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { addDays, monday, monthLast, shiftMonth } from '../../../src/domain/rules.ts'
import { EventList, EventStateToken, eventHref, eventKindTokens, eventSubject, isOverdue } from '../agenda/events.ts'
import { dateLabel, dayLabel, dayMonthLabel, longDateLabel, monthYearLabel, weekdayLabel } from '../../lib/format.ts'

const CalendarView = Schema.Literals(['day', 'week', 'month'])
type CalendarView = typeof CalendarView.Type

export const CalendarMessage = UiSchema.TaggedEnum({
  ChangedDate: { date: Schema.String },
  ChangedView: { view: CalendarView },
  Stepped: { direction: Schema.Number },
  PickedMonth: { month: Schema.String },
  OpenedDay: { day: Schema.String },
  RequestedRefresh: {},
})

const RefreshCalendar = refetch('calendar/Refresh', CalendarList)

const weekdays = Array.from({ length: 7 }, (_, index) => addDays('2026-01-05', index))
const MONTH_VISIBLE = 3
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
const viewOf = (value: string | null): CalendarView => (value === 'day' || value === 'month' ? value : 'week')

export const periodOf = (view: CalendarView, date: string) => {
  if (view === 'month') {
    const monthStart = date.slice(0, 7) + '-01'
    return { from: monday(monthStart), to: addDays(monday(monthLast(monthStart)), 6) }
  }
  if (view === 'week') return { from: monday(date), to: addDays(monday(date), 6) }
  return { from: date, to: date }
}

const periodLabel = (view: CalendarView, date: string, from: string, to: string) => {
  if (view === 'month') return monthYearLabel(date.slice(0, 7))
  if (view === 'day') return `${weekdayLabel(date)} ${longDateLabel(date)}`
  const start = from.slice(0, 7) === to.slice(0, 7) ? dayLabel(from) : dayMonthLabel(from)
  return `${start} – ${dateLabel(to)}`
}

const daysBetween = (from: string, to: string) => {
  const days: string[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

const hashOf = (date: string, view: CalendarView, today: string) => {
  return { date: date === today ? '' : date, vue: view === 'week' ? '' : view }
}

export const CalendarNoDeps = Html.component({
  name: 'Calendar',
  props: Schema.Struct({ query: Schema.String, today: Schema.String }),
  model: Schema.Struct({ date: Schema.String, view: CalendarView }),
  message: CalendarMessage,
  queries: {
    events: { query: CalendarList, args: ({ model }) => ({ query: periodOf(model.view, model.date) }) },
  },
}).make({
  init: ({ props }) => {
    const params = paramsOf(props.query)
    const date = params.get('date') ?? ''
    return { date: isDate(date) ? date : props.today, view: viewOf(params.get('vue')) }
  },
  update: {
    ChangedDate: ($, { date }) => {
      if (!isDate(date)) return $
      return $.evolve({ date }).run(setHashParams(hashOf(date, $.model.view, $.props.today)))
    },
    ChangedView: ($, { view }) => $.evolve({ view }).run(setHashParams(hashOf($.model.date, view, $.props.today))),
    Stepped: ($, { direction }) => {
      const { date, view } = $.model
      const next = view === 'month' ? shiftMonth(date, direction) : addDays(date, direction * (view === 'week' ? 7 : 1))
      return $.evolve({ date: next }).run(setHashParams(hashOf(next, view, $.props.today)))
    },
    PickedMonth: ($, { month }) => {
      const date = $.props.today.startsWith(month) ? $.props.today : month + '-01'
      return $.evolve({ date }).run(setHashParams(hashOf(date, $.model.view, $.props.today)))
    },
    OpenedDay: ($, { day }) => {
      return $.evolve({ date: day, view: 'day' }).run(setHashParams(hashOf(day, 'day', $.props.today)))
    },
    RequestedRefresh: $ => $.run(RefreshCalendar.make().pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const { today } = h.props
    const parts = calendar()
    const { from, to } = periodOf(model.view, model.date)
    const days = daysBetween(from, to)
    const dayCell = (day: string, events: ReadonlyArray<Event>) => {
      const compact = model.view === 'month'
      const visible = compact ? events.slice(0, MONTH_VISIBLE) : events
      const hidden = events.length - visible.length
      const isToday = day === today
      return h.div
        .key(day)
        .class(parts.day)
        .attrs({
          ...(compact ? { 'data-compact': '' } : {}),
          ...(isToday ? { 'data-today': '' } : {}),
          ...(compact && day.slice(0, 7) !== model.date.slice(0, 7) ? { 'data-outside': '' } : {}),
        })
        .children(
          h.div.class(parts.dayHeader).children(
            ActionButton(h, {
              label: compact && day.endsWith('-01') ? dayMonthLabel(day) : dayLabel(day),
              variant: isToday ? 'primary' : 'ghost',
              size: 'sm',
              onPress: CalendarMessage.OpenedDay({ day }),
            }).attr('title', `Voir le ${weekdayLabel(day)} ${dayMonthLabel(day, 'long')}`),
            isToday ? Badge(h, 'Aujourd’hui', 'accent') : null,
            events.length && !isToday ? Badge(h, events.length) : null,
          ),
          visible.map(event => {
            const kind = eventKindTokens[event.kind]
            return h.a
              .key(event.id)
              .class(parts.event)
              .attr('href', eventHref(event))
              .children(
                h.span
                  .class(parts.eventTitle)
                  .children(`${eventSubject(event)}${event.time ? ' · ' + event.time : ''}`),
                h.span
                  .class(parts.eventMeta)
                  .children(
                    Token(h, kind.label, kind.tone),
                    event.status !== 'planned' || isOverdue(event, today) ? EventStateToken(h, event, today) : null,
                  ),
                !compact && event.resident ? Span(h, { tone: 'muted', size: 'xs' }).children(event.resident) : null,
              )
          }),
          hidden > 0
            ? ActionButton(h, {
                label: `+ ${hidden} autre${hidden > 1 ? 's' : ''}`,
                variant: 'ghost',
                size: 'sm',
                onPress: CalendarMessage.OpenedDay({ day }),
              })
            : null,
        )
    }
    return Page(h, {
      title: 'Calendrier',
      description: 'Entrées, départs, états des lieux et interventions · heure de Paris.',
      children: [
        h.div.class(hstack({ gap: '3', flexWrap: 'wrap', justify: 'space-between', alignItems: 'flex-end' })).children(
          h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
            ActionButton(h, { label: 'Aujourd’hui', onPress: CalendarMessage.ChangedDate({ date: today }) }),
            ActionButton(h, {
              label: 'Période précédente',
              icon: ChevronLeft,
              iconOnly: true,
              variant: 'ghost',
              onPress: CalendarMessage.Stepped({ direction: -1 }),
            }),
            ActionButton(h, {
              label: 'Période suivante',
              icon: ChevronRight,
              iconOnly: true,
              variant: 'ghost',
              onPress: CalendarMessage.Stepped({ direction: 1 }),
            }),
            MonthPicker(h, {
              key: 'month-picker',
              props: { label: periodLabel(model.view, model.date, from, to), date: model.date },
              onEmit: { Picked: ({ month }) => CalendarMessage.PickedMonth({ month }) },
            }),
          ),
          h.div.class(hstack({ gap: '2', flexWrap: 'wrap', alignItems: 'flex-end' })).children(
            TextField(h, {
              key: 'goto',
              label: 'Aller au',
              type: 'date',
              value: model.date,
              onUpdate: date => CalendarMessage.ChangedDate({ date }),
            }),
            Segmented(h, {
              key: 'view',
              label: 'Vue',
              value: model.view,
              options: [
                { value: 'day', label: 'Jour' },
                { value: 'week', label: 'Semaine' },
                { value: 'month', label: 'Mois' },
              ],
              onUpdate: view => CalendarMessage.ChangedView({ view }),
            }),
            ActionButton(h, { label: 'Actualiser', variant: 'ghost', onPress: CalendarMessage.RequestedRefresh() }),
          ),
        ),
        AsyncResult.match(h.queries.events, {
          onInitial: () => Loading(h, { error: '', retry: CalendarMessage.RequestedRefresh() }),
          onFailure: () => {
            return Loading(h, { error: resultError(h.queries.events), retry: CalendarMessage.RequestedRefresh() })
          },
          onSuccess: ({ value }) => {
            const eventsOf = (day: string) => value.filter(event => event.date === day)
            const list = h.div.class(stack({ gap: '4' })).children(
              value.length ? null : Text(h).children('Aucun événement sur cette période.'),
              days
                .filter(day => model.view === 'day' || eventsOf(day).length > 0)
                .map(day => {
                  return h.div.key(day).children(
                    EventList(h, {
                      events: eventsOf(day),
                      today,
                      title: (day === today ? 'Aujourd’hui · ' : '') + dateLabel(day),
                    }),
                  )
                }),
            )
            if (model.view === 'day') return list
            return h.div.children(
              h.div.class(css({ hideFrom: 'lg' })).children(list),
              h.div.class(css({ hideBelow: 'lg', display: 'flex', flexDirection: 'column', gap: '2' })).children(
                h.div
                  .class(parts.root)
                  .attr('aria-hidden', 'true')
                  .children(
                    weekdays.map(day => {
                      return h.span.key(day).class(parts.weekday).children(weekdayLabel(day, 'short'))
                    }),
                  ),
                h.div.class(parts.root).children(days.map(day => dayCell(day, eventsOf(day)))),
              ),
            )
          },
        }),
      ],
    })
  },
})

export const Calendar = CalendarNoDeps.pipe(Component.provide(CalendarList.layer))
