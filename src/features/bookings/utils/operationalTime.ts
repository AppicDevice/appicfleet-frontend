import { FLEET_DEFAULT_TIMEZONE, getZonedYmd, resolveFleetTimezone } from '@/features/vehicles/utils/fleetTimezone'

/** Contract/booking clock: stored timezone, then branch timezone, then Asia/Dubai. Never the browser zone. */
export function operationalTimeZone(
  storedTimezone?: string | null,
  branchTimezone?: string | null,
): string {
  return resolveFleetTimezone(storedTimezone || branchTimezone || FLEET_DEFAULT_TIMEZONE)
}

/** Calendar date of an instant in the operational timezone. Date-only YYYY-MM-DD values stay unchanged. */
export function formatOperationalCalendarDate(value: string | undefined, timeZone: string): string {
  if (!value?.trim()) return '—'
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return trimmed
  return getZonedYmd(date, timeZone)
}

export function branchTimeZone(
  branches: Array<{ id: string; timezone?: string }>,
  branchId?: string | null,
  storedTimezone?: string | null,
): string {
  const branch = branches.find((row) => row.id === branchId)
  return operationalTimeZone(storedTimezone, branch?.timezone)
}
