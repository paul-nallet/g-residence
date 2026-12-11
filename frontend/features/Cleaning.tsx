import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { Badge } from '@astryxdesign/core/Badge'
import { Token } from '@astryxdesign/core/Token'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Popover } from '@astryxdesign/core/Popover'
import { Toolbar } from '@astryxdesign/core/Toolbar'
import { Tooltip } from '@astryxdesign/core/Tooltip'
import { MoreMenu } from '@astryxdesign/core/MoreMenu'
import { Selector } from '@astryxdesign/core/Selector'
import { TextArea } from '@astryxdesign/core/TextArea'
import { List, ListItem } from '@astryxdesign/core/List'
import { TextInput } from '@astryxdesign/core/TextInput'
import { IconButton } from '@astryxdesign/core/IconButton'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { MultiSelector } from '@astryxdesign/core/MultiSelector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { type ClipboardEvent, useCallback, useEffect, useRef, useState } from 'react'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import {
  Table,
  type TablePlugin,
  TableSelectionToolbar,
  pixel,
  proportional,
  useTableSelection,
} from '@astryxdesign/core/Table'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  MessageSquareText,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'

import { call } from '../lib/api.ts'
import { rowLink } from '../lib/rowLink.ts'
import { useMobile } from '../lib/useMobile.ts'
import { PageLayout } from '../app/PageLayout.tsx'
import { useHashParam } from '../lib/hashParams.ts'
import type { Me } from '../../src/domain/accounts.ts'
import { useMutation, useQuery } from '../lib/data.ts'
import { readinessCount, taskTarget } from './cleaning/status.ts'
import { addDays, monday, today } from '../../src/domain/rules.ts'
import { useCleaningDay, useOutbox } from '../lib/cleaningOffline.ts'
import { type Priority, priorityLabels } from '../../src/domain/priority.ts'
import { PriorityField, PriorityFilter, PriorityToken, type PriorityFilterValue } from './priority.tsx'
import { DateField, dateLabel, Editor, Feedback, Loading, PeriodNav, roleLabels, StateToken } from './shared.tsx'
import {
  ArrivalToken,
  CleaningTypeToken,
  cleaningTypeOptions,
  cleanlinessLabels,
  OfflineStatus,
  ReadinessPanel,
} from './readiness.tsx'
import {
  type CleaningItemKind,
  type CleaningOptions,
  type CleaningReviewFilter,
  type CleaningTask,
  CleaningType,
  isoWeekday,
  templateFor,
} from '../../src/domain/cleaning.ts'

const kinds = ['task', 'check'] as const
const wrapped = (text: string | undefined, color?: 'secondary') => {
  return text && <Text {...(color ? { color } : {})}>{text}</Text>
}

function FoldButton({ label, open, toggle }: { label: string; open: boolean; toggle: () => void }) {
  const mobile = useMobile()
  return (
    <IconButton
      label={(open ? 'Replier : ' : 'Déplier : ') + label}
      icon={<Icon icon={open ? ChevronsDownUp : ChevronsUpDown} />}
      variant="ghost"
      size={mobile ? 'lg' : 'sm'}
      aria-expanded={open}
      onClick={toggle}
    />
  )
}

function TextItem({ label, description }: { label: string; description?: string | undefined }) {
  return <ListItem label={wrapped(label)} description={wrapped(description, 'secondary')} />
}

const openTask = rowLink<CleaningTask>(task => '#cleaning/' + task.id)

const kindTitles: Record<CleaningItemKind, string> = { task: 'À faire', check: 'À vérifier' }
const examples: Record<CleaningItemKind, string> = { task: 'Aspirer les sols', check: 'Ampoules fonctionnelles' }
const dayLabel = (date: string) => {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(date),
  )
}
const timeLabel = (instant: string) => {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(instant))
}
const lotLabel = (lot: { number: string; building_name: string }) => {
  return 'Lot ' + lot.number + (lot.building_name ? ' · ' + lot.building_name : '')
}
const taskLot = taskTarget
const shortTarget = (task: CleaningTask) => (task.lot_id ? 'Lot ' + task.lot_number : task.place_name)
const plural = (count: number, one: string, many: string) => count + ' ' + (count > 1 ? many : one)
const loadOptions = () => call(client => client.cleaning.options())

const agentKey = 'cleaning-agent'
const rememberedAgent = () => {
  try {
    return localStorage.getItem(agentKey) ?? ''
  } catch {
    return ''
  }
}
const rememberAgent = (id: string) => {
  try {
    localStorage.setItem(agentKey, id)
  } catch {
    return
  }
}
const defaultAgent = (agents: CleaningOptions['agents'], ...preferred: string[]) => {
  const cleaners = agents.filter(agent => agent.role === 'cleaner')
  return preferred.find(id => cleaners.some(agent => agent.id === id)) ?? cleaners[0]?.id ?? ''
}

const agentOption = (agent: CleaningOptions['agents'][number]) => {
  return {
    value: agent.id,
    label: agent.name,
    description: roleLabels[agent.role],
  }
}
interface AgentFieldProps {
  agents: CleaningOptions['agents']
  value: string
  onChange: (value: string) => void
}

function AgentField({ agents, value, onChange }: AgentFieldProps) {
  const cleaners = agents.filter(agent => agent.role === 'cleaner'),
    others = agents.filter(agent => agent.role !== 'cleaner')
  return (
    <VStack gap={2}>
      <Selector
        label="Agent"
        value={value}
        onChange={onChange}
        placeholder="Choisir un agent"
        presentation="adaptive"
        options={[
          ...(cleaners.length
            ? [{ type: 'section' as const, title: 'Agents de ménage', options: cleaners.map(agentOption) }]
            : []),
          ...(others.length
            ? [{ type: 'section' as const, title: 'Autres membres', options: others.map(agentOption) }]
            : []),
        ]}
      />
      {!cleaners.length && (
        <Banner
          status="warning"
          title="Aucun agent de ménage"
          description="Invitez un compte de rôle Ménage depuis Équipe, ou choisissez un autre membre."
        />
      )}
    </VStack>
  )
}

type Row = { key: string; id?: string | undefined; kind: CleaningItemKind; label: string }
const newRow = (kind: CleaningItemKind, label = ''): Row => ({ key: crypto.randomUUID(), kind, label })
const pointsOf = (rows: readonly Row[]) => {
  return kinds.flatMap(kind => {
    return rows
      .filter(row => row.kind === kind && row.label.trim())
      .map(({ id, label }) => ({ ...(id ? { id } : {}), kind, label: label.trim() }))
  })
}

