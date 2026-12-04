import type { LpoFormState } from '@/features/contracts/utils/lpoFormState'

export type VatCertificateOcrField = {
  key: string
  value: string
  confidence: number
}

function fieldMap(fields: readonly VatCertificateOcrField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    if (field.value.trim()) map[field.key] = field.value.trim()
  }
  return map
}

/**
 * Maps UAE VAT certificate OCR fields onto the LPO Issuing company section.
 */
export function applyVatCertificateOcrToIssuingCompany(
  _form: LpoFormState,
  fields: readonly VatCertificateOcrField[],
): Partial<LpoFormState> {
  const values = fieldMap(fields)
  const patch: Partial<LpoFormState> = {}

  if (values.companyName) patch.clientCompanyName = values.companyName
  // UAE TRN is 15 digits (e.g. 105545364900003).
  if (values.trn && /^\d{15}$/.test(values.trn)) patch.clientTrn = values.trn
  if (values.address) patch.clientAddress = values.address
  if (values.tradeLicenseNumber) patch.clientTradeLicenseNumber = values.tradeLicenseNumber

  return patch
}

export function vatCertificateOcrHasCore(fields: readonly VatCertificateOcrField[]): boolean {
  return fields.some((field) => ['trn', 'companyName', 'address'].includes(field.key))
}
