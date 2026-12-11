import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'
import { AlertDialog, Dialog, Form } from 'effect/ui/kit'

import { Banner } from './Feedback.ts'
import { ActionButton } from './Button.ts'
import { dialog } from '../../styled-system/recipes/index.js'

export interface EditorDialogOptions<M, C extends View.Children<M>> {
  readonly key?: string | undefined
  readonly open: boolean
  readonly title: string
  readonly description?: string | undefined
  readonly submitLabel: string
  readonly cancelLabel?: string | undefined
  readonly busy?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly danger?: boolean | undefined
  readonly wide?: boolean | undefined
  readonly alert?: boolean | undefined
  readonly error?: string | undefined
  readonly onClose: M
  readonly onSubmit: M
  readonly children: C
}

export const EditorDialog = <M, C extends View.Children<M>>(h: Html.H<M>, options: EditorDialogOptions<M, C>) => {
  const parts = dialog({ wide: options.wide === true })
  return ((options.alert ?? options.danger) ? AlertDialog : Dialog)(h, {
    ...(options.key === undefined ? {} : { key: options.key }),
    props: { open: options.open },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => (options.busy ? undefined : options.onClose),
      Settled: () => undefined,
    },
    view: d => {
      return h.div.class(parts.root).children(
        d.portal(h.div)?.children(
          d.backdrop(h.div.class(parts.backdrop)),
          d.viewport(h.div.class(parts.viewport)).children(
            d.popup(h.div.class(parts.popup)).children(
              Form(h, {
                onEmit: () => (options.busy || options.disabled ? undefined : options.onSubmit),
                view: form => {
                  return form.root(h.form.class(parts.form).attr('novalidate', '')).children(
                    h.div
                      .class(parts.header)
                      .children(
                        h.div(
                          d.title(h.h2.class(parts.title)).children(options.title),
                          options.description
                            ? d.description(h.p.class(parts.description)).children(options.description)
                            : null,
                        ),
                      ),
                    h.div
                      .class(parts.body)
                      .children(options.children, options.error ? Banner(h, 'error', options.error) : null),
                    h.div.class(parts.footer).children(
                      ActionButton(h, {
                        label: options.cancelLabel ?? 'Annuler',
                        element: d.close(h.button),
                        disabled: options.busy === true,
                      }),
                      ActionButton(h, {
                        label: options.submitLabel,
                        variant: options.danger ? 'danger' : 'primary',
                        type: 'submit',
                        busy: options.busy === true,
                        disabled: options.disabled === true,
                      }),
                    ),
                  )
                },
              }),
            ),
          ),
        ) ?? null,
      )
    },
  })
}

export const ConfirmDialog = <M>(
  h: Html.H<M>,
  options: Omit<EditorDialogOptions<M, []>, 'children'> & { readonly message?: string | undefined },
) => {
  return EditorDialog(h, {
    ...options,
    alert: true,
    ...(options.message ? { description: options.message } : {}),
    children: [],
  })
}