interface ChecklistEditorProps {
  rows: readonly Row[]
  setRows: (update: (current: Row[]) => Row[]) => void
  description?: string | undefined
}

function ChecklistEditor({ rows, setRows, description }: ChecklistEditorProps) {
  const inputs = useRef(new Map<string, HTMLInputElement>())
  const focus = useRef('')
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const unfold = (key: string) => {
    return setUnfolded(current => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }
  const insert = (kind: CleaningItemKind, after?: string | undefined, labels = ['']) => {
    const created = labels.map(label => newRow(kind, label))
    setRows(current => {
      const index = after ? current.findIndex(row => row.key === after) + 1 : current.length
      return [...current.slice(0, index), ...created, ...current.slice(index)]
    })
    focus.current = created[created.length - 1]!.key
  }
  const change = (key: string, patch: Partial<Row>) => {
    return setRows(current => current.map(row => (row.key === key ? { ...row, ...patch } : row)))
  }
  const remove = (key: string) => setRows(current => current.filter(row => row.key !== key))
  const move = (key: string, offset: number) => {
    return setRows(current => {
      const row = current.find(item => item.key === key)!
      const siblings = current.filter(item => item.kind === row.kind)
      const target = siblings[siblings.indexOf(row) + offset]
      if (!target) return current
      return current.map(item => {
        if (item.key === key) return target
        if (item.key === target.key) return row
        return item
      })
    })
  }
  return (
    <VStack gap={4}>
      {description && <Text color="secondary">{description}</Text>}
      {kinds.map(kind => {
        const list = rows.filter(row => row.kind === kind)
        return (
          <VStack key={kind} gap={2}>
            <HStack gap={2} vAlign="center">
              <Heading level={3}>{kindTitles[kind]}</Heading>
              <Badge label={String(list.filter(row => row.label.trim()).length)} />
            </HStack>
            {list.map((row, index) => {
              const name = kindTitles[kind] + ', point ' + (index + 1)
              return (
                <HStack key={row.key} gap={1} vAlign="center">
                  <StackItem size="fill">
                    {unfolded.has(row.key) ? (
                      <TextArea
                        label={name}
                        isLabelHidden
                        width="100%"
                        rows={Math.min(6, Math.ceil(row.label.length / 32) + 1)}
                        value={row.label}
                        placeholder={examples[kind]}
                        onChange={value => change(row.key, { label: value.replace(/\s*\n\s*/g, ' ') })}
                      />
                    ) : (
                      <TextInput
                        ref={(element: HTMLInputElement | null) => {
                          if (!element) return void inputs.current.delete(row.key)
                          inputs.current.set(row.key, element)
                          if (focus.current !== row.key) return
                          focus.current = ''
                          element.focus()
                        }}
                        label={name}
                        isLabelHidden
                        width="100%"
                        value={row.label}
                        placeholder={examples[kind]}
                        onChange={value => change(row.key, { label: value })}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            insert(kind, row.key)
                          } else if (event.key === 'Backspace' && !row.label) {
                            event.preventDefault()
                            remove(row.key)
                            const previous = list[index - 1]
                            if (previous) inputs.current.get(previous.key)?.focus()
                          }
                        }}
                        onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
                          const lines = event.clipboardData
                            .getData('text')
                            .split(/\r?\n/)
                            .map(line => line.trim())
                            .filter(Boolean)
                          if (lines.length < 2) return
                          event.preventDefault()
                          change(row.key, { label: row.label + lines[0] })
                          insert(kind, row.key, lines.slice(1))
                        }}
                      />
                    )}
                  </StackItem>
                  <FoldButton label={row.label || name} open={unfolded.has(row.key)} toggle={() => unfold(row.key)} />
                  <IconButton
                    label={'Supprimer : ' + (row.label || name)}
                    icon={<Icon icon={Trash2} />}
                    variant="ghost"
                    onClick={() => remove(row.key)}
                  />
                  <MoreMenu
                    label={'Autres actions : ' + (row.label || name)}
                    alignment="end"
                    presentation="adaptive"
                    items={[
                      ...(index > 0 ? [{ label: 'Monter', onClick: () => move(row.key, -1) }] : []),
                      ...(index < list.length - 1 ? [{ label: 'Descendre', onClick: () => move(row.key, 1) }] : []),
                      {
                        label: kind === 'task' ? 'Passer en « À vérifier »' : 'Passer en « À faire »',
                        onClick: () => change(row.key, { kind: kind === 'task' ? 'check' : 'task' }),
                      },
                    ]}
                  />
                </HStack>
              )
            })}
            <HStack>
              <Button
                label={kind === 'task' ? 'Ajouter un point à faire' : 'Ajouter un point à vérifier'}
                icon={<Icon icon={Plus} />}
                variant="ghost"
                size="sm"
                onClick={() => insert(kind, list[list.length - 1]?.key)}
              />
            </HStack>
          </VStack>
        )
      })}
      <Text type="supporting">
        Entrée ajoute la ligne suivante, Retour arrière efface une ligne vide, coller une liste crée un point par ligne.
        Les lignes vides sont ignorées.
      </Text>
    </VStack>
  )
}

const weekdays = [
  { value: 1, short: 'L', label: 'Lundi' },
  { value: 2, short: 'M', label: 'Mardi' },
  { value: 3, short: 'M', label: 'Mercredi' },
  { value: 4, short: 'J', label: 'Jeudi' },
  { value: 5, short: 'V', label: 'Vendredi' },
  { value: 6, short: 'S', label: 'Samedi' },
  { value: 7, short: 'D', label: 'Dimanche' },
]

interface PlanEditorProps {
  options: CleaningOptions
  day: string
  agentId?: string | undefined
  lotIds?: readonly string[] | undefined
  type?: CleaningType | undefined
  close: () => void
  saved: (created: number, skipped: readonly string[]) => void
}

