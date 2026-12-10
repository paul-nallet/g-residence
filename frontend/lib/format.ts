import { DateTime } from 'effect'

const shortMonths = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const longMonths = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

const civil = (date: string) => date.slice(0, 10).split('-').map(Number)

export const dateLabel = (date: string) => {
  const [year, month, day] = civil(date)
  if (!year || !month || !day) return 'Non définie'
  return `${day} ${shortMonths[month - 1]} ${year}`
}

export const longDateLabel = (date: string) => {
  const [year, month, day] = civil(date)
  if (!year || !month || !day) return 'Non définie'
  return `${day} ${longMonths[month - 1]} ${year}`
}

export const monthLabel = (period: string, format: 'short' | 'long' = 'long') => {
  const month = Number(period.slice(5, 7))
  return (format === 'short' ? shortMonths : longMonths)[month - 1] ?? period
}

export const monthYearLabel = (period: string) => `${monthLabel(period)} ${period.slice(0, 4)}`

export const shiftPeriod = (period: string, months: number) => {
  const [year = 0, month = 1] = period.split('-').map(Number)
  const index = year * 12 + month - 1 + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

const decimal = (digits: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits })
const decimals = new Map<number, Intl.NumberFormat>()

export const numberLabel = (value: number, digits = 2) => {
  const format = decimals.get(digits) ?? decimal(digits)
  decimals.set(digits, format)
  return format.format(value)
}

const compactFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact' })
export const compactLabel = (value: number) => compactFormat.format(value)

const euroFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
export const euroLabel = (cents: number) => euroFormat.format(cents / 100)

export const parseDecimal = (text: string) => {
  const trimmed = text.trim()
  if (!/^-?[0-9]+(?:[.,][0-9]+)?$/.test(trimmed)) return null
  const value = Number(trimmed.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

export const decimalText = (value: number) => String(value).replace('.', ',')

const weekdays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

export const weekdayLabel = (date: string, format: 'short' | 'long' = 'long') => {
  const [year = 1970, month = 1, day = 1] = civil(date)
  const index = (DateTime.getPartUtc(DateTime.makeUnsafe({ year, month, day }), 'weekDay') + 6) % 7
  const label = weekdays[index] ?? ''
  return format === 'short' ? label.slice(0, 3) + '.' : label
}

export const dayLabel = (date: string) => String(Number(date.slice(8, 10)))
export const dayMonthLabel = (date: string, format: 'short' | 'long' = 'short') => {
  return `${dayLabel(date)} ${monthLabel(date.slice(0, 7), format)}`
}

const compactEuroFormat = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
})
export const compactEuroLabel = (cents: number) => compactEuroFormat.format(cents / 100)

export const parseCents = (value: string) => {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.replace(/[\s  €]/g, ''))
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents <= 100000000000 ? cents : null
}
export const centsText = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
