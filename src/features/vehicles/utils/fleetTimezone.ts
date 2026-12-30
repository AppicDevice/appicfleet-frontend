/** Operational fleet default. Contract and calendar clocks never follow the browser zone. */
export const FLEET_DEFAULT_TIMEZONE = 'Asia/Dubai'

export type ZonedParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  ymd: string
}

export function resolveFleetTimezone(branchTimezone?: string | null): string {
  const value = branchTimezone?.trim()
  if (!value) return FLEET_DEFAULT_TIMEZONE
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date())
    return value
  } catch {
    return FLEET_DEFAULT_TIMEZONE
  }
}

function parseParts(date: Date, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: resolveFleetTimezone(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const bag: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== 'literal') bag[part.type] = part.value
  }
  const year = Number(bag.year)
  const month = Number(bag.month)
  const day = Number(bag.day)
  return {
    year,
    month,
    day,
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
    ymd: `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
      .toString()
      .padStart(2, '0')}`,
  }
}

export function getZonedYmd(date: Date, timeZone: string): string {
  return parseParts(date, timeZone).ymd
}

function convertZonedLocal(ymd: string, hm: string, timeZone: string): Date {
  const [year, month, day] = ymd.split('-').map(Number)
  const [hour, minute] = hm.split(':').map(Number)
  if (!year || !month || !day || hour === undefined || minute === undefined) {
    throw new Error('Invalid date or time')
  }
  let utcMillis = Date.UTC(year, month - 1, day, hour, minute, 0)
  for (let i = 0; i < 3; i += 1) {
    const parts = parseParts(new Date(utcMillis), timeZone)
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const desired = Date.UTC(year, month - 1, day, hour, minute, 0)
    utcMillis += desired - asUtc
  }
  return new Date(utcMillis)
}

export function zonedLocalToUtc(ymd: string, hm: string, timeZone: string): Date {
  const converted = convertZonedLocal(ymd, hm, resolveFleetTimezone(timeZone))
  const [hour, minute] = hm.split(':').map(Number)
  const parts = parseParts(converted, timeZone)
  if (parts.ymd !== ymd || parts.hour !== hour || parts.minute !== minute) {
    throw new Error('That local time does not exist in this timezone because of a daylight-saving change.')
  }
  return converted
}

export function addCalendarDays(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(year!, month! - 1, day! + days))
  return `${dt.getUTCFullYear().toString().padStart(4, '0')}-${(dt.getUTCMonth() + 1)
    .toString()
    .padStart(2, '0')}-${dt.getUTCDate().toString().padStart(2, '0')}`
}

export function startOfZonedDay(date: Date, timeZone: string): Date {
  return zonedLocalToUtc(getZonedYmd(date, timeZone), '00:00', timeZone)
}

export function addZonedDays(date: Date, days: number, timeZone: string): Date {
  return zonedLocalToUtc(addCalendarDays(getZonedYmd(date, timeZone), days), '00:00', timeZone)
}

export function startOfZonedWeek(date: Date, timeZone: string): Date {
  const ymd = getZonedYmd(date, timeZone)
  const weekday = new Date(`${ymd}T00:00:00Z`).getUTCDay()
  return zonedLocalToUtc(addCalendarDays(ymd, -weekday), '00:00', timeZone)
}

export function startOfZonedMonth(date: Date, timeZone: string): Date {
  const parts = parseParts(date, timeZone)
  const ymd = `${parts.year.toString().padStart(4, '0')}-${parts.month.toString().padStart(2, '0')}-01`
  return zonedLocalToUtc(ymd, '00:00', timeZone)
}

export function addZonedMonths(date: Date, months: number, timeZone: string): Date {
  const parts = parseParts(date, timeZone)
  const cursor = new Date(Date.UTC(parts.year, parts.month - 1 + months, 1))
  const ymd = `${cursor.getUTCFullYear().toString().padStart(4, '0')}-${(cursor.getUTCMonth() + 1)
    .toString()
    .padStart(2, '0')}-01`
  return zonedLocalToUtc(ymd, '00:00', timeZone)
}

export function eachZonedDay(from: Date, toInclusive: Date, timeZone: string): Date[] {
  const days: Date[] = []
  let cursor = startOfZonedDay(from, timeZone)
  const last = startOfZonedDay(toInclusive, timeZone)
  while (cursor.getTime() <= last.getTime()) {
    days.push(cursor)
    cursor = addZonedDays(cursor, 1, timeZone)
  }
  return days
}

export function isSameZonedDay(a: Date, b: Date, timeZone: string): boolean {
  return getZonedYmd(a, timeZone) === getZonedYmd(b, timeZone)
}

export function formatZoned(
  value: Date | string,
  timeZone: string,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(locale, { timeZone: resolveFleetTimezone(timeZone), ...options }).format(date)
}

export function formatZonedDateTime(value: string, timeZone: string, locale?: string): string {
  return formatZoned(value, timeZone, locale, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatZonedTime(value: string | Date, timeZone: string, locale?: string): string {
  return formatZoned(value, timeZone, locale, { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function zonedDayDifference(day: Date, rangeStart: Date, timeZone: string): number {
  const start = Date.parse(`${getZonedYmd(rangeStart, timeZone)}T00:00:00Z`)
  const current = Date.parse(`${getZonedYmd(day, timeZone)}T00:00:00Z`)
  return Math.round((current - start) / 86_400_000)
}