function PlanEditor({ options, day, agentId = '', lotIds = [], type: initialType, close, saved }: PlanEditorProps) {
  const lotOf = (id: string) => options.lots.find(lot => lot.id === id)
  const [lots, setLots] = useState<string[]>([...lotIds]),
    [places, setPlaces] = useState<string[]>([]),
    [type, setType] = useState<CleaningType>(() => {
      return (
        initialType ??
        (lotIds.length && lotIds.every(id => lotOf(id)?.cleanliness === 'dirty' && !lotOf(id)?.occupied)
          ? 'departure'
          : 'routine')
      )
    }),
    [agent, setAgent] = useState(() => defaultAgent(options.agents, agentId, rememberedAgent())),
    [date, setDate] = useState(day),
    [repeat, setRepeat] = useState(false),
    [repeatDays, setRepeatDays] = useState<number[]>(() => (day ? [isoWeekday(day)] : [])),
    [until, setUntil] = useState(() => (day ? addDays(day, 27) : '')),
    [template, setTemplate] = useState(''),
    [priority, setPriority] = useState<Priority>('normal'),
    [note, setNote] = useState(''),
    [rows, setRows] = useState<Row[]>([])
  const mutation = useMutation()
  const loadMovements = useCallback(() => call(client => client.cleaning.movements({ query: { day: date } })), [date])
  const movements = useQuery(date ? 'cleaning-movements:' + date : '', loadMovements)
  const loadDay = useCallback(() => call(client => client.cleaning.tasks({ query: { from: date, to: date } })), [date])
  const planned = useQuery(date ? 'cleaning-day:' + date : '', loadDay)
  const active = new Set(options.lots.map(lot => lot.id))
  const taken = new Set(
    (planned.data ?? []).filter(task => task.status !== 'cancelled').map(task => task.lot_id ?? task.place_id ?? ''),
  )
  const free = repeat ? lots : lots.filter(id => !taken.has(id)),
    freePlaces = repeat ? places : places.filter(id => !taken.has(id))
  const blocked = repeat ? [] : [...lots, ...places].filter(id => taken.has(id))
  const placeOf = (id: string) => options.places.find(place => place.id === id)
  const resolved = (lotId: string | null) => {
    if (template === 'none') return undefined
    if (template) return options.templates.find(item => item.id === template)
    return templateFor(options.templates, type, lotId)
  }
  const targets = [
    ...free.map(id => ({ id, label: 'Lot ' + (lotOf(id)?.number ?? '?'), template: resolved(id) })),
    ...freePlaces.map(id => ({ id, label: placeOf(id)?.name ?? '?', template: resolved(null) })),
  ]
  const groups = [...new Set(targets.map(target => target.template?.id ?? ''))].map(id => {
    return {
      template: options.templates.find(item => item.id === id),
      labels: targets.filter(target => (target.template?.id ?? '') === id).map(target => target.label),
    }
  })
  const names = (ids: readonly string[]) => {
    return ids.map(id => (lotOf(id) ? 'lot ' + lotOf(id)!.number : (placeOf(id)?.name ?? '?'))).join(', ')
  }
  const add = (ids: readonly string[]) => {
    return setLots(current => [...new Set([...current, ...ids.filter(id => active.has(id))])])
  }
  const departures = (movements.data?.departures ?? []).filter(id => active.has(id)),
    arrivals = (movements.data?.arrivals ?? []).filter(id => active.has(id)),
    dirty = options.lots.filter(lot => lot.cleanliness === 'dirty' && !lot.occupied).map(lot => lot.id),
    buildings = [...new Set(options.lots.map(lot => lot.building_name).filter(Boolean))]
  const occurrences = repeat
    ? Array.from({ length: 92 }, (_, index) => addDays(date || today(), index)).filter(
        current => current <= until && repeatDays.includes(isoWeekday(current)),
      ).length
    : 1
  const count = targets.length * occurrences
  const extra = pointsOf(rows)
  const incomplete = !count || !agent || !date
  return (
    <Editor
      title="Planifier un ménage"
      width={760}
      label={count > 1 ? 'Planifier ' + count + ' ménages' : 'Planifier'}
      close={close}
      busy={mutation.busy}
      error={mutation.error}
      disabled={incomplete || (repeat && !until)}
      submit={() => {
        return void mutation.run(async () => {
          const result = await call(client => {
            return client.cleaning.create({
              payload: {
                type,
                lot_ids: free,
                place_ids: freePlaces,
                agent_id: agent,
                day: date,
                template_id: template,
                note,
                priority,
                items: extra,
                ...(repeat ? { repeat: { weekdays: repeatDays, until } } : {}),
              },
            })
          })
          rememberAgent(agent)
          saved(result.created, result.skipped)
        })
      }}
    >
      <Selector
        label="Type de ménage"
        value={type}
        onChange={value => setType(CleaningType.literals.find(item => item === value) ?? 'routine')}
        options={cleaningTypeOptions}
        presentation="adaptive"
      />
      <VStack gap={3}>
        <Heading level={3}>Lots</Heading>
        <HStack gap={2} wrap="wrap">
          <Button
            size="sm"
            label={'Lots sales (' + dirty.length + ')'}
            isDisabled={!dirty.length}
            onClick={() => add(dirty)}
          />
          <Button
            size="sm"
            label={'Sorties du jour (' + departures.length + ')'}
            isDisabled={!departures.length}
            onClick={() => add(departures)}
          />
          <Button
            size="sm"
            label={'Entrées du jour (' + arrivals.length + ')'}
            isDisabled={!arrivals.length}
            onClick={() => add(arrivals)}
          />
          {buildings.length > 1 &&
            buildings.map(building => {
              return (
                <Button
                  key={building}
                  size="sm"
                  label={building}
                  aria-label={'Ajouter les lots du bâtiment ' + building}
                  onClick={() => add(options.lots.filter(lot => lot.building_name === building).map(lot => lot.id))}
                />
              )
            })}
          {lots.length > 0 && <Button size="sm" variant="ghost" label="Vider" onClick={() => setLots([])} />}
        </HStack>
        <MultiSelector
          label="Lots"
          isLabelHidden
          options={options.lots.map(lot => {
            return {
              value: lot.id,
              label: lotLabel(lot),
              description: lot.occupied ? 'Occupé' : cleanlinessLabels[lot.cleanliness],
            }
          })}
          value={lots}
          onChange={setLots}
          hasSearch
          searchPlaceholder="Rechercher un lot"
          placeholder="Aucun lot choisi"
          emptyText="Aucun lot actif."
          emptySearchText="Aucun lot trouvé."
          triggerDisplay="badges"
        />
        {options.places.length > 0 && (
          <MultiSelector
            label="Parties communes"
            description="Lieux gérés dans Technique : laverie, couloirs, cuisine partagée…"
            isOptional
            options={options.places.map(place => {
              return {
                value: place.id,
                label: place.name + (place.building_name ? ' · ' + place.building_name : ''),
              }
            })}
            value={places}
            onChange={setPlaces}
            hasSearch
            searchPlaceholder="Rechercher un lieu"
            placeholder="Aucun lieu choisi"
            emptyText="Aucun lieu actif."
            emptySearchText="Aucun lieu trouvé."
            triggerDisplay="badges"
          />
        )}
        {blocked.length > 0 && (
          <Banner
            status="warning"
            title={plural(blocked.length, 'ménage déjà prévu', 'ménages déjà prévus') + ' ce jour'}
            description={'Ignorés : ' + names(blocked) + '.'}
          />
        )}
      </VStack>
      <VStack gap={3}>
        <Heading level={3}>Qui et quand</Heading>
        <AgentField agents={options.agents} value={agent} onChange={setAgent} />
        <HStack gap={3} wrap="wrap">
          <DateField label={repeat ? 'À partir du' : 'Jour'} value={date} onChange={setDate} />
          <PriorityField value={priority} onChange={setPriority} />
        </HStack>
        <CheckboxInput
          label="Répéter chaque semaine"
          description="Crée dès maintenant un ménage par jour choisi, jusqu’à la date de fin (trois mois au plus)."
          value={repeat}
          onChange={setRepeat}
        />
        {repeat && (
          <HStack gap={3} wrap="wrap" vAlign="end">
            <HStack gap={1} wrap="wrap">
              {weekdays.map(weekday => {
                return (
                  <ToggleButton
                    key={weekday.value}
                    label={weekday.label}
                    isPressed={repeatDays.includes(weekday.value)}
                    onPressedChange={pressed => {
                      return setRepeatDays(current => {
                        return pressed
                          ? [...current, weekday.value].sort()
                          : current.filter(value => value !== weekday.value)
                      })
                    }}
                  >
                    {weekday.short}
                  </ToggleButton>
                )
              })}
            </HStack>
            <DateField label="Jusqu’au" value={until} onChange={setUntil} />
            <Text color="secondary">{plural(occurrences, 'jour', 'jours')}</Text>
          </HStack>
        )}
      </VStack>
      <VStack gap={3}>
        <Heading level={3}>Checklist</Heading>
        <Selector
          label="Fiche de ménage"
          value={template || 'auto'}
          onChange={value => setTemplate(value === 'auto' ? '' : value)}
          presentation="adaptive"
          options={[
            { value: 'auto', label: 'Fiche habituelle (type de ménage, puis lot)' },
            ...options.templates.map(item => ({ value: item.id, label: item.name })),
            { value: 'none', label: 'Aucune fiche : uniquement les points saisis ici' },
          ]}
        />
        {template !== 'none' &&
          groups.map(group => {
            return (
              <List
                key={group.template?.id ?? 'none'}
                hasDividers
                header={
                  <VStack gap={0}>
                    <Text weight="semibold">{group.template ? group.template.name : 'Sans fiche'}</Text>
                    <Text type="supporting">{group.labels.join(', ')}</Text>
                  </VStack>
                }
              >
                {group.template?.items.length ? (
                  group.template.items.map((item, index) => {
                    return <TextItem key={index} label={item.label} description={kindTitles[item.kind]} />
                  })
                ) : (
                  <ListItem
                    label={
                      group.template
                        ? 'Cette fiche est vide.'
                        : 'Aucune fiche par défaut : seuls les points ajoutés ci-dessous seront à cocher.'
                    }
                  />
                )}
              </List>
            )
          })}
        <ChecklistEditor
          rows={rows}
          setRows={setRows}
          description={
            template === 'none'
              ? 'Ce que l’agent coche à chaque ménage.'
              : 'Points en plus de la fiche, pour ce ménage uniquement : la fiche n’est pas modifiée.'
          }
        />
      </VStack>
      <TextArea
        label="Consigne (information, sans case à cocher)"
        description="Affichée en tête de la tâche."
        value={note}
        onChange={setNote}
        isOptional
        rows={3}
        placeholder="Clés à l’accueil, départ à 10 h…"
      />
    </Editor>
  )
}

