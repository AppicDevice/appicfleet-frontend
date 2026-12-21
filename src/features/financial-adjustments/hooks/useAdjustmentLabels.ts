import { useCallback } from 'react'
import { useTranslation } from '@/i18n'

const TYPE_KEYS: Record<string, string> = {
  customer_credit_note: 'financialAdjustments.types.customerCreditNote',
  customer_debit_note: 'financialAdjustments.types.customerDebitNote',
  additional_tax_invoice: 'financialAdjustments.types.additionalTaxInvoice',
  supplier_credit_note: 'financialAdjustments.types.supplierCreditNote',
  supplier_debit_note: 'financialAdjustments.types.supplierDebitNote',
  adjustment_request: 'financialAdjustments.types.adjustmentRequest',
  invoice_correction: 'financialAdjustments.types.invoiceCorrection',
  partial_invoice_reversal: 'financialAdjustments.types.partialInvoiceReversal',
  full_invoice_reversal: 'financialAdjustments.types.fullInvoiceReversal',
}

const APPROVAL_KEYS: Record<string, string> = {
  not_required: 'financialAdjustments.approvalStatus.notRequired',
  pending: 'financialAdjustments.approvalStatus.pending',
  approved: 'financialAdjustments.approvalStatus.approved',
  rejected: 'financialAdjustments.approvalStatus.rejected',
  clarification_requested: 'financialAdjustments.approvalStatus.clarificationRequested',
}

const POSTING_KEYS: Record<string, string> = {
  unposted: 'financialAdjustments.postingStatus.unposted',
  posted: 'financialAdjustments.postingStatus.posted',
  failed: 'financialAdjustments.postingStatus.failed',
}

export function useAdjustmentLabels() {
  const { t } = useTranslation()

  const typeLabel = useCallback(
    (value?: string) => {
      if (!value) return '—'
      const key = TYPE_KEYS[value]
      return key ? t(key as 'financialAdjustments.types.customerCreditNote') : value
    },
    [t],
  )

  const approvalLabel = useCallback(
    (value?: string) => {
      if (!value) return '—'
      const key = APPROVAL_KEYS[value]
      return key ? t(key as 'financialAdjustments.approvalStatus.pending') : value
    },
    [t],
  )

  const postingLabel = useCallback(
    (value?: string) => {
      if (!value) return '—'
      const key = POSTING_KEYS[value]
      return key ? t(key as 'financialAdjustments.postingStatus.posted') : value
    },
    [t],
  )

  return { typeLabel, approvalLabel, postingLabel }
}
