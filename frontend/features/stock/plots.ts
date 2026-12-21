import { Axis } from '@unovis/ts/components/axis'
import { Line } from '@unovis/ts/components/line'
import { CurveType } from '@unovis/ts/types/curve'
import { Donut } from '@unovis/ts/components/donut'
import { Scatter } from '@unovis/ts/components/scatter'
import { Crosshair } from '@unovis/ts/components/crosshair'
import { StackedBar } from '@unovis/ts/components/stacked-bar'
import { XYContainer } from '@unovis/ts/containers/xy-container'
import { SingleContainer } from '@unovis/ts/containers/single-container'

import { token } from '../../../styled-system/tokens/index.js'
import { compactLabel, monthLabel, monthYearLabel } from '../../lib/format.ts'
import type { MonthlyMovements, StockLevels } from '../../../src/domain/stock.ts'

const good = token.var('colors.success')
const caution = token.var('colors.warning')
const danger = token.var('colors.danger')
const info = token.var('colors.info')

export const distribution = (node: HTMLDivElement, levels: StockLevels) => {
  const data = [levels.out, levels.low, levels.ok]
  const component = new Donut<number>({
    value: value => value,
    color: [danger, caution, good],
    padAngle: 0.03,
    centralLabel: String(levels.out + levels.low + levels.ok),
    sortFunction: () => 0,
  })
  return new SingleContainer(node, { component, duration: 0 }, data)
}

const x = (month: MonthlyMovements) => Number(month.month.slice(-2))
const balance = (month: MonthlyMovements) => month.stock ?? Number.NaN
const entries = (month: MonthlyMovements) => month.entries
const exits = (month: MonthlyMovements) => -month.exits
const counts = (month: MonthlyMovements) => month.adjustments

export const timeline = (
  node: HTMLDivElement,
  months: readonly MonthlyMovements[],
  threshold: number,
  flows: boolean,
) => {
  const data = months.filter(month => month.stock !== null)
  const components = flows
    ? [
        new StackedBar<MonthlyMovements>({
          x,
          y: [entries, exits, counts],
          color: [good, danger, info],
          barPadding: 0.3,
          dataStep: 1,
        }),
      ]
    : [
        new Line<MonthlyMovements>({ x, y: () => threshold, color: caution }),
        new Line<MonthlyMovements>({ x, y: balance, color: info, curveType: CurveType.Linear }),
        new Scatter<MonthlyMovements>({ x, y: balance, color: info }),
      ]
  const crosshair = new Crosshair<MonthlyMovements>({
    x,
    y: flows ? [entries, exits, counts] : [balance],
    color: flows ? [good, danger, info] : [info],
    template: month => {
      return (
        monthYearLabel(month.month) +
        (flows
          ? ' · Entrées ' + month.entries + ' · Sorties ' + month.exits + ' · Écart ' + month.adjustments
          : ' · Stock ' + month.stock + ' · Seuil actuel ' + threshold)
      )
    },
  })
  return new XYContainer<MonthlyMovements>(
    node,
    {
      components,
      crosshair,
      duration: 0,
      xDomain: [0.5, 12.5],
      yDomainMinConstraint: [undefined, 0],
      yDomainMaxConstraint: [1, undefined],
      xAxis: new Axis({
        type: 'x',
        gridLine: false,
        tickTextAdaptiveSets: true,
        tickTextHideOverlapping: true,
        tickValues: months.map(x).filter(month => month % 2 === 1),
        tickFormat: tick => monthLabel(months[Number(tick) - 1]?.month ?? '', 'short'),
      }),
      yAxis: new Axis({
        type: 'y',
        numTicks: 4,
        tickFormat: tick => (Number.isInteger(tick) ? compactLabel(Number(tick)) : ''),
      }),
    },
    data,
  )
}