export const taskComments = (task: Pick<CleaningTask, 'note' | 'report' | 'remarks' | 'comments'>) => {
  return [
    task.note && 'Consigne : ' + task.note,
    task.report && 'Commentaire : ' + task.report,
    ...task.remarks.map(remark => 'Constat · ' + remark),
    task.comments > 0 && plural(task.comments, 'commentaire', 'commentaires'),
  ].filter((comment): comment is string => Boolean(comment))
}
export function ReviewToken({ task }: { task: Pick<CleaningTask, 'status' | 'review'> }) {
  if (task.status === 'done' && !task.review) return <Token label="À vérifier" color="orange" size="sm" />
  if (task.status === 'done' && task.review === 'approved') return <Token label="Validé" color="green" size="sm" />
  if (task.status === 'planned' && task.review === 'revision')
    return <Token label="À reprendre" color="red" size="sm" />
  return null
}
const reviewFilters: Record<CleaningReviewFilter, string> = {
  pending: 'À vérifier',
  approved: 'Validés',
  revision: 'À reprendre',
}
function TaskState({ task }: { task: CleaningTask }) {
  return (
    <HStack gap={1} vAlign="center" wrap="wrap">
      <StateToken state={task.status} />
      <ReviewToken task={task} />
    </HStack>
  )
}
export function CommentIcon({ comments }: { comments: readonly string[] }) {
  return comments.length ? (
    <Tooltip
      content={
        <VStack gap={1}>
          {comments.map((comment, index) => {
            return (
              <Text key={index} color="inherit">
                {comment}
              </Text>
            )
          })}
        </VStack>
      }
      touchTrigger="tap"
    >
      <Icon icon={MessageSquareText} size="sm" color="secondary" label={comments.join(' · ')} />
    </Tooltip>
  ) : null
}

type BulkMode = 'agent' | 'day' | 'priority' | 'items'
const bulkTitles: Record<BulkMode, string> = {
  agent: 'Réaffecter',
  day: 'Changer le jour',
  priority: 'Changer la priorité',
  items: 'Ajouter des points',
}

interface BulkEditorProps {
  mode: BulkMode
  tasks: readonly CleaningTask[]
  options: CleaningOptions
  close: () => void
  saved: (updated: number, skipped: number) => void
}

