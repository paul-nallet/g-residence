import { Icon } from '@astryxdesign/core/Icon'
import { Token } from '@astryxdesign/core/Token'
import type { FormEvent, ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Selector } from '@astryxdesign/core/Selector'
import { DateInput } from '@astryxdesign/core/DateInput'
import { List, ListItem } from '@astryxdesign/core/List'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ButtonGroup } from '@astryxdesign/core/ButtonGroup'
import type { ISODateString } from '@astryxdesign/core/Calendar'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack'

import { useMobile } from '../lib/useMobile.ts'
import { today } from '../../src/domain/rules.ts'
import { Feedback, roleLabels } from './status.tsx'
import type { Stay } from '../../src/domain/stays.ts'
import type { Event } from '../../src/domain/agenda.ts'
import type { Role } from '../../src/domain/accounts.ts'

export { Feedback, Loading, roleLabels } from './status.tsx'

export const dateLabel = (date: string) => {
  return date
    ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(date),
      )
    : 'Non définie'
}
export const kindLabels = {
  entry: 'Entrée prévue',
  exit: 'Départ prévu',
  inspection_entry: 'État des lieux d’entrée',
  inspection_exit: 'État des lieux de sortie',
  intervention: 'Intervention technique',
  technical_visit: 'Visite technique',
  cleaning: 'Ménage',
}
const eventHrefs: Partial<Record<Event['kind'], (event: Event) => string>> = {
  cleaning: event => '#cleaning/' + event.id,
  technical_visit: event => '#visits/' + event.visitId,
  intervention: event => '#technical/travaux/' + event.workId,
}
export const eventSubject = (event: Event) => {
  if (event.kind !== 'intervention' && event.kind !== 'technical_visit') return 'Lot ' + event.lotNumber
  return (event.title ?? '') + (event.place ? ' · ' + event.place : '')
}
export const eventHref = (event: Event) => {
  return eventHrefs[event.kind]?.(event) ?? '#lots/' + event.lotId
}
export const statusLabels = {
  planned: 'Prévu',
  done: 'Réalisé',
  cancelled: 'Annulé',
  vacant: 'Libre',
  occupied: 'Occupé',
}
export const stayState = (stay: Pick<Stay, 'cancelled' | 'actual_end' | 'actual_start'>) => {
  if (stay.cancelled) return 'cancelled'
  if (stay.actual_end) return 'Terminé'
  return stay.actual_start ? 'occupied' : 'planned'
}
const stateColors: Record<string, 'green' | 'gray'> = { done: 'green', occupied: 'green', cancelled: 'gray' }
export function StateToken({ state }: { state: string }) {
  return (
    <Token
      label={statusLabels[state as keyof typeof statusLabels] ?? state}
      color={stateColors[state] ?? 'blue'}
      size="sm"
    />
  )
}
export const isOverdue = (event: Event) => event.status === 'planned' && event.date < today()
export function EventStateToken({ event }: { event: Event }) {
  return isOverdue(event) ? <Token label="En retard" color="red" size="sm" /> : <StateToken state={event.status} />
}
interface DateFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  optional?: boolean | undefined
  past?: boolean | undefined
  labelHidden?: boolean | undefined
}

export function DateField({
  label,
  value,
  onChange,
  optional = false,
  past = false,
  labelHidden = false,
}: DateFieldProps) {
  return (
    <DateInput
      label={label}
      value={(value || undefined) as ISODateString | undefined}
      onChange={next => onChange(next ?? '')}
      isLabelHidden={labelHidden}
      isOptional={optional}
      isRequired={!optional && !labelHidden}
      hasClear={optional}
      {...(past ? { max: today() as ISODateString } : {})}
      weekStartsOn="mon"
      format="date"
      presentation="native"
    />
  )
}
export function RoleField({ value, onChange }: { value: Role; onChange: (value: Role) => void }) {
  return (
    <Selector
      label="Rôle"
      value={value}
      onChange={next => onChange(next as Role)}
      options={Object.entries(roleLabels).map(([key, label]) => ({ value: key, label }))}
    />
  )
}
interface EditorProps {
  title: string
  children: ReactNode
  submit: () => void
  close: () => void
  busy: boolean
  error: string
  label?: string | undefined
  disabled?: boolean | undefined
  width?: number | undefined
}

export function Editor({
  title,
  children,
  submit,
  close,
  busy,
  error,
  label = 'Enregistrer',
  disabled = false,
  width = 560,
}: EditorProps) {
  const mobile = useMobile()
  return (
    <Dialog
      isOpen
      onOpenChange={open => {
        if (!open && !busy) close()
      }}
      purpose="form"
      variant={mobile ? 'fullscreen' : 'standard'}
      width={width}
      padding={6}
    >
      <VStack
        as="form"
        gap={4}
        isScrollable
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (!busy && !disabled) submit()
        }}
      >
        <DialogHeader title={title} />
        <StackItem size="fill" isScrollable>
          <VStack gap={4}>
            {children}
            <Feedback error={error} />
          </VStack>
        </StackItem>
        <HStack gap={2} wrap="wrap" hAlign="end">
          <Button label="Annuler" onClick={close} isDisabled={busy} />
          <StackItem {...(mobile ? { size: 'fill' } : {})}>
            <Button
              label={label}
              variant="primary"
              type="submit"
              {...(mobile ? { width: '100%' } : {})}
              isLoading={busy}
              isDisabled={busy || disabled}
            />
          </StackItem>
        </HStack>
      </VStack>
    </Dialog>
  )
}
export function EventList({ events, title = 'Événements' }: { events: readonly Event[]; title?: string | undefined }) {
  return (
    <List hasDividers header={<Heading level={2}>{title}</Heading>}>
      {events.length ? (
        events.map(event => {
          return (
            <ListItem
              key={event.id}
              label={`${event.time ? event.time + ' · ' : ''}${eventSubject(event)} · ${kindLabels[event.kind]}`}
              href={eventHref(event)}
              description={`${dateLabel(event.date)}${event.duration ? ' · ' + event.duration + ' min' : ''}${event.resident ? ' · ' + event.resident : ''}${event.comment ? ' · ' + event.comment : ''}`}
              endContent={<EventStateToken event={event} />}
            />
          )
        })
      ) : (
        <ListItem label="Aucun événement sur cette période." />
      )}
    </List>
  )
}

interface PeriodNavProps {
  label: string
  previous: string
  current: string
  next: string
  onPrevious: () => void
  onCurrent: () => void
  onNext: () => void
}

export function PeriodNav({ label, previous, current, next, onPrevious, onCurrent, onNext }: PeriodNavProps) {
  return (
    <ButtonGroup label={label}>
      <Button label={previous} icon={<Icon icon={ChevronLeft} />} onClick={onPrevious} />
      <Button label={current} onClick={onCurrent} />
      <Button label={next} endContent={<Icon icon={ChevronRight} />} onClick={onNext} />
    </ButtonGroup>
  )
}
