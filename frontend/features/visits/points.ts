import { Schema } from 'effect'
import type { Html } from 'effect/ui/html'

import { Heading } from '../../components/Text.ts'
import { ActionButton } from '../../components/Button.ts'
import { type Tone, Token } from '../../components/Token.ts'
import { SelectField, TextField } from '../../components/Fields.ts'
import { grid, hstack, stack } from '../../../styled-system/patterns/index.js'
import {
  frequencyLabels,
  pointStateLabels,
  type VisitFrequency,
  type VisitPointState,
} from '../../../src/domain/visits.ts'

export const MAX_POINTS = 50

export const Point = Schema.Struct({
  zone: Schema.String,
  label: Schema.String,
  location: Schema.NullOr(Schema.String),
})
export type Point = typeof Point.Type
export const PointField = Schema.Literals(['zone', 'label'])
export type PointField = typeof PointField.Type

export const startingPoints: ReadonlyArray<Point> = [
  { zone: 'Hall et accès', label: 'État des portes et accès', location: null },
  { zone: 'Hall et accès', label: 'Éclairage des communs', location: null },
  { zone: 'Circulations', label: 'État des sols et murs', location: null },
  { zone: 'Circulations', label: 'Encombrement des circulations', location: null },
  { zone: 'Locaux communs', label: 'Traces de fuite ou d’humidité', location: null },
  { zone: 'Locaux communs', label: 'Dégradations visibles', location: null },
]

export const frequencyOptions = Object.entries(frequencyLabels).map(([value, label]) => {
  return { value: value as VisitFrequency, label }
})

export const visitHref = (id: string) => '#visits/' + id

export const patchPoint = (points: ReadonlyArray<Point>, index: number, patch: Partial<Point>) => {
  return points.map((point, i) => (i === index ? { ...point, ...patch } : point))
}
export const removePoint = (points: ReadonlyArray<Point>, index: number) => points.filter((_, i) => i !== index)
export const addPoint = (points: ReadonlyArray<Point>) => {
  return [...points, { zone: points.at(-1)?.zone ?? '', label: '', location: null }]
}
export const raisePoint = (points: ReadonlyArray<Point>, index: number) => {
  const previous = points[index - 1]
  const current = points[index]
  if (!previous || !current) return points
  return points.map((point, i) => {
    if (i === index - 1) return current
    return i === index ? previous : point
  })
}
export const pointsValid = (points: ReadonlyArray<Point>) => {
  return points.length > 0 && points.every(point => point.zone.trim() && point.label.trim())
}

const pointTones: Partial<Record<VisitPointState, Tone>> = { issue: 'orange', ok: 'green' }
export const PointStateToken = <M>(h: Html.H<M>, state: VisitPointState) => {
  return Token(h, pointStateLabels[state], pointTones[state] ?? 'neutral')
}

export interface PointsFieldsOptions<M> {
  readonly points: ReadonlyArray<Point>
  readonly verb: string
  readonly locations?: ReadonlyArray<{ readonly value: string; readonly label: string }> | undefined
  readonly onUpdate: (index: number, field: PointField, value: string) => M
  readonly onLocation?: ((index: number, location: string) => M) | undefined
  readonly onRaise?: ((index: number) => M) | undefined
  readonly onRemove: (index: number) => M
}

export const PointsFields = <M>(h: Html.H<M>, options: PointsFieldsOptions<M>) => {
  const { locations, onLocation, onRaise } = options
  return options.points.map((point, index) => {
    const n = index + 1
    return h.div
      .key('point:' + index)
      .class(stack({ gap: '3', paddingBottom: '4', borderBottomWidth: '1px', borderColor: 'border' }))
      .children(
        Heading(h, 3).children('Point ' + n),
        h.div.class(grid({ gap: '3', columns: { base: 1, md: 2 } })).children(
          TextField(h, {
            key: 'zone:' + index,
            label: 'Zone du point ' + n,
            value: point.zone,
            required: true,
            onUpdate: value => options.onUpdate(index, 'zone', value),
          }),
          TextField(h, {
            key: 'label:' + index,
            label: 'Point ' + n + ' ' + options.verb,
            value: point.label,
            required: true,
            onUpdate: value => options.onUpdate(index, 'label', value),
          }),
        ),
        locations && onLocation
          ? SelectField(h, {
              key: 'location:' + index,
              label: 'Lieu du point ' + n,
              value: point.location ?? '',
              placeholder: 'Communs · zone précisée dans le constat',
              options: locations,
              onUpdate: value => onLocation(index, value),
            })
          : null,
        h.div.class(hstack({ gap: '2', flexWrap: 'wrap' })).children(
          onRaise
            ? ActionButton(h, {
                label: 'Monter le point ' + n,
                size: 'sm',
                disabled: index === 0,
                onPress: onRaise(index),
              })
            : null,
          ActionButton(h, {
            label: 'Retirer le point ' + n,
            size: 'sm',
            variant: 'ghost',
            onPress: options.onRemove(index),
          }),
        ),
      )
  })
}
