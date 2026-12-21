import type { Html } from 'effect/ui/html'

import { workHref } from './shared.ts'
import { Card } from '../../components/Card.ts'
import { dateLabel } from '../../lib/format.ts'
import { Link, Text } from '../../components/Text.ts'
import { List, ListItem } from '../../components/List.ts'
import { PriorityToken, plural } from '../cleaning/status.ts'
import type { LotIssues } from '../../../src/domain/technical.ts'

export const LotIssuesCard = <M>(h: Html.H<M>, { lot, items, total }: LotIssues) => {
  const href = '#technical/signalements?lot=' + encodeURIComponent(lot.id)
  return Card(h, {
    title: 'Signalements ouverts · Lot ' + lot.number,
    description: total > items.length ? `${items.length} sur ${total}, par ordre de priorité` : undefined,
    children: [
      total
        ? List(h, {
            label: 'Signalements ouverts',
            dividers: true,
            children: items.map(issue => {
              return ListItem(h, {
                key: issue.id,
                dividers: true,
                label: issue.title,
                description:
                  dateLabel(issue.reported_on) +
                  ' · ' +
                  (issue.work_id ? 'Travaux · ' + (issue.work_title ?? 'Ouvrir le chantier') : 'Sans travaux associés'),
                href: issue.work_id ? workHref(issue.work_id) : href,
                end: [PriorityToken(h, issue.priority)],
              })
            }),
          })
        : Text(h, { tone: 'muted' }).children('Aucun signalement ouvert pour ce lot.'),
      Link(h, href, [
        total
          ? 'Voir ' + plural(total, 'signalement ouvert', 'signalements ouverts')
          : 'Accéder aux signalements du lot',
      ]),
    ],
  })
}
