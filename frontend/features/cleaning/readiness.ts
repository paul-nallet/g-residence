import type { Html } from 'effect/ui/html'

import { plural } from './status.ts'
import { CleanlinessToken } from './labels.ts'
import { dateLabel } from '../../lib/format.ts'
import { Badge } from '../../components/Token.ts'
import { ActionButton } from '../../components/Button.ts'
import { List, ListItem } from '../../components/List.ts'
import { Heading, Link, Text } from '../../components/Text.ts'
import { hstack, stack } from '../../../styled-system/patterns/index.js'
import { type CleaningReadiness, isReady, type ReadinessLot } from '../../../src/domain/cleaning.ts'

const lotName = (lot: ReadinessLot) => 'Lot ' + lot.number + (lot.building_name ? ' · ' + lot.building_name : '')

export interface ReadinessOptions<M> {
  readonly readiness: CleaningReadiness
  readonly plan?: ((lotIds: ReadonlyArray<string>) => M) | undefined
}

const readinessItem = <M>(h: Html.H<M>, key: string, lot: ReadinessLot, plan: ReadinessOptions<M>['plan']) => {
  const task = lot.task
  const planned = task?.status === 'planned'
  const href = task && (planned || !isReady(lot)) ? '#cleaning/' + task.id : '#lots/' + lot.lot_id
  return ListItem(h, {
    key,
    label: Link(h, href, [lotName(lot)]),
    description: [
      lot.arrival ? 'Arrivée le ' + dateLabel(lot.arrival) : 'Aucune arrivée prévue',
      planned ? 'Ménage prévu le ' + dateLabel(task.day) + ' · ' + task.agent_name : '',
    ]
      .filter(Boolean)
      .join(' · '),
    end: [
      CleanlinessToken(h, lot.cleanliness),
      !planned && !isReady(lot) && plan
        ? ActionButton(h, { label: 'Planifier', size: 'sm', onPress: plan([lot.lot_id]) }).attr(
            'aria-label',
            'Planifier ' + lotName(lot),
          )
        : null,
    ],
  })
}

export const ReadinessPanel = <M>(h: Html.H<M>, options: ReadinessOptions<M>) => {
  const { readiness, plan } = options
  const unplanned = readiness.to_prepare.filter(lot => lot.task?.status !== 'planned')
  const notReady = readiness.arrivals.filter(lot => !isReady(lot)).length
  const { counts } = readiness
  return h.div.class(stack({ gap: '4' })).children(
    Text(h, { tone: 'muted' }).children(
      [
        plural(counts.dirty, 'lot sale', 'lots sales'),
        plural(counts.clean, 'propre', 'propres'),
        plural(counts.inspected, 'contrôlé', 'contrôlés'),
        counts.out_of_service ? counts.out_of_service + ' hors service' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    ),
    h.div.class(stack({ gap: '2' })).children(
      h.div
        .class(hstack({ gap: '2' }))
        .children(
          Heading(h, 3).children('Entrées du jour et du lendemain'),
          notReady ? Badge(h, notReady + ' non prêt' + (notReady > 1 ? 's' : ''), 'error') : null,
        ),
      List(h, {
        dividers: true,
        label: 'Entrées du jour et du lendemain',
        children: readiness.arrivals.length
          ? readiness.arrivals.map(lot => readinessItem(h, lot.lot_id + (lot.arrival ?? ''), lot, plan))
          : [ListItem(h, { key: 'empty', label: 'Aucune entrée prévue.' })],
      }),
    ),
    h.div.class(stack({ gap: '2' })).children(
      h.div.class(hstack({ gap: '2', justifyContent: 'space-between', flexWrap: 'wrap' })).children(
        h.div
          .class(hstack({ gap: '2' }))
          .children(
            Heading(h, 3).children('Lots libres à préparer'),
            unplanned.length ? Badge(h, unplanned.length, 'warning') : null,
          ),
        plan && unplanned.length > 1
          ? ActionButton(h, {
              label: 'Planifier les ' + unplanned.length + ' lots',
              size: 'sm',
              onPress: plan(unplanned.map(lot => lot.lot_id)),
            })
          : null,
      ),
      List(h, {
        dividers: true,
        label: 'Lots libres à préparer',
        children: readiness.to_prepare.length
          ? readiness.to_prepare.map(lot => readinessItem(h, lot.lot_id, lot, plan))
          : [ListItem(h, { key: 'empty', label: 'Tous les lots libres sont propres.' })],
      }),
    ),
  )
}
