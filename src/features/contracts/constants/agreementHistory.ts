/** Backend `contract_agreement_history.reason` for vehicle-replacement PDFs. */
export const AGREEMENT_HISTORY_REASON_REPLACED = 'vehicle_replaced'

export function isReplacementAgreementReason(reason: string | undefined): boolean {
  return String(reason ?? '').trim().toLowerCase() === AGREEMENT_HISTORY_REASON_REPLACED
}
