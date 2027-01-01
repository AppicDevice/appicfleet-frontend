/** Current-vehicle mileage and fuel. Original handover readings apply only on the original assignment. */

export type InspectionReading = {
  mileageKm?: number
  fuelPercent?: number
  occurredAt?: string
}

export function parseFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function parseMileageKm(value: unknown): number | undefined {
  const parsed = parseFiniteNumber(value)
  if (parsed == null || !Number.isInteger(parsed) || parsed < 0) return undefined
  return parsed
}

export function parseFuelPercent(value: unknown): number | undefined {
  const parsed = parseFiniteNumber(value)
  if (parsed == null || !Number.isInteger(parsed) || parsed < 0 || parsed > 100) return undefined
  return parsed
}

export function lastRecordedMileage(...values: Array<number | undefined | null>) {
  const finite = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  return finite.length ? Math.max(...finite) : undefined
}

export function latestInspectionReading(
  items: Array<Record<string, unknown>> | undefined,
): InspectionReading {
  for (const item of items ?? []) {
    const mileageKm = parseMileageKm(item.mileageKm)
    const fuelPercent = parseFuelPercent(item.fuelPercent)
    if (mileageKm == null && fuelPercent == null) continue
    return {
      ...(mileageKm != null ? { mileageKm } : {}),
      ...(fuelPercent != null ? { fuelPercent } : {}),
      ...(typeof item.occurredAt === 'string' ? { occurredAt: item.occurredAt } : {}),
    }
  }
  return {}
}

export function resolveCurrentCustodyReadings(input: {
  vehicleMileageKm?: number | null
  assignmentKmOut?: number | null
  assignmentFuelOut?: number | null
  inspectionMileageKm?: number | null
  inspectionFuelPercent?: number | null
  originalHandoverMileageKm?: number | null
  originalHandoverFuelPercent?: number | null
  useOriginalHandover?: boolean
}): { mileageKm?: number; fuelPercent?: number } {
  const useOriginal = Boolean(input.useOriginalHandover)
  const mileageKm = lastRecordedMileage(
    parseMileageKm(input.vehicleMileageKm),
    parseMileageKm(input.assignmentKmOut),
    parseMileageKm(input.inspectionMileageKm),
    useOriginal ? parseMileageKm(input.originalHandoverMileageKm) : undefined,
  )
  const fuelPercent =
    parseFuelPercent(input.assignmentFuelOut) ??
    parseFuelPercent(input.inspectionFuelPercent) ??
    (useOriginal ? parseFuelPercent(input.originalHandoverFuelPercent) : undefined)
  return {
    ...(mileageKm != null ? { mileageKm } : {}),
    ...(fuelPercent != null ? { fuelPercent } : {}),
  }
}

export function resolveHandoverPrefill(input: {
  vehicleMileageKm?: number | null
  assignmentKmOut?: number | null
  assignmentFuelOut?: number | null
  inspectionMileageKm?: number | null
  inspectionFuelPercent?: number | null
  originalHandoverMileageKm?: number | null
  originalHandoverFuelPercent?: number | null
  useOriginalHandover?: boolean
}): { mileageKm?: number; fuelPercent?: number } {
  const current = resolveCurrentCustodyReadings(input)
  const fuelPercent =
    parseFuelPercent(input.inspectionFuelPercent) ??
    parseFuelPercent(input.assignmentFuelOut) ??
    (input.useOriginalHandover ? parseFuelPercent(input.originalHandoverFuelPercent) : undefined)
  const vehicleMileage = parseMileageKm(input.vehicleMileageKm)
  const inspectionMileage = parseMileageKm(input.inspectionMileageKm)
  const recordedMileage = lastRecordedMileage(
    vehicleMileage != null && vehicleMileage > 0 ? vehicleMileage : undefined,
    inspectionMileage,
  )
  const mileageKm = recordedMileage ?? current.mileageKm
  return {
    ...(mileageKm != null ? { mileageKm } : {}),
    ...(fuelPercent != null ? { fuelPercent } : {}),
  }
}

export function resolveReturnPrefill(input: {
  vehicleMileageKm?: number | null
  assignmentKmOut?: number | null
  assignmentFuelOut?: number | null
  inspectionMileageKm?: number | null
  inspectionFuelPercent?: number | null
  originalHandoverMileageKm?: number | null
  originalHandoverFuelPercent?: number | null
  useOriginalHandover?: boolean
}): { mileageKm?: number; fuelPercent?: number } {
  return resolveCurrentCustodyReadings(input)
}
