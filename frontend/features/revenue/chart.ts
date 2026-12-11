import type { Html } from 'effect/ui/html'

import { Chart } from '../../components/Chart.ts'
import { compactEuroLabel, monthLabel } from '../../lib/format.ts'

const lastElapsedMonth = (year: number, today: string) => {
  const currentYear = Number(today.slice(0, 4))
  if (year === currentYear) return Number(today.slice(5, 7)) - 1
  return year < currentYear ? 11 : -1
}

export interface RevenueChartOptions {
  readonly year: number
  readonly months: ReadonlyArray<number | null>
  readonly today: string
}

export const RevenueChart = <M>(h: Html.H<M>, options: RevenueChartOptions) => {
  const { year, months, today } = options
  const last = Math.max(
    months.findLastIndex(value => value !== null),
    lastElapsedMonth(year, today),
  )
  let sum = 0
  const cumulative = months.map((value, index) => {
    sum += value ?? 0
    return index <= last ? sum : null
  })
  return Chart(h, {
    label: `Chiffre d’affaires HT ${year} par mois et cumul annuel`,
    categories: months.map((_, index) => monthLabel(`${year}-${String(index + 1).padStart(2, '0')}`, 'short')),
    series: [
      { name: 'CA du mois HT', kind: 'bar', values: months },
      { name: 'Cumul annuel HT', kind: 'line', axis: 'right', tone: 1, values: cumulative },
    ],
    format: compactEuroLabel,
    formatRight: compactEuroLabel,
  })
}
