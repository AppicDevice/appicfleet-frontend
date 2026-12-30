import { FLEET_DEFAULT_TIMEZONE, resolveFleetTimezone } from '@/features/vehicles/utils/fleetTimezone'

/** Contract/booking clock: stored timezone, then branch timezone, then Asia/Dubai. Never the browser zone. */
export function operationalTimeZone(
  storedTimezone?: string | null,
  branchTimezone?: string | null,
): string {
  return resolveFleetTimezone(storedTimezone || branchTimezone || FLEET_DEFAULT_TIMEZONE)
}

export function branchTimeZone(
  branches: Array<{ id: string; timezone?: string }>,
  branchId?: string | null,
  storedTimezone?: string | null,
): string {
  const branch = branches.find((row) => row.id === branchId)
  return operationalTimeZone(storedTimezone, branch?.timezone)
}
