import type { View } from 'effect/ui'
import type { Html } from 'effect/ui/html'
import { ChevronLeft, ChevronRight } from 'lucide'

import { ActionButton } from './Button.ts'
import { pagination, table } from '../../styled-system/recipes/index.js'

export type Cell<M> = View.Content<M> | string | null | false

export interface Column<Row, M> {
  readonly key: string
  readonly header: string
  readonly align?: 'start' | 'end' | undefined
  readonly nowrap?: boolean | undefined
  readonly hidden?: boolean | undefined
  readonly cell: (row: Row) => Cell<M> | ReadonlyArray<Cell<M>>
}

export interface TableOptions<Row, M> {
  readonly label: string
  readonly rows: ReadonlyArray<Row>
  readonly rowKey: (row: Row) => string
  readonly columns: ReadonlyArray<Column<Row, M>>
  readonly onRowPress?: ((row: Row) => M) | undefined
  readonly expanded?: ((row: Row) => ReadonlyArray<Cell<M>> | null) | undefined
}

const cellAttrs = <Row, M>(column: Column<Row, M>) => {
  return {
    ...(column.align === 'end' ? { 'data-align': 'end' } : {}),
    ...(column.nowrap ? { 'data-nowrap': '' } : {}),
  }
}

const bodyCellAttrs = <Row, M>(column: Column<Row, M>, index: number) => {
  return {
    ...cellAttrs(column),
    'data-label': column.header,
    ...(index === 0 ? { 'data-primary': '' } : {}),
    ...(column.key === 'actions' ? { 'data-actions': '' } : {}),
  }
}

export const DataTable = <Row, M>(h: Html.H<M>, options: TableOptions<Row, M>) => {
  const parts = table()
  const columns = options.columns.filter(column => !column.hidden)
  return h.div.class(parts.scroller).children(
    h.table.class(parts.table).children(
      h.caption.class(parts.caption).children(options.label),
      h.thead.class(parts.head).children(
        h.tr.class(parts.row).children(
          columns.map(column => {
            return h.th
              .key(column.key)
              .class(parts.headerCell)
              .attrs({ scope: 'col', ...cellAttrs(column) })
              .children(column.header)
          }),
        ),
      ),
      h.tbody.children(
        options.rows.flatMap(row => {
          const key = options.rowKey(row)
          const press = options.onRowPress?.(row)
          const extra = options.expanded?.(row) ?? null
          const base = h.tr
            .key(key)
            .class(parts.row)
            .attrs({
              ...(press === undefined ? {} : { 'data-clickable': '' }),
              ...(extra ? { 'data-expanded-row': '' } : {}),
            })
          const main = (press === undefined ? base : base.on('click', press)).children(
            columns.map((column, index) => {
              return h.td
                .key(column.key)
                .class(parts.cell)
                .attrs(bodyCellAttrs(column, index))
                .children(column.cell(row))
            }),
          )
          return extra
            ? [
                main,
                h.tr
                  .key(key + ':detail')
                  .class(parts.row)
                  .children(
                    h.td
                      .class(parts.cell)
                      .attrs({ 'colspan': String(columns.length), 'data-detail': '' })
                      .children(extra),
                  ),
              ]
            : [main]
        }),
      ),
    ),
  )
}

export interface PaginationOptions<M> {
  readonly label: string
  readonly page: number
  readonly total: number
  readonly pageSize: number
  readonly onPage: (page: number) => M
}

export const Pagination = <M>(h: Html.H<M>, options: PaginationOptions<M>) => {
  const parts = pagination()
  const pages = Math.max(1, Math.ceil(options.total / options.pageSize))
  if (options.total <= options.pageSize && options.page === 1) return null
  const first = (options.page - 1) * options.pageSize + 1,
    last = Math.min(options.total, options.page * options.pageSize)
  return h.nav
    .class(parts.root)
    .attr('aria-label', options.label)
    .children(
      h.span.class(parts.summary).children(`${first}–${last} sur ${options.total}`),
      h.div.class(parts.pages).children(
        ActionButton(h, {
          label: 'Page précédente',
          icon: ChevronLeft,
          iconOnly: true,
          variant: 'ghost',
          disabled: options.page <= 1,
          onPress: options.onPage(options.page - 1),
        }),
        h.span.class(parts.summary).attr('aria-live', 'polite').children(`Page ${options.page} / ${pages}`),
        ActionButton(h, {
          label: 'Page suivante',
          icon: ChevronRight,
          iconOnly: true,
          variant: 'ghost',
          disabled: options.page >= pages,
          onPress: options.onPage(options.page + 1),
        }),
      ),
    )
}
