import type { Html } from 'effect/ui/html'

import { chart } from '../../styled-system/recipes/index.js'

export interface ChartSeriesOptions {
  readonly name: string
  readonly kind: 'bar' | 'line' | 'area'
  readonly values: ReadonlyArray<number | null>
  readonly axis?: 'left' | 'right' | undefined
  readonly tone?: 0 | 1 | 2 | undefined
}

export interface ChartOptions {
  readonly label: string
  readonly categories: ReadonlyArray<string>
  readonly series: ReadonlyArray<ChartSeriesOptions>
  readonly format: (value: number) => string
  readonly formatRight?: ((value: number) => string) | undefined
  readonly height?: number | undefined
  readonly stacked?: boolean | undefined
}

const width = 640

const niceStep = (span: number) => {
  const raw = span / 4
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = [1, 2, 2.5, 5, 10].find(candidate => candidate >= scaled) ?? 10
  return nice * power
}

const domainOf = (values: ReadonlyArray<number>) => {
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  if (min === max) return { min: 0, max: 1, step: 0.25 }
  const step = niceStep(max - min)
  return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step }
}

const stackedValues = (series: ReadonlyArray<ChartSeriesOptions>, count: number) => {
  return Array.from({ length: count }, (_, index) => {
    const values = series.map(item => item.values[index] ?? 0)
    return [
      values.filter(value => value > 0).reduce((a, b) => a + b, 0),
      values.filter(value => value < 0).reduce((a, b) => a + b, 0),
    ]
  }).flat()
}

const ticks = (domain: { min: number; max: number; step: number }) => {
  const out: number[] = []
  for (let value = domain.min; value <= domain.max + domain.step / 2; value += domain.step) out.push(value)
  return out
}

export const Chart = <M>(h: Html.H<M>, options: ChartOptions) => {
  const parts = chart()
  const height = options.height ?? 260
  const count = options.categories.length
  const left = options.series.filter(series => series.axis !== 'right')
  const right = options.series.filter(series => series.axis === 'right')
  const bars = left.filter(series => series.kind === 'bar')
  const leftValues = options.stacked
    ? [...stackedValues(bars, count), ...left.filter(series => series.kind !== 'bar').flatMap(series => series.values)]
    : left.flatMap(series => series.values)
  const leftDomain = domainOf(leftValues.filter((value): value is number => value !== null))
  const rightDomain = domainOf(
    right.flatMap(series => series.values).filter((value): value is number => value !== null),
  )
  const margin = { top: 12, bottom: 28, left: 56, right: right.length ? 56 : 8 }
  const plotWidth = width - margin.left - margin.right,
    plotHeight = height - margin.top - margin.bottom
  const band = plotWidth / Math.max(1, count)
  const x = (index: number) => margin.left + band * index + band / 2
  const yOf = (domain: { min: number; max: number }) => {
    return (value: number) => {
      return margin.top + plotHeight - ((value - domain.min) / (domain.max - domain.min)) * plotHeight
    }
  }
  const yLeft = yOf(leftDomain),
    yRight = yOf(rightDomain)
  const barWidth = Math.min(40, (band * 0.7) / (options.stacked ? 1 : Math.max(1, bars.length)))
  const barNodes = bars.flatMap((series, seriesIndex) => {
    return series.values.flatMap((value, index) => {
      if (value === null || value === 0) return []
      let base = 0
      if (options.stacked) {
        for (const previous of bars.slice(0, seriesIndex)) {
          const other = previous.values[index] ?? 0
          if (Math.sign(other) === Math.sign(value)) base += other
        }
      }
      const offset = options.stacked ? -barWidth / 2 : (seriesIndex - bars.length / 2) * barWidth
      const top = yLeft(Math.max(base, base + value)),
        bottom = yLeft(Math.min(base, base + value))
      return [
        h.rect
          .key(`${series.name}:${index}`)
          .class(parts.bar)
          .attrs({
            'x': String(x(index) + offset),
            'y': String(top),
            'width': String(barWidth),
            'height': String(Math.max(1, bottom - top)),
            'rx': '2',
            'data-series': String(series.tone ?? seriesIndex),
          }),
      ]
    })
  })
  const curve = (series: ChartSeriesOptions, seriesIndex: number) => {
    const y = series.axis === 'right' ? yRight : yLeft
    const points = series.values.flatMap((value, index) => (value === null ? [] : [[x(index), y(value)] as const]))
    if (!points.length) return []
    const path = points.map(([px, py], index) => `${index ? 'L' : 'M'}${px},${py}`).join(' ')
    const tone = String(series.tone ?? seriesIndex)
    const area =
      series.kind === 'area'
        ? [
            h.path
              .key(series.name + ':area')
              .class(parts.bar)
              .attrs({
                'd': `${path} L${points.at(-1)?.[0]},${y(0)} L${points[0]?.[0]},${y(0)} Z`,
                'data-series': tone,
                'fill-opacity': '0.15',
              }),
          ]
        : []
    return [...area, h.path.key(series.name).class(parts.line).attrs({ 'd': path, 'data-series': tone })]
  }
  const curves = options.series.filter(series => series.kind !== 'bar').flatMap(curve)
  const formatRight = options.formatRight ?? options.format
  return h.figure.class(parts.root).children(
    h.svg
      .class(parts.svg)
      .attrs({ 'viewBox': `0 0 ${width} ${height}`, 'role': 'img', 'aria-label': options.label })
      .children(
        ticks(leftDomain).map(value => {
          return h.g.key('l' + value).children(
            h.line.class(parts.grid).attrs({
              x1: String(margin.left),
              x2: String(width - margin.right),
              y1: String(yLeft(value)),
              y2: String(yLeft(value)),
            }),
            h.svgText
              .class(parts.label)
              .attrs({ 'x': String(margin.left - 6), 'y': String(yLeft(value) + 4), 'text-anchor': 'end' })
              .children(options.format(value)),
          )
        }),
        right.length
          ? ticks(rightDomain).map(value => {
              return h.svgText
                .key('r' + value)
                .class(parts.label)
                .attrs({ x: String(width - margin.right + 6), y: String(yRight(value) + 4) })
                .children(formatRight(value))
            })
          : [],
        options.categories.map((category, index) => {
          return h.svgText
            .key('c' + index)
            .class(parts.label)
            .attrs({ 'x': String(x(index)), 'y': String(height - 8), 'text-anchor': 'middle' })
            .children(category)
        }),
        barNodes,
        curves,
      ),
    options.series.length > 1
      ? h.figcaption.class(parts.legend).children(
          options.series.map((series, index) => {
            return h.span
              .key(series.name)
              .children(h.span.class(parts.swatch).attr('data-series', String(series.tone ?? index)), series.name)
          }),
        )
      : null,
  )
}
