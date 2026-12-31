import { Alert } from '@/components/ui/Alert'
import { PdfFileIcon } from '@/components/ui/icons'
import { isReplacementAgreementReason } from '@/features/contracts/constants/agreementHistory'
import type {
  AgreementHistoryEntry,
} from '@/features/contracts/schemas/contract.schema'
import { useTranslation } from '@/i18n'

type ReplacementRow = {
  id: string
  previousPlate: string
  replacementPlate: string
  reason: string
  occurredAt?: string
  previousMileageKm?: number
  previousFuelPercent?: number
  newMileageKm?: number
  newFuelPercent?: number
}

type Props = {
  replacements: readonly ReplacementRow[]
  agreementHistory: readonly AgreementHistoryEntry[]
  formatDateTime: (iso: string) => string
  historyError?: string
  openingHistoryId?: string
  isLoading?: boolean
  onOpenPdf: (historyId: string) => void
}

function matchPdfForReplacement(
  replacement: ReplacementRow,
  history: readonly AgreementHistoryEntry[],
): AgreementHistoryEntry | undefined {
  const pdfRows = history.filter((entry) => isReplacementAgreementReason(entry.reason))
  if (pdfRows.length === 0) return undefined

  const plateHint = `${replacement.previousPlate}-to-${replacement.replacementPlate}`.toLowerCase()
  const byName = pdfRows.find((entry) =>
    entry.originalFilename.toLowerCase().includes(plateHint),
  )
  if (byName) return byName

  if (!replacement.occurredAt) return pdfRows[pdfRows.length - 1]
  const occurred = Date.parse(replacement.occurredAt)
  if (!Number.isFinite(occurred)) return pdfRows[pdfRows.length - 1]

  let best = pdfRows[0]
  let bestDelta = Number.POSITIVE_INFINITY
  for (const entry of pdfRows) {
    const delta = Math.abs(Date.parse(entry.createdAt) - occurred)
    if (delta < bestDelta) {
      best = entry
      bestDelta = delta
    }
  }
  return best
}

/** Right panel: replaced-vehicle records with linked dual-vehicle agreement PDFs. */
export function ContractReplacementHistoryCard({
  replacements,
  agreementHistory,
  formatDateTime,
  historyError,
  openingHistoryId,
  isLoading,
  onOpenPdf,
}: Props) {
  const { t, tm } = useTranslation()
  const rows = [...replacements].reverse()

  return (
    <section className="border-line bg-surface shadow-card grid min-w-0 gap-3 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{t('contracts.sections.replacementHistory')}</h2>
      <p className="text-muted text-xs">{t('contracts.replacementHistory.hint')}</p>
      {historyError ? <Alert tone="danger">{tm(historyError)}</Alert> : null}
      {rows.length ? (
        <div className="border-line overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-control/40 text-muted text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.dateTime')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts.replacementHistory.vehicles')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts.agreementHistory.pdf')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((event) => {
                const pdf = matchPdfForReplacement(event, agreementHistory)
                return (
                  <tr key={event.id} className="border-line border-t">
                    <td className="text-ink px-3 py-2.5" dir="ltr">
                      {event.occurredAt ? formatDateTime(event.occurredAt) : '—'}
                    </td>
                    <td className="text-ink px-3 py-2.5" dir="ltr">
                      <span className="font-medium">{event.previousPlate}</span>
                      <span className="text-muted mx-1.5">→</span>
                      <span className="font-medium">{event.replacementPlate}</span>
                      {event.reason ? (
                        <span className="text-muted mt-0.5 block text-xs">{event.reason}</span>
                      ) : null}
                      {event.previousMileageKm != null || event.previousFuelPercent != null ? (
                        <span className="text-muted mt-0.5 block text-xs">
                          {t('contracts.replacementHistory.originalReadings', {
                            plate: event.previousPlate,
                            km: event.previousMileageKm != null ? String(event.previousMileageKm) : '—',
                            fuel: event.previousFuelPercent != null ? String(event.previousFuelPercent) : '—',
                          })}
                        </span>
                      ) : null}
                      {event.newMileageKm != null || event.newFuelPercent != null ? (
                        <span className="text-muted mt-0.5 block text-xs">
                          {t('contracts.replacementHistory.replacementReadings', {
                            plate: event.replacementPlate,
                            km: event.newMileageKm != null ? String(event.newMileageKm) : '—',
                            fuel: event.newFuelPercent != null ? String(event.newFuelPercent) : '—',
                          })}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      {pdf ? (
                        <button
                          type="button"
                          className="text-brand hover:bg-brand/10 inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium disabled:opacity-60"
                          disabled={Boolean(isLoading && openingHistoryId === pdf.id)}
                          onClick={() => onOpenPdf(pdf.id)}
                          aria-label={t('contracts.agreementHistory.openPdf')}
                          title={t('contracts.agreementHistory.openPdf')}
                        >
                          <PdfFileIcon className="size-5" />
                        </button>
                      ) : (
                        <span className="text-muted text-xs">{t('contracts.replacementHistory.pdfPending')}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted text-sm">{t('contracts.replacementHistory.empty')}</p>
      )}
    </section>
  )
}
