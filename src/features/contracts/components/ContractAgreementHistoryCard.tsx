import { Alert } from '@/components/ui/Alert'
import { PdfFileIcon } from '@/components/ui/icons'
import {
  isContractAgreementHistoryReason,
  isExtensionInvoiceHistoryReason,
  isReplacementAgreementReason,
} from '@/features/contracts/constants/agreementHistory'
import type {
  AgreementHistoryEntry,
  ContractDocument,
} from '@/features/contracts/schemas/contract.schema'
import { useTranslation, type MessageKey } from '@/i18n'

type LegacyDocumentRow = {
  kind: 'document'
  id: string
  createdAt: string
  reason: 'extension_invoice'
  document: ContractDocument
}

type HistoryRow = {
  kind: 'history'
  id: string
  createdAt: string
  reason: string
}

export type AgreementHistoryVariant = 'contract' | 'extended'

type Props = {
  variant: AgreementHistoryVariant
  entries: readonly AgreementHistoryEntry[]
  /** Older extension invoice PDFs still on the contract (kept out of Contract documents). */
  legacyExtensionDocuments?: readonly ContractDocument[]
  formatDateTime: (iso: string) => string
  historyError?: string
  openingHistoryId?: string
  isLoading?: boolean
  onOpenPdf: (historyId: string) => void
  onOpenDocument?: (document: ContractDocument) => void
}

function reasonLabelKey(reason: string): MessageKey {
  const value = String(reason ?? '').trim().toLowerCase()
  if (isExtensionInvoiceHistoryReason(value)) {
    return 'contracts.agreementHistory.reasons.extension_invoice'
  }
  if (value === 'extended') return 'contracts.agreementHistory.reasons.extended'
  if (value === 'created') return 'contracts.agreementHistory.reasons.created'
  if (value === 'updated') return 'contracts.agreementHistory.reasons.updated'
  return 'contracts.agreementHistory.reasons.other'
}

/** Contract history or Extended history PDF panel. */
export function ContractAgreementHistoryCard({
  variant,
  entries,
  legacyExtensionDocuments = [],
  formatDateTime,
  historyError,
  openingHistoryId,
  isLoading,
  onOpenPdf,
  onOpenDocument,
}: Props) {
  const { t, tm } = useTranslation()
  const titleKey: MessageKey =
    variant === 'extended'
      ? 'contracts.sections.extendedHistory'
      : 'contracts.sections.agreementHistory'
  const emptyKey: MessageKey =
    variant === 'extended'
      ? 'contracts.agreementHistory.emptyExtended'
      : 'contracts.agreementHistory.empty'

  const historyRows: HistoryRow[] = entries
    .filter((entry) => {
      if (isReplacementAgreementReason(entry.reason)) return false
      if (variant === 'extended') return isExtensionInvoiceHistoryReason(entry.reason)
      return isContractAgreementHistoryReason(entry.reason)
    })
    .map((entry) => ({
      kind: 'history' as const,
      id: entry.id,
      createdAt: entry.createdAt,
      reason: entry.reason,
    }))

  const legacyRows: LegacyDocumentRow[] =
    variant === 'extended'
      ? legacyExtensionDocuments.map((document) => ({
          kind: 'document' as const,
          id: document.id,
          createdAt: document.createdAt,
          reason: 'extension_invoice' as const,
          document,
        }))
      : []

  const rows = [...historyRows, ...legacyRows].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  )

  return (
    <section className="border-line bg-surface shadow-card grid min-w-0 gap-3 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{t(titleKey)}</h2>
      {historyError ? <Alert tone="danger">{tm(historyError)}</Alert> : null}
      {rows.length ? (
        <div className="border-line overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-control/40 text-muted text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.dateTime')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.document')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.pdf')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={`${entry.kind}:${entry.id}`} className="border-line border-t">
                  <td className="text-ink px-3 py-2.5" dir="ltr">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="text-ink px-3 py-2.5">
                    {t(reasonLabelKey(entry.reason))}
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      className="text-brand hover:bg-brand/10 inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium disabled:opacity-60"
                      disabled={Boolean(isLoading && openingHistoryId === entry.id)}
                      onClick={() => {
                        if (entry.kind === 'history') onOpenPdf(entry.id)
                        else onOpenDocument?.(entry.document)
                      }}
                      aria-label={t('contracts.agreementHistory.openPdf')}
                      title={t('contracts.agreementHistory.openPdf')}
                    >
                      <PdfFileIcon className="size-5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted text-sm">{t(emptyKey)}</p>
      )}
    </section>
  )
}
