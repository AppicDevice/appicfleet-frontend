import type { LpoVehicleLine } from '@/features/contracts/utils/lpoFormState'

export type MulkiyaOcrField = {
  key: string
  value: string
  confidence: number
}

function fieldMap(fields: readonly MulkiyaOcrField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    if (field.value.trim()) map[field.key] = field.value.trim()
  }
  return map
}

/**
 * Maps Mulkiya OCR fields onto an LPO vehicle line (manual / new vehicle fields).
 * Does not clear existing values unless OCR provides a replacement.
 */
export function applyMulkiyaOcrToVehicleLine(
  line: LpoVehicleLine,
  fields: readonly MulkiyaOcrField[],
): Partial<LpoVehicleLine> {
  const values = fieldMap(fields)
  const patch: Partial<LpoVehicleLine> = {}

  if (values.plateNumber) patch.plate = values.plateNumber
  if (values.vin) patch.vin = values.vin
  if (values.chassisNumber) {
    patch.chassisNumber = values.chassisNumber
    if (!patch.vin) patch.vin = values.chassisNumber
  }
  if (values.engineNumber && !patch.chassisNumber) {
    patch.chassisNumber = values.engineNumber
  }
  // Mulkiya "Model" is the manufacture year (e.g. 2021).
  if (values.year && /^(19|20)\d{2}$/.test(values.year)) patch.year = values.year
  if (values.make) patch.make = values.make
  if (values.model) patch.model = values.model
  if (values.color) patch.color = values.color
  // Mulkiya front: Exp. Date → registration expiry, Ins. Exp. → insurance expiry (YYYY-MM-DD).
  if (values.registrationExpiry && /^\d{4}-\d{2}-\d{2}$/.test(values.registrationExpiry)) {
    patch.registrationExpiry = values.registrationExpiry
  }
  if (values.insuranceExpiry && /^\d{4}-\d{2}-\d{2}$/.test(values.insuranceExpiry)) {
    patch.insuranceExpiry = values.insuranceExpiry
  }
  // Free-text Type catalog value (Saloon, Sedan, SUV, …) — persisted on vehicle create.
  if (values.vehicleType) patch.vehicleType = values.vehicleType

  // Clear fleet selection so scanned details stay editable as a manual vehicle.
  if (Object.keys(patch).length > 0 && line.vehicleId) {
    patch.vehicleId = ''
  }

  return patch
}

export function mulkiyaOcrHasVehicleCore(fields: readonly MulkiyaOcrField[]): boolean {
  return fields.some((field) =>
    ['plateNumber', 'chassisNumber', 'vin', 'make', 'model', 'year'].includes(field.key),
  )
}
