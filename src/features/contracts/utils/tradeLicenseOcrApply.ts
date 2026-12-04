import type { LpoFormState } from '@/features/contracts/utils/lpoFormState'

export type TradeLicenseOcrField = {
  key: string
  value: string
  confidence: number
}

function fieldMap(fields: readonly TradeLicenseOcrField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    if (field.value.trim()) map[field.key] = field.value.trim()
  }
  return map
}

/**
 * Maps Dubai / UAE trade license OCR onto the LPO Issuing company license fields.
 */
export function applyTradeLicenseOcrToIssuingCompany(
  _form: LpoFormState,
  fields: readonly TradeLicenseOcrField[],
): Partial<LpoFormState> {
  const values = fieldMap(fields)
  const patch: Partial<LpoFormState> = {}

  if (values.licenseNumber && /^\d{5,12}$/.test(values.licenseNumber)) {
    patch.clientTradeLicenseNumber = values.licenseNumber
  }
  if (values.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(values.expiryDate)) {
    patch.clientTradeLicenseExpiry = values.expiryDate
  }
  // Optional: fill company name only when empty so VAT scan can own the name.
  if (values.companyName && !_form.clientCompanyName.trim()) {
    patch.clientCompanyName = values.companyName
  }

  return patch
}

export function tradeLicenseOcrHasCore(fields: readonly TradeLicenseOcrField[]): boolean {
  return fields.some((field) => field.key === 'licenseNumber' || field.key === 'expiryDate')
}
