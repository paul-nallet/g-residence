import { Schema } from 'effect'
import { UiSchema } from 'effect/ui'
import { Menu } from 'effect/ui/kit'
import { Html } from 'effect/ui/html'
import { MoreHorizontal } from 'lucide'

import { Icon } from './Icon.ts'
import { buttonClass } from './Button.ts'
import { menu } from '../../styled-system/recipes/index.js'

export const MenuAction = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  danger: Schema.optional(Schema.Boolean),
  disabled: Schema.optional(Schema.Boolean),
  href: Schema.optional(Schema.String),
  group: Schema.optional(Schema.String),
})
export type MenuAction = typeof MenuAction.Type

const ActionMenuMessage = UiSchema.TaggedEnum({
  RequestedOpenMenu: {},
  RequestedCloseMenu: {},
  PickedMenuItem: { value: Schema.String },
})

export const ActionMenuEvents = UiSchema.TaggedEnum({ Picked: { value: Schema.String } })

export const ActionMenu = Html.component({
  name: 'ActionMenu',
  props: Schema.Struct({
    label: Schema.String,
    text: Schema.optional(Schema.String),
    disabled: Schema.optional(Schema.Boolean),
    variant: Schema.optional(Schema.Literals(['secondary', 'ghost', 'primary'])),
    actions: Schema.Array(MenuAction),
  }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: ActionMenuMessage,
  events: ActionMenuEvents,
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpenMenu: $ => $.evolve({ open: true }),
    RequestedCloseMenu: $ => $.evolve({ open: false }),
    PickedMenuItem: ($, { value }) => $.evolve({ open: false }).emit(ActionMenuEvents.Picked({ value })),
  },
  view: (h, model) => {
    const parts = menu()
    const { actions, label, text, disabled, variant } = h.props
    const groups = [...new Set(actions.map(action => action.group ?? ''))]
    return Menu(h, {
      props: {
        open: model.open,
        disabled: disabled === true,
        items: actions.map(action => {
          return { value: action.value, label: action.label, disabled: action.disabled === true }
        }),
      },
      onEmit: {
        RequestedOpen: () => ActionMenuMessage.RequestedOpenMenu(),
        RequestedClose: () => ActionMenuMessage.RequestedCloseMenu(),
        Picked: ({ value }) => ActionMenuMessage.PickedMenuItem({ value }),
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: m => {
        const item = (action: MenuAction) => {
          const attrs = action.danger ? { 'data-danger': '' } : {}
          return action.href
            ? m
                .linkItem({
                  element: h.a.class(parts.item).attrs({ href: action.href, ...attrs }),
                  value: action.value,
                })
                .key(action.value)
                .children(action.label)
            : m
                .item({ element: h.div.class(parts.item).attrs(attrs), value: action.value })
                .key(action.value)
                .children(action.label)
        }
        return h.div.class(parts.root).children(
          m
            .trigger({
              element: h.button
                .class(buttonClass({ variant: variant ?? 'ghost', iconOnly: text === undefined }))
                .attrs(text === undefined ? { 'aria-label': label, 'title': label } : {}),
            })
            .children(text ?? Icon(h, MoreHorizontal)),
          m.positioner(h.div.class(parts.positioner)).children(
            m.popup(h.div.class(parts.popup)).children(
              groups.flatMap((group, index) => {
                const items = actions.filter(action => (action.group ?? '') === group).map(item)
                return [
                  index > 0 ? m.separator(h.div.class(parts.separator)).key('sep:' + group) : null,
                  group
                    ? h.div
                        .key('label:' + group)
                        .class(parts.groupLabel)
                        .children(group)
                    : null,
                  ...items,
                ]
              }),
            ),
          ),
        )
      },
    })
  },
})
