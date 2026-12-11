import type { Html } from 'effect/ui/html'
import { Button as KitButton, type ButtonElement, Toggle, type ToggleElement } from 'effect/ui/kit'

import { Icon, type IconNode } from './Icon.ts'
import { button } from '../../styled-system/recipes/index.js'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'

export interface ButtonLookOptions {
  readonly variant?: ButtonVariant | undefined
  readonly size?: 'sm' | 'md' | 'lg' | undefined
  readonly icon?: IconNode | undefined
  readonly iconOnly?: boolean | undefined
  readonly full?: boolean | undefined
}

export interface ButtonOptions<M> extends ButtonLookOptions {
  readonly label: string
  readonly onPress?: M | undefined
  readonly disabled?: boolean | undefined
  readonly busy?: boolean | undefined
  readonly type?: 'button' | 'submit' | undefined
  readonly element?: ButtonElement<M> | undefined
}

export const buttonClass = (look: ButtonLookOptions) => {
  return button({
    variant: look.variant ?? 'secondary',
    size: look.size ?? 'md',
    iconOnly: look.iconOnly === true,
    full: look.full === true,
  })
}

const content = <M>(h: Html.H<M>, options: ButtonOptions<M> | (ButtonLookOptions & { readonly label: string })) => {
  return [options.icon ? Icon(h, options.icon) : null, options.iconOnly ? null : options.label]
}

export const ActionButton = <M>(h: Html.H<M>, options: ButtonOptions<M>) => {
  const element = (options.element ?? h.button).class(buttonClass(options)).attrs({
    ...(options.iconOnly ? { 'aria-label': options.label, 'title': options.label } : {}),
    ...(options.busy ? { 'aria-busy': 'true' } : {}),
  })
  return KitButton(h, {
    element,
    props: { disabled: options.disabled === true || options.busy === true, type: options.type ?? 'button' },
    ...(options.onPress === undefined ? {} : { onPress: options.onPress }),
  }).children(content(h, options))
}

export interface ToggleButtonOptions<M> extends ButtonLookOptions {
  readonly label: string
  readonly pressed: boolean
  readonly disabled?: boolean | undefined
  readonly onToggle: (pressed: boolean) => M
  readonly element?: ToggleElement<M> | undefined
}

export const ToggleButton = <M>(h: Html.H<M>, options: ToggleButtonOptions<M>) => {
  const element = (options.element ?? h.button)
    .class(buttonClass(options))
    .attrs(options.iconOnly ? { 'aria-label': options.label, 'title': options.label } : {})
  return Toggle(h, {
    element,
    props: { pressed: options.pressed, disabled: options.disabled === true },
    onToggle: ({ pressed }) => options.onToggle(pressed),
  }).children(content(h, options))
}

export const LinkButton = <M>(
  h: Html.H<M>,
  options: ButtonLookOptions & { readonly label: string; readonly href: string },
) => {
  return h.a
    .class(buttonClass(options))
    .attrs({ href: options.href, ...(options.iconOnly ? { 'aria-label': options.label, 'title': options.label } : {}) })
    .children(content(h, options))
}
