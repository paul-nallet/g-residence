import type { View } from 'effect/ui'
import { GripVertical } from 'lucide'
import type { Html } from 'effect/ui/html'
import { SortableGroup } from 'effect/ui/kit'

import { Icon } from './Icon.ts'
import { board } from '../../styled-system/recipes/index.js'

export interface BoardCardOptions<M> {
  readonly id: string
  readonly label: string
  readonly content: View.Children<M>
}

export interface BoardColumnOptions<M> {
  readonly id: string
  readonly title: string
  readonly count?: View.Content<M> | null | undefined
  readonly cards: ReadonlyArray<BoardCardOptions<M>>
  readonly body?: View.Children<M> | undefined
  readonly footer?: View.Children<M> | undefined
}

export interface BoardOptions<M> {
  readonly key: string
  readonly label: string
  readonly columns: ReadonlyArray<BoardColumnOptions<M>>
  readonly disabled?: boolean | undefined
  readonly onMove: (move: { readonly id: string; readonly from: string; readonly to: string }) => M | undefined
}

const announcementLabels = {
  PickedUp: 'saisi',
  Moved: 'déplacé',
  Dropped: 'déposé',
  Cancelled: 'déplacement annulé',
} as const

export const Board = <M>(h: Html.H<M>, options: BoardOptions<M>) => {
  const parts = board()
  const labelOf = (id: string) => {
    for (const column of options.columns) {
      const card = column.cards.find(item => item.id === id)
      if (card) return card.label
    }
    return ''
  }
  const titleOf = (id: string) => options.columns.find(column => column.id === id)?.title ?? id
  return SortableGroup(h, {
    key: options.key,
    props: {
      lists: options.columns.map(column => ({ id: column.id, items: column.cards.map(card => card.id) })),
      disabled: options.disabled === true,
    },
    onEmit: ({ id, from, to }) => options.onMove({ id, from: from.list, to: to.list }),
    view: sortable => {
      const { announcement } = sortable
      return sortable.root(h.div.class(parts.root).attr('aria-label', options.label)).children(
        options.columns.map(column => {
          return h.section
            .key(column.id)
            .class(parts.column)
            .children(
              h.div.class(parts.header).children(h.h2.class(parts.title).children(column.title), column.count ?? null),
              column.body ?? null,
              sortable
                .list({ element: h.ul.class(parts.list).attr('aria-label', column.title), id: column.id })
                .children(
                  column.cards.map(card => {
                    return sortable.item({ element: h.li.class(parts.item), id: card.id }).children(
                      sortable
                        .handle({ element: h.button.class(parts.handle), id: card.id })
                        .attrs({ 'aria-label': 'Déplacer ' + card.label, 'title': 'Déplacer ' + card.label })
                        .children(Icon(h, GripVertical)),
                      h.div.class(parts.body).children(card.content),
                    )
                  }),
                ),
              column.footer ? h.div.class(parts.footer).children(column.footer) : null,
            )
        }),
        sortable.preview(h.div.class(parts.preview))?.children(labelOf(sortable.moving?.id ?? '')) ?? null,
        sortable
          .status(h.div.class(parts.status))
          .children(
            announcement === undefined
              ? ''
              : `${labelOf(announcement.id)}, ${announcementLabels[announcement._tag]}, ${titleOf(announcement.list)}, ` +
                  `${announcement.position} sur ${announcement.count}`,
          ),
      )
    },
  })
}