function BulkEditor({ mode, tasks, options, close, saved }: BulkEditorProps) {
  const [agent, setAgent] = useState(() => defaultAgent(options.agents, rememberedAgent())),
    [day, setDay] = useState(tasks[0]?.day ?? today()),
    [priority, setPriority] = useState<Priority>('normal'),
    [rows, setRows] = useState<Row[]>(() => [newRow('task')])
  const mutation = useMutation()
  const items = pointsOf(rows)
  const bulkChange = () => {
    if (mode === 'agent') return { agent_id: agent }
    if (mode === 'day') return { day }
    if (mode === 'priority') return { priority }
    return { items: items.map(({ kind, label }) => ({ kind, label })) }
  }
  const missing: Record<BulkMode, boolean> = { agent: !agent, day: !day, priority: false, items: !items.length }
  return (
    <Editor
      title={bulkTitles[mode] + ' · ' + plural(tasks.length, 'tâche', 'tâches')}
      label={bulkTitles[mode]}
      width={mode === 'items' ? 640 : 560}
      close={close}
      busy={mutation.busy}
      error={mutation.error}
      disabled={missing[mode]}
      submit={() => {
        return void mutation.run(async () => {
          const result = await call(client => {
            return client.cleaning.bulk({ payload: { task_ids: tasks.map(task => task.id), ...bulkChange() } })
          })
          if (mode === 'agent') rememberAgent(agent)
          saved(result.updated, result.skipped)
        })
      }}
    >
      <Text color="secondary">
        {tasks
          .slice(0, 12)
          .map(task => shortTarget(task) + ' (' + dateLabel(task.day) + ')')
          .join(', ') + (tasks.length > 12 ? '…' : '')}
      </Text>
      {mode === 'agent' && <AgentField agents={options.agents} value={agent} onChange={setAgent} />}
      {mode === 'day' && (
        <>
          <DateField label="Nouveau jour" value={day} onChange={setDay} />
          <Text color="secondary">
            L’agent, la consigne et la checklist sont conservés ; l’ordre de passage est remis à zéro.
          </Text>
        </>
      )}
      {mode === 'priority' && <PriorityField value={priority} onChange={setPriority} />}
      {mode === 'items' && (
        <ChecklistEditor
          rows={rows}
          setRows={setRows}
          description="Ajoutés à la fin de la checklist de chaque tâche choisie ; les fiches ne sont pas modifiées."
        />
      )}
    </Editor>
  )
}

interface OrderEditorProps {
  date: string
  tasks: readonly CleaningTask[]
  close: () => void
  saved: () => void
}

function OrderEditor({ date, tasks, close, saved }: OrderEditorProps) {
  const [list, setList] = useState([...tasks])
  const mutation = useMutation()
  const move = (index: number, offset: number) => {
    return setList(current => {
      const next = [...current]
      const [task] = next.splice(index, 1)
      next.splice(index + offset, 0, task!)
      return next
    })
  }
  return (
    <Editor
      title={'Ordre de passage du ' + dayLabel(date)}
      close={close}
      busy={mutation.busy}
      error={mutation.error}
      submit={() => {
        return void mutation.run(() => {
          return call(client => client.cleaning.order({ payload: { day: date, task_ids: list.map(task => task.id) } }))
        }, saved)
      }}
    >
      <Text color="secondary">
        Les ménages prévus s’affichent dans cet ordre pour les agents. Un ménage déplacé à un autre jour perd sa place.
      </Text>
      <List hasDividers>
        {list.map((task, index) => {
          return (
            <ListItem
              key={task.id}
              label={index + 1 + '. ' + taskLot(task)}
              description={task.agent_name + ' · ' + (task.template_name || 'Sans fiche')}
              endContent={
                <HStack gap={1} vAlign="center">
                  <PriorityToken priority={task.priority} />
                  <MoreMenu
                    label={'Déplacer ' + taskLot(task)}
                    alignment="end"
                    presentation="adaptive"
                    items={[
                      ...(index > 0 ? [{ label: 'Avancer', onClick: () => move(index, -1) }] : []),
                      ...(index < list.length - 1 ? [{ label: 'Reculer', onClick: () => move(index, 1) }] : []),
                    ]}
                  />
                </HStack>
              }
            />
          )
        })}
      </List>
    </Editor>
  )
}

function Progress({ task }: { task: CleaningTask }) {
  return (
    <HStack gap={2} vAlign="center" wrap="wrap">
      <Text>{task.total ? task.handled + '/' + task.total : '—'}</Text>
      {task.issues > 0 && <Token label={plural(task.issues, 'anomalie', 'anomalies')} color="orange" size="sm" />}
      <CommentIcon comments={taskComments(task)} />
    </HStack>
  )
}

const selectionSpacer: TablePlugin<CleaningTask> = {
  transformColumns: columns => {
    return [
      { key: 'selection-spacer', header: '', width: pixel(36), resizable: false, renderCell: () => null },
      ...columns,
    ]
  },
}

interface DayTableProps {
  date: string
  tasks: readonly CleaningTask[]
  selected: ReadonlySet<string>
  select: (ids: readonly string[], isSelected: boolean) => void
  order: (date: string, tasks: readonly CleaningTask[]) => void
}

