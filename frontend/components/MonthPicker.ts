import { Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Html } from 'effect/ui/html'
import { Popover } from 'effect/ui/kit'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide'

import { Icon } from './Icon.ts'
import { ActionButton, buttonClass } from './Button.ts'
import { monthLabel, monthYearLabel } from '../lib/format.ts'
import { popover } from '../../styled-system/recipes/index.js'
import { grid, hstack } from '../../styled-system/patterns/index.js'

const MonthPickerMessage = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  ChangedYear: { year: Schema.Number },
  PickedMonth: { month: Schema.String },
})

export const MonthPickerEvents = UiSchema.TaggedEnum({ Picked: { month: Schema.String } })

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'))

export const MonthPicker = Html.component({
  name: 'MonthPicker',
  props: Schema.Struct({ label: Schema.String, date: Schema.String }),
  model: Schema.Struct({ open: Schema.Boolean, year: Schema.Number }),
  message: MonthPickerMessage,
  events: MonthPickerEvents,
}).make({
  init: ({ props }) => ({ open: false, year: Number(props.date.slice(0, 4)) }),
  update: {
    RequestedOpen: $ => $.evolve({ open: true, year: Number($.props.date.slice(0, 4)) }),
    RequestedClose: $ => $.evolve({ open: false }),
    ChangedYear: ($, { year }) => $.evolve({ year }),
    PickedMonth: ($, { month }) => $.evolve({ open: false }).emit(MonthPickerEvents.Picked({ month })),
  },
  view: (h, model) => {
    const parts = popover()
    const { label, date } = h.props
    return Popover(h, {
      props: { open: model.open, side: 'bottom', align: 'start', sideOffset: 4 },
      onEmit: {
        RequestedOpen: () => MonthPickerMessage.RequestedOpen(),
        RequestedClose: () => MonthPickerMessage.RequestedClose(),
        Settled: () => undefined,
      },
      view: p => {
        return h.div.class(parts.root).children(
          p
            .trigger({ element: h.button.class(buttonClass({ variant: 'ghost', size: 'lg' })) })
            .children(label, Icon(h, ChevronDown)),
          p.portal(h.div)?.children(
            p.positioner(h.div.class(parts.positioner)).children(
              p.popup(h.div.class(parts.popup).attr('aria-label', 'Choisir le mois et l’année')).children(
                h.div.class(hstack({ gap: '2', justify: 'space-between' })).children(
                  ActionButton(h, {
                    label: 'Année précédente',
                    icon: ChevronLeft,
                    iconOnly: true,
                    variant: 'ghost',
                    size: 'sm',
                    onPress: MonthPickerMessage.ChangedYear({ year: model.year - 1 }),
                  }),
                  p.title(h.h2.class(parts.title)).children(String(model.year)),
                  ActionButton(h, {
                    label: 'Année suivante',
                    icon: ChevronRight,
                    iconOnly: true,
                    variant: 'ghost',
                    size: 'sm',
                    onPress: MonthPickerMessage.ChangedYear({ year: model.year + 1 }),
                  }),
                ),
                h.div.class(grid({ columns: 3, gap: '1' })).children(
                  months.map(month => {
                    const value = `${model.year}-${month}`
                    return ActionButton(h, {
                      label: monthLabel(value, 'short'),
                      variant: date.startsWith(value) ? 'primary' : 'ghost',
                      size: 'sm',
                      onPress: MonthPickerMessage.PickedMonth({ month: value }),
                    })
                      .key(month)
                      .attrs({
                        title: monthYearLabel(value),
                        ...(date.startsWith(value) ? { 'aria-current': 'date' } : {}),
                      })
                  }),
                ),
              ),
            ),
          ),
        )
      },
    })
  },
})
