/** Backend `contract_agreement_history.reason` for vehicle-replacement PDFs. */
export const AGREEMENT_HISTORY_REASON_REPLACED = 'vehicle_replaced'

/** Backend reason when an extension tax invoice PDF is archived. */
export const AGREEMENT_HISTORY_REASON_EXTENSION_INVOICE = 'extension_invoice'

export function isReplacementAgreementReason(reason: string | undefined): boolean {
  return String(reason ?? '').trim().toLowerCase() === AGREEMENT_HISTORY_REASON_REPLACED
}

export function isExtensionInvoiceHistoryReason(reason: string | undefined): boolean {
  const value = String(reason ?? '').trim().toLowerCase()
  return value === AGREEMENT_HISTORY_REASON_EXTENSION_INVOICE || value === 'extension'
}

/** Agreement / contract PDF history (not replacement, not extension invoice). */
export function isContractAgreementHistoryReason(reason: string | undefined): boolean {
  return (
    !isReplacementAgreementReason(reason) && !isExtensionInvoiceHistoryReason(reason)
  )
}