function DayTable({ date, tasks, selected, select, order }: DayTableProps) {
  const movable = tasks.filter(task => task.status === 'planned')
  const all = movable.length > 0 && movable.every(task => selected.has(task.id))
  const selection = useTableSelection<CleaningTask>({
    getIsItemSelected: task => selected.has(task.id),
    onSelectItem: ({ item, isSelected }) => select([item.id], isSelected),
    onSelectAll: ({ isAllSelected }) => {
      return select(
        movable.map(task => task.id),
        isAllSelected,
      )
    },
    getIsAllSelected: () => all,
    getIsIndeterminate: () => !all && movable.some(task => selected.has(task.id)),
    getIsItemSelectable: task => task.status === 'planned',
    getRowLabel: taskLot,
  })
  const mobile = useMobile()
  const rank = (task: CleaningTask) => {
    return task.status === 'planned' && task.position !== null ? movable.indexOf(task) + 1 + '. ' : ''
  }
  return (
    <VStack gap={2}>
      <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
        <HStack gap={2} vAlign="center">
          <Heading level={2}>{dayLabel(date)}</Heading>
          {date === today() && <Token label="Aujourd’hui" color="blue" size="sm" />}
        </HStack>
        {movable.length > 1 && (
          <Button
            label="Ordre de passage"
            aria-label={'Ordre de passage du ' + dayLabel(date)}
            size="sm"
            onClick={() => order(date, movable)}
          />
        )}
      </HStack>
      {mobile ? (
        <List hasDividers>
          {tasks.map(task => {
            return (
              <ListItem
                key={task.id}
                href={'#cleaning/' + task.id}
                label={rank(task) + taskLot(task)}
                description={[
                  task.agent_name,
                  task.total ? task.handled + '/' + task.total + ' points' : 'Sans checklist',
                  task.issues ? plural(task.issues, 'anomalie', 'anomalies') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                startContent={
                  task.status === 'planned' ? (
                    <CheckboxInput
                      label={'Sélectionner ' + taskLot(task)}
                      isLabelHidden
                      value={selected.has(task.id)}
                      onChange={checked => select([task.id], checked)}
                    />
                  ) : undefined
                }
                endContent={
                  <VStack gap={1} hAlign="end">
                    <StateToken state={task.status} />
                    <ArrivalToken task={task} />
                    <ReviewToken task={task} />
                    {task.priority !== 'normal' && <PriorityToken priority={task.priority} />}
                  </VStack>
                }
              />
            )
          })}
        </List>
      ) : (
        <Table
          data={[...tasks]}
          idKey="id"
          dividers="rows"
          hasHover
          plugins={movable.length ? { selection, open: openTask } : { selectionSpacer, open: openTask }}
          columns={[
            {
              key: 'lot_number',
              header: 'Lot',
              width: proportional(2, { minWidth: 140 }),
              renderCell: task => {
                return (
                  <VStack gap={1}>
                    <Link href={'#cleaning/' + task.id}>{rank(task) + taskLot(task)}</Link>
                    <HStack gap={1} vAlign="center" wrap="wrap">
                      <Text type="supporting">{task.template_name || 'Sans fiche'}</Text>
                      <CleaningTypeToken type={task.type} />
                      <ArrivalToken task={task} />
                    </HStack>
                  </VStack>
                )
              },
            },
            {
              key: 'agent_name',
              header: 'Agent',
              width: proportional(1, { minWidth: 100 }),
              renderCell: task => <Text>{task.agent_name}</Text>,
            },
            {
              key: 'handled',
              header: 'Points traités',
              width: proportional(1, { minWidth: 110 }),
              renderCell: task => <Progress task={task} />,
            },
            {
              key: 'priority',
              header: 'Priorité',
              width: proportional(1, { minWidth: 90 }),
              renderCell: task => <PriorityToken priority={task.priority} />,
            },
            {
              key: 'status',
              header: 'Statut',
              width: proportional(1, { minWidth: 120 }),
              renderCell: task => <TaskState task={task} />,
            },
          ]}
        />
      )}
    </VStack>
  )
}

const plannedMessage = (created: number, skipped: readonly string[]) => {
  return (
    plural(created, 'tâche planifiée', 'tâches planifiées') +
    (skipped.length ? ' ; déjà prévus, ignorés : ' + skipped.join(', ') : '') +
    '.'
  )
}
const bulkMessage = (updated: number, skipped: number) => {
  return (
    plural(updated, 'tâche modifiée', 'tâches modifiées') +
    (skipped
      ? ' ; ' + plural(skipped, 'tâche terminée ou annulée ignorée', 'tâches terminées ou annulées ignorées')
      : '') +
    '.'
  )
}

function MyDay({ me }: { me: Me }) {
  const [date, setDate] = useHashParam('date', today())
  const result = useCleaningDay(me.id, me.name, date)
  const outbox = useOutbox(me.id)
  const tasks = (result.data?.tasks ?? []).map(detail => detail.task)
  const todo = tasks.filter(task => task.status === 'planned'),
    done = tasks.filter(task => task.status === 'done')
  return (
    <PageLayout
      header={
        <VStack gap={1}>
          <Heading level={1}>Ma journée</Heading>
          <Text color="secondary">Vos lots dans l’ordre de passage. Ouvrez un lot pour cocher sa checklist.</Text>
        </VStack>
      }
    >
      <HStack gap={3} wrap="wrap" vAlign="center">
        <PeriodNav
          label="Navigation par jour"
          previous="Précédent"
          current="Aujourd’hui"
          next="Suivant"
          onPrevious={() => setDate(addDays(date, -1))}
          onCurrent={() => setDate(today())}
          onNext={() => setDate(addDays(date, 1))}
        />
        <Text weight="semibold">{dayLabel(date)}</Text>
      </HStack>
      <OfflineStatus userId={me.id} outbox={outbox} savedAt={result.savedAt} />
      {!result.data && <Loading error={result.error} retry={() => void result.refresh()} />}
      {result.data &&
        (!todo.length && !done.length ? (
          <Text>Aucun ménage prévu ce jour.</Text>
        ) : (
          <>
            <ProgressBar
              label="Lots terminés"
              value={done.length}
              max={todo.length + done.length}
              hasValueLabel
              formatValueLabel={(value, max) => value + '/' + max}
              variant={todo.length ? 'accent' : 'success'}
            />
            {todo.length ? (
              <VStack gap={3}>
                {todo.map((task, index) => {
                  return (
                    <ClickableCard
                      key={task.id}
                      label={'Ouvrir ' + taskLot(task)}
                      href={'#cleaning/' + task.id}
                      variant={index === 0 ? 'blue' : 'default'}
                      elevation="low"
                    >
                      <VStack gap={2}>
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Heading level={2}>{index + 1 + '. ' + taskLot(task)}</Heading>
                          {index === 0 && <Token label="Prochain lot" color="blue" size="sm" />}
                          <ArrivalToken task={task} />
                          <CleaningTypeToken type={task.type} />
                          <ReviewToken task={task} />
                          {task.priority !== 'normal' && <PriorityToken priority={task.priority} />}
                        </HStack>
                        {task.total > 0 && (
                          <ProgressBar
                            label="Points traités"
                            value={task.handled}
                            max={task.total}
                            hasValueLabel
                            formatValueLabel={(value, max) => value + '/' + max}
                          />
                        )}
                        {task.note && <Text>{'Consigne : ' + task.note.split('\n')[0]}</Text>}
                      </VStack>
                    </ClickableCard>
                  )
                })}
              </VStack>
            ) : (
              <Banner status="success" title="Journée terminée" description="Tous vos lots du jour sont faits." />
            )}
            {done.length > 0 && (
              <List hasDividers header={<Heading level={2}>Terminés</Heading>}>
                {done.map(task => {
                  return (
                    <ListItem
                      key={task.id}
                      label={taskLot(task)}
                      href={'#cleaning/' + task.id}
                      {...(task.completed_at ? { description: 'Terminé ' + timeLabel(task.completed_at) } : {})}
                      endContent={
                        <HStack gap={1} vAlign="center">
                          {task.issues > 0 && (
                            <Token label={plural(task.issues, 'anomalie', 'anomalies')} color="orange" size="sm" />
                          )}
                          <ReviewToken task={task} />
                        </HStack>
                      }
                    />
                  )
                })}
              </List>
            )}
          </>
        ))}
    </PageLayout>
  )
}

export function Cleaning({ me }: { me: Me }) {
  return me.role === 'cleaner' ? <MyDay me={me} /> : <Planning />
}

function Planning() {
  const mobile = useMobile()
  const [date, setDate] = useHashParam('date', today()),
    [agent, setAgent] = useHashParam('agent', ''),
    [priority, setPriority] = useState<PriorityFilterValue>('all'),
    [review, setReview] = useHashParam<CleaningReviewFilter | 'all'>('verification', 'all'),
    [view, setView] = useHashParam('vue', mobile ? 'day' : 'week'),
    [planLot, setPlanLot] = useHashParam('planifier', ''),
    [planning, setPlanning] = useState<{ lotIds: readonly string[]; type?: CleaningType | undefined } | null>(() => {
      return planLot ? { lotIds: [planLot] } : null
    }),
    [selected, setSelected] = useState<ReadonlySet<string>>(new Set()),
    [bulk, setBulk] = useState<BulkMode | null>(null),
    [cancelling, setCancelling] = useState(false),
    [ordering, setOrdering] = useState<{ date: string; tasks: readonly CleaningTask[] } | null>(null),
    [success, setSuccess] = useState('')
  useEffect(() => {
    if (planLot) setPlanLot('')
  }, [planLot, setPlanLot])
  const week = view === 'week',
    from = week ? monday(date) : date,
    to = week ? addDays(from, 6) : date,
    step = week ? 7 : 1
  const load = useCallback(() => {
    return call(client => {
      return client.cleaning.tasks({
        query: {
          from,
          to,
          ...(agent ? { agent } : {}),
          ...(priority !== 'all' ? { priority } : {}),
          ...(review !== 'all' ? { review } : {}),
        },
      })
    })
  }, [from, to, agent, priority, review])
  const result = useQuery(`cleaning:${from}:${to}:${agent}:${priority}:${review}`, load)
  const options = useQuery<CleaningOptions | null>('cleaning-options', loadOptions)
  const readyDay = week ? today() : date
  const loadReadiness = useCallback(
    () => call(client => client.cleaning.readiness({ query: { day: readyDay } })),
    [readyDay],
  )
  const readiness = useQuery('cleaning-readiness:' + readyDay, loadReadiness)
  const mutation = useMutation()
  const tasks = result.data ?? []
  const active = tasks.filter(task => task.status !== 'cancelled')
  const done = active.filter(task => task.status === 'done').length
  const issues = active.reduce((sum, task) => sum + task.issues, 0)
  const toReview = active.filter(task => task.status === 'done' && !task.review).length
  const filtered = [agent, priority !== 'all', review !== 'all'].filter(Boolean).length
  const agentName = options.data?.agents.find(item => item.id === agent)?.name
  const filterTags = filtered > 0 && (
    <>
      {agent && <Token label={'Agent : ' + (agentName ?? '…')} size="sm" onRemove={() => setAgent('')} />}
      {priority !== 'all' && (
        <Token label={'Priorité : ' + priorityLabels[priority]} size="sm" onRemove={() => setPriority('all')} />
      )}
      {review !== 'all' && (
        <Token label={'Vérification : ' + reviewFilters[review]} size="sm" onRemove={() => setReview('all')} />
      )}
      <Button
        label="Effacer les filtres"
        variant="ghost"
        onClick={() => {
          setAgent('')
          setPriority('all')
          setReview('all')
        }}
      />
    </>
  )
  const movable = tasks.filter(task => task.status === 'planned')
  const chosen = movable.filter(task => selected.has(task.id))
  const select = (ids: readonly string[], isSelected: boolean) => {
    return setSelected(current => {
      const next = new Set(current)
      for (const id of ids) {
        if (isSelected) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }
  const clear = () => setSelected(new Set())
  const changed = (message: string) => {
    setBulk(null)
    setCancelling(false)
    clear()
    setSuccess(message)
    void result.refresh()
  }
  const days = [...new Set(tasks.map(task => task.day))]
  const selectionFooter = () => {
    if (!chosen.length || !options.data) return undefined
    if (mobile)
      return (
        <HStack gap={2} vAlign="center" hAlign="between">
          <Text weight="semibold">{plural(chosen.length, 'sélectionnée', 'sélectionnées')}</Text>
          <HStack gap={2}>
            <Button label="Désélectionner" variant="ghost" onClick={clear} />
            <DropdownMenu
              button={{ label: 'Modifier', variant: 'primary' }}
              presentation="adaptive"
              alignment="end"
              placement="above"
              items={[
                { label: 'Réaffecter', onClick: () => setBulk('agent') },
                { label: 'Changer le jour', onClick: () => setBulk('day') },
                { label: 'Priorité', onClick: () => setBulk('priority') },
                { label: 'Ajouter des points', onClick: () => setBulk('items') },
                { type: 'divider' },
                { label: 'Annuler les tâches', variant: 'destructive', onClick: () => setCancelling(true) },
              ]}
            />
          </HStack>
        </HStack>
      )
    return (
      <TableSelectionToolbar
        selection={{
          selectedKeys: new Set(chosen.map(task => task.id)),
          selectedCount: chosen.length,
          hasSelection: true,
          clearSelection: clear,
        }}
        label="Actions groupées"
        renderSelectionLabel={count => plural(count, 'tâche sélectionnée', 'tâches sélectionnées')}
        clearLabel="Désélectionner"
        size="md"
        startContent={
          <HStack gap={2} wrap="wrap">
            <Button label="Réaffecter" onClick={() => setBulk('agent')} />
            <Button label="Changer le jour" onClick={() => setBulk('day')} />
            <Button label="Priorité" onClick={() => setBulk('priority')} />
            <Button label="Ajouter des points" onClick={() => setBulk('items')} />
            <Button label="Annuler" variant="destructive" onClick={() => setCancelling(true)} />
          </HStack>
        }
      />
    )
  }
  const emptyPlanning = () => {
    if (review !== 'all') return 'Aucun ménage « ' + reviewFilters[review] + ' » sur cette période.'
    return week ? 'Aucun ménage prévu cette semaine.' : 'Aucun ménage prévu ce jour.'
  }
  return (
    <PageLayout
      header={
        <HStack gap={3} wrap="wrap" hAlign="between" vAlign="center">
          <Heading level={1}>Planning du ménage</Heading>
          <Button
            label="Planifier un ménage"
            variant="primary"
            isDisabled={!options.data}
            onClick={() => setPlanning({ lotIds: [] })}
          />
        </HStack>
      }
      footer={selectionFooter()}
    >
      <Toolbar
        label="Période et filtres du planning"
        size="sm"
        gap={2}
        startContent={
          <>
            <IconButton
              label={week ? 'Semaine précédente' : 'Jour précédent'}
              icon={<Icon icon={ChevronLeft} />}
              variant="ghost"
              onClick={() => setDate(addDays(from, -step))}
            />
            <Button label={week ? 'Cette semaine' : 'Aujourd’hui'} onClick={() => setDate(today())} />
            <IconButton
              label={week ? 'Semaine suivante' : 'Jour suivant'}
              icon={<Icon icon={ChevronRight} />}
              variant="ghost"
              onClick={() => setDate(addDays(from, step))}
            />
            <VStack gap={0}>
              <Text weight="semibold">{week ? dateLabel(from) + ' – ' + dateLabel(to) : dayLabel(date)}</Text>
              {result.data && !mobile && (
                <Text type="supporting">
                  {[
                    plural(active.length, 'tâche', 'tâches'),
                    plural(done, 'terminée', 'terminées'),
                    issues ? plural(issues, 'anomalie', 'anomalies') : '',
                    toReview ? toReview + ' à vérifier' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
            </VStack>
          </>
        }
        endContent={
          <>
            {!mobile && filterTags}
            <Popover
              label="Filtres du planning"
              width={320}
              content={
                <VStack gap={3}>
                  {mobile && (
                    <SegmentedControl label="Vue" value={view} onChange={setView}>
                      <SegmentedControlItem value="day" label="Jour" />
                      <SegmentedControlItem value="week" label="Semaine" />
                    </SegmentedControl>
                  )}
                  <DateField
                    label="Aller à la date"
                    value={date}
                    onChange={value => {
                      if (value) setDate(value)
                    }}
                  />
                  {options.data && (
                    <Selector
                      label="Agent"
                      value={agent || 'all'}
                      onChange={value => setAgent(value === 'all' ? '' : value)}
                      options={[
                        { value: 'all', label: 'Tous les agents' },
                        ...options.data.agents.map(item => ({ value: item.id, label: item.name })),
                      ]}
                    />
                  )}
                  <PriorityFilter value={priority} onChange={setPriority} />
                  <Selector
                    label="Vérification"
                    value={review}
                    onChange={value => {
                      return setReview(Object.hasOwn(reviewFilters, value) ? (value as CleaningReviewFilter) : 'all')
                    }}
                    options={[
                      { value: 'all', label: 'Toutes' },
                      ...Object.entries(reviewFilters).map(([value, label]) => ({ value, label })),
                    ]}
                  />
                </VStack>
              }
            >
              <Button
                label="Filtres"
                icon={<Icon icon={SlidersHorizontal} />}
                variant={filtered ? 'secondary' : 'ghost'}
              />
            </Popover>
            {!mobile && (
              <SegmentedControl label="Vue" value={view} onChange={setView}>
                <SegmentedControlItem value="day" label="Jour" />
                <SegmentedControlItem value="week" label="Semaine" />
              </SegmentedControl>
            )}
          </>
        }
      />
      {mobile && filtered > 0 && (
        <HStack gap={2} wrap="wrap" vAlign="center">
          {filterTags}
        </HStack>
      )}
      {mobile && movable.length > 1 && (
        <Button
          size="sm"
          variant="ghost"
          label={
            chosen.length === movable.length
              ? 'Tout désélectionner'
              : 'Sélectionner les ' + movable.length + ' tâches prévues'
          }
          onClick={() => {
            return chosen.length === movable.length
              ? clear()
              : select(
                  movable.map(task => task.id),
                  true,
                )
          }}
        />
      )}
      <Feedback success={success} error={options.error} />
      {readiness.data && (
        <Collapsible
          defaultIsOpen={readinessCount(readiness.data) > 0}
          chevronPosition="start"
          trigger={
            <HStack gap={2} vAlign="center">
              <Heading level={2}>Préparation des lots</Heading>
              {readinessCount(readiness.data) > 0 && (
                <Badge variant="warning" label={readinessCount(readiness.data) + ' à planifier'} />
              )}
            </HStack>
          }
        >
          <ReadinessPanel
            readiness={readiness.data}
            plan={options.data ? lotIds => setPlanning({ lotIds, type: 'departure' }) : undefined}
          />
        </Collapsible>
      )}
      {!result.data && <Loading error={result.error} retry={() => void result.refresh()} />}
      {result.data &&
        (days.length ? (
          days.map(day => {
            return (
              <DayTable
                key={day}
                date={day}
                tasks={tasks.filter(task => task.day === day)}
                selected={selected}
                select={select}
                order={(target, list) => setOrdering({ date: target, tasks: list })}
              />
            )
          })
        ) : (
          <Text>{emptyPlanning()}</Text>
        ))}
      {ordering && (
        <OrderEditor
          date={ordering.date}
          tasks={ordering.tasks}
          close={() => setOrdering(null)}
          saved={() => {
            setOrdering(null)
            setSuccess('Ordre de passage enregistré pour le ' + dayLabel(ordering.date) + '.')
            void result.refresh()
          }}
        />
      )}
      {bulk && options.data && (
        <BulkEditor
          mode={bulk}
          tasks={chosen}
          options={options.data}
          close={() => setBulk(null)}
          saved={(updated, skipped) => changed(bulkMessage(updated, skipped))}
        />
      )}
      {cancelling && (
        <AlertDialog
          isOpen
          onOpenChange={open => {
            if (!open && !mutation.busy) setCancelling(false)
          }}
          title={'Annuler ' + plural(chosen.length, 'ménage', 'ménages') + ' ?'}
          description={
            mutation.error ||
            'Les tâches restent visibles comme annulées dans le planning et peuvent être rétablies une par une.'
          }
          actionLabel="Annuler les tâches"
          cancelLabel="Garder"
          isActionLoading={mutation.busy}
          onAction={() => {
            return void mutation.run(async () => {
              const outcome = await call(client => {
                return client.cleaning.bulk({ payload: { task_ids: chosen.map(task => task.id), cancel: true } })
              })
              changed(
                plural(outcome.updated, 'tâche annulée', 'tâches annulées') +
                  (outcome.skipped ? ' ; ' + plural(outcome.skipped, 'tâche ignorée', 'tâches ignorées') : '') +
                  '.',
              )
            })
          }}
        />
      )}
      {planning && options.data && (
        <PlanEditor
          options={options.data}
          day={planning.lotIds.length && week ? today() : date}
          agentId={agent}
          lotIds={planning.lotIds}
          type={planning.type}
          close={() => setPlanning(null)}
          saved={(created, skipped) => {
            setPlanning(null)
            setSuccess(plannedMessage(created, skipped))
            void result.refresh()
            void readiness.refresh()
          }}
        />
      )}
    </PageLayout>
  )
}
