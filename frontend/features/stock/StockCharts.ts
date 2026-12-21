import { Html } from 'effect/ui/html'
import { Component, Mount } from 'effect/ui'
import { Effect, Schema, Stream } from 'effect'

import { monthLabel } from '../../lib/format.ts'
import { Span, Text } from '../../components/Text.ts'
import { DataTable } from '../../components/Table.ts'
import { chart } from '../../../styled-system/recipes/index.js'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { MovementYear, StockLevels, MonthlyMovements } from '../../../src/domain/stock.ts'

const Plot = Schema.Union([
  Schema.TaggedStruct('Levels', { levels: StockLevels }),
  Schema.TaggedStruct('Months', {
    months: Schema.Array(MonthlyMovements),
    threshold: Schema.Number,
    flows: Schema.Boolean,
  }),
])
export const DrawStock = Mount.make('stock/Draw', { args: { plot: Plot } }, (node: HTMLDivElement, _args, changes) => {
  return Effect.gen(function* () {
    const library = yield* Effect.promise(() => import('./plots.ts'))
    yield* Stream.runDrain(
      Stream.switchMap(changes, ({ plot }) => {
        return Stream.callback<never>(() => {
          return Effect.acquireRelease(
            Effect.sync(() => {
              return plot._tag === 'Levels'
                ? library.distribution(node, plot.levels)
                : library.timeline(node, plot.months, plot.threshold, plot.flows)
            }),
            container => Effect.sync(() => container.destroy()),
          )
        })
      }),
    )
    return Component.noop
  })
})

export const StockDistribution = <M>(h: Html.H<M>, levels: StockLevels) => {
  const total = levels.ok + levels.low + levels.out
  if (!total) return null
  return h.div.class(hstack({ gap: '4', flexWrap: 'wrap' })).children(
    h.div
      .class(chart().donut)
      .attr('aria-hidden', 'true')
      .onMount(DrawStock({ plot: { _tag: 'Levels', levels } })),
    h.div
      .class(stack({ gap: '1' }))
      .children(
        Text(h, { bold: true }).children(total === 1 ? '1 article' : 'Répartition des ' + total + ' articles'),
        Span(h, { tone: 'danger', numeric: true }).children(levels.out + ' en rupture'),
        Span(h, { tone: 'warning', numeric: true }).children(levels.low + ' en stock faible'),
        Span(h, { tone: 'success', numeric: true }).children(levels.ok + ' au-dessus du seuil'),
      ),
  )
}
export const StockTimeline = <M>(h: Html.H<M>, trend: typeof MovementYear.Type, threshold: number, flows: boolean) => {
  const { months } = trend
  const recorded = months.filter(month => month.stock !== null)
  if (!recorded.length) return Text(h).children('Aucun mois écoulé pour cette année.')
  return h.div.class(stack({ gap: '2', minWidth: '0' })).children(
    h.div.class(hstack({ gap: '3', flexWrap: 'wrap' })).children(
      flows ? Span(h, { tone: 'success', bold: true }).children('Entrées +' + trend.entries) : null,
      flows ? Span(h, { tone: 'danger', bold: true }).children('Sorties −' + trend.exits) : null,
      Span(h, { bold: true })
        .class(chart().info)
        .children(flows ? 'Écart d’inventaire ' + trend.adjustments : 'Stock mensuel'),
      flows ? null : Span(h, { tone: 'warning', bold: true }).children('Seuil actuel ' + threshold),
    ),
    h.div
      .class(chart().timeline)
      .attrs({
        'role': 'img',
        'aria-label': (flows ? 'Mouvements mensuels en ' : 'Stock et seuil actuel en ') + trend.year,
      })
      .onMount(DrawStock({ plot: { _tag: 'Months', months, threshold, flows } })),
    h.details.children(
      h.summary.children('Consulter les chiffres par mois'),
      DataTable(h, {
        label: 'Synthèse mensuelle du stock',
        rows: recorded,
        rowKey: row => row.month,
        columns: [
          { key: 'month', header: 'Mois', cell: row => monthLabel(row.month) },
          { key: 'entries', header: 'Entrées', cell: row => String(row.entries) },
          { key: 'exits', header: 'Sorties', cell: row => String(row.exits) },
          { key: 'adjustments', header: 'Écart', cell: row => String(row.adjustments) },
          { key: 'stock', header: 'Stock', cell: row => String(row.stock) },
        ],
      }),
    ),
  )
}
