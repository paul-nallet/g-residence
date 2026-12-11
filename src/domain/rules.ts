import { DateTime, Option } from 'effect'

export const TIMEZONE = 'Europe/Paris'

const parisZone = { timeZone: TIMEZONE }
const parseInstant = (value: string) => Option.getOrUndefined(DateTime.make(value))

export const isCivilDate = (value: string) => {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseInstant(value) : undefined
  return parsed !== undefined && DateTime.formatIsoDate(parsed) === value
}
export const addDays = (value: string, days: number) => {
  return DateTime.formatIsoDate(DateTime.add(DateTime.makeUnsafe(value), { days }))
}
export const parisDate = (instant: DateTime.DateTime.Input) => {
  return DateTime.formatIsoDate(DateTime.makeZonedUnsafe(instant, parisZone))
}
export const today = () => parisDate(DateTime.nowUnsafe())
export const monday = (value: string) => {
  return addDays(value, -(DateTime.getPartUtc(DateTime.makeUnsafe(value), 'weekDay') + 6) % 7)
}
export const parisTime = (instant: string) => {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit' }).format(
    DateTime.toDateUtc(DateTime.makeUnsafe(instant)),
  )
}
export const isLocalDateTime = (value: string) => {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && isCivilDate(value.slice(0, 10))
}
export const appointmentInstant = (local: string) => {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const naive = parseInstant(local + 'Z')
  if (!naive) return undefined
  const [only, ...others] = [1, 2]
    .map(offset => DateTime.subtract(naive, { hours: offset }))
    .filter(instant => formatter.format(DateTime.toDateUtc(instant)).replace(' ', 'T') === local)
  return only && others.length === 0 ? DateTime.formatIso(only) : undefined
}
export const excelCell = (value: string) => {
  const flat = value.replace(/[\t\r\n]+/g, ' ')
  let prefix = 0
  while (prefix < flat.length && (flat.charCodeAt(prefix) <= 32 || /\s/.test(flat.charAt(prefix)))) prefix++
  return /^[=+\-@]/.test(flat.slice(prefix)) ? "'" + flat : flat
}
export const toTSV = (rows: ReadonlyArray<ReadonlyArray<string>>) => {
  return rows.map(row => row.map(excelCell).join('\t')).join('\r\n')
}

export const monthLast = (date: string) => DateTime.formatIsoDate(DateTime.endOf(DateTime.makeUnsafe(date), 'month'))
export const shiftMonth = (date: string, amount: number) => {
  return DateTime.formatIsoDate(DateTime.add(DateTime.startOf(DateTime.makeUnsafe(date), 'month'), { months: amount }))
}

export const consumptionYear = (year: number, readings: ReadonlyArray<{ observed_on: string; value: number }>) => {
  const sorted = [...readings].sort((a, b) => a.observed_on.localeCompare(b.observed_on))
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const to = sorted.findLast(reading => reading.observed_on.startsWith(month))
    const from = sorted.findLast(reading => reading.observed_on < month + '-01')
    const period = to && from ? sorted.slice(sorted.indexOf(from), sorted.indexOf(to) + 1) : []
    const reset = period.some((reading, position) => position > 0 && reading.value < (period[position - 1]?.value ?? 0))
    const value = to && from && !reset ? Math.round((to.value - from.value) * 1e6) / 1e6 : null
    return { month, value, from: to && from ? from.observed_on : null, to: to?.observed_on ?? null, reset }
  })
  const total = Math.round(months.reduce((sum, month) => sum + (month.value ?? 0), 0) * 1e6) / 1e6
  return { year, total, months }
}
