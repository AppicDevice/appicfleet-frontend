import { Alert } from '@/components/ui/Alert'
import { PdfFileIcon } from '@/components/ui/icons'
import { isReplacementAgreementReason } from '@/features/contracts/constants/agreementHistory'
import type { AgreementHistoryEntry } from '@/features/contracts/schemas/contract.schema'
import { useTranslation } from '@/i18n'

type Props = {
  entries: readonly AgreementHistoryEntry[]
  formatDateTime: (iso: string) => string
  historyError?: string
  openingHistoryId?: string
  isLoading?: boolean
  onOpenPdf: (historyId: string) => void
}

/** Left panel: standard rental agreement PDF history (excludes replacement PDFs). */
export function ContractAgreementHistoryCard({
  entries,
  formatDateTime,
  historyError,
  openingHistoryId,
  isLoading,
  onOpenPdf,
}: Props) {
  const { t, tm } = useTranslation()
  const rows = entries.filter((entry) => !isReplacementAgreementReason(entry.reason))

  return (
    <section className="border-line bg-surface shadow-card grid min-w-0 gap-3 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{t('contracts.sections.agreementHistory')}</h2>
      {historyError ? <Alert tone="danger">{tm(historyError)}</Alert> : null}
      {rows.length ? (
        <div className="border-line overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-control/40 text-muted text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.dateTime')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.pdf')}</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((entry) => (
                <tr key={entry.id} className="border-line border-t">
                  <td className="text-ink px-3 py-2.5" dir="ltr">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      className="text-brand hover:bg-brand/10 inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium disabled:opacity-60"
                      disabled={Boolean(isLoading && openingHistoryId === entry.id)}
                      onClick={() => onOpenPdf(entry.id)}
                      aria-label={t('contracts.agreementHistory.openPdf')}
                    >
                      <PdfFileIcon className="size-5" />
                      <span>{t('contracts.agreementHistory.openPdf')}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted text-sm">{t('contracts.agreementHistory.empty')}</p>
      )}
    </section>
  )
}
