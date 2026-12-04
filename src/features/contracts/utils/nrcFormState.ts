import type { MessageKey } from '@/i18n'
import { zonedLocalToUtc, partsInZone } from '@/features/bookings/utils/zonedTime'

export const NRC_REASONS = [
  'ac_not_working',
  'accident',
  'break_down',
  'customer_not_satisfied',
  'impounding',
  'mechanical',
  'oil_change',
  'passing',
  'replacement',
  'self_drive',
  'starting_problem',
  'transfer_to_sharjah',
] as const

export type NrcReason = (typeof NRC_REASONS)[number]

export const NRC_REASON_KEYS: Record<NrcReason, MessageKey> = {
  ac_not_working: 'contracts.nrc.reasons.acNotWorking',
  accident: 'contracts.nrc.reasons.accident',
  break_down: 'contracts.nrc.reasons.breakDown',
  customer_not_satisfied: 'contracts.nrc.reasons.customerNotSatisfied',
  impounding: 'contracts.nrc.reasons.impounding',
  mechanical: 'contracts.nrc.reasons.mechanical',
  oil_change: 'contracts.nrc.reasons.oilChange',
  passing: 'contracts.nrc.reasons.passing',
  replacement: 'contracts.nrc.reasons.replacement',
  self_drive: 'contracts.nrc.reasons.selfDrive',
  starting_problem: 'contracts.nrc.reasons.startingProblem',
  transfer_to_sharjah: 'contracts.nrc.reasons.transferToSharjah',
}

export type NrcFormState = {
  staffDriverEmployeeId: string
  staffDriverName: string
  vehicleId: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  reason: string
  remarks: string
}

function textOf(value: unknown, fallback = '') {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function wallClock(iso: string | undefined, timeZone: string, fallbackDate: string, fallbackTime: string) {
  if (!iso) return { date: fallbackDate, time: fallbackTime }
  const parts = partsInZone(iso, timeZone)
  return {
    date: parts.date || fallbackDate,
    time: parts.time || fallbackTime,
  }
}

export function emptyNrcForm(): NrcFormState {
  return {
    staffDriverEmployeeId: '',
    staffDriverName: '',
    vehicleId: '',
    startDate: '',
    startTime: '',
    endDate: '',
    endTime: '',
    reason: '',
    remarks: '',
  }
}

export function hydrateNrc(
  details: Record<string, unknown> | undefined,
  startsAt: string | undefined,
  endsAt: string | undefined,
  timeZone: string,
  options?: {
    staffDriverEmployeeId?: string | null
    driverName?: string | null
    vehicleId?: string | null
  },
): NrcFormState {
  const empty = emptyNrcForm()
  const nrc = asRecord(details?.nrc)
  const staffId =
    textOf(nrc?.staffDriverEmployeeId) ||
    textOf(details?.staffDriverEmployeeId) ||
    textOf(details?.staffDriver) ||
    options?.staffDriverEmployeeId ||
    ''
  const start = wallClock(startsAt, timeZone, '', '')
  const end = wallClock(endsAt, timeZone, '', '')
  return {
    staffDriverEmployeeId: staffId,
    staffDriverName:
      textOf(nrc?.staffDriverName) || textOf(details?.staffDriverName) || options?.driverName || '',
    vehicleId:
      textOf(nrc?.vehicleId) || textOf(details?.vehicleId) || options?.vehicleId || '',
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    reason: textOf(nrc?.reason),
    remarks: textOf(nrc?.remarks) || textOf(details?.remarks),
  }
}

export function nrcWindow(form: NrcFormState, timeZone: string) {
  if (!form.startDate || !form.startTime || !form.endDate || !form.endTime) return null
  const start = zonedLocalToUtc(form.startDate, form.startTime, timeZone)
  const end = zonedLocalToUtc(form.endDate, form.endTime, timeZone)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  if (!(end > start)) return null
  return { start, end }
}

export function validateNrc(form: NrcFormState, timeZone: string): MessageKey | null {
  if (!form.staffDriverEmployeeId.trim()) return 'contracts.nrc.errors.staffDriver'
  if (!form.vehicleId.trim()) return 'contracts.nrc.errors.vehicle'
  if (!form.reason.trim() || !(NRC_REASONS as readonly string[]).includes(form.reason)) {
    return 'contracts.nrc.errors.reason'
  }
  if (!nrcWindow(form, timeZone)) return 'contracts.nrc.errors.dates'
  return null
}

export function nrcDetails(form: NrcFormState): Record<string, unknown> {
  const staffId = form.staffDriverEmployeeId.trim()
  const staffName = form.staffDriverName.trim()
  return {
    staffDriver: staffId,
    staffDriverEmployeeId: staffId,
    staffDriverName: staffName,
    remarks: form.remarks.trim(),
    nrc: {
      staffDriverEmployeeId: staffId,
      staffDriverName: staffName,
      vehicleId: form.vehicleId.trim(),
      reason: form.reason.trim(),
      remarks: form.remarks.trim(),
    },
  }
}

export function readNrc(details: Record<string, unknown> | undefined) {
  const nrc = asRecord(details?.nrc)
  if (!nrc) return null
  return {
    staffDriverEmployeeId: textOf(nrc.staffDriverEmployeeId) || textOf(details?.staffDriverEmployeeId),
    staffDriverName: textOf(nrc.staffDriverName) || textOf(details?.staffDriverName),
    vehicleId: textOf(nrc.vehicleId),
    reason: textOf(nrc.reason),
    remarks: textOf(nrc.remarks) || textOf(details?.remarks),
  }
}

export function isNrcReason(value: string): value is NrcReason {
  return (NRC_REASONS as readonly string[]).includes(value)
}
