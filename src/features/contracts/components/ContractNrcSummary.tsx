import { useTranslation } from '@/i18n'
import {
  isNrcReason,
  NRC_REASON_KEYS,
  readNrc,
} from '@/features/contracts/utils/nrcFormState'

export function ContractNrcSummary({ details }: { details?: Record<string, unknown> }) {
  const { t } = useTranslation()
  const nrc = readNrc(details)
  if (!nrc) return null

  const reasonLabel = nrc.reason
    ? isNrcReason(nrc.reason)
      ? t(NRC_REASON_KEYS[nrc.reason])
      : nrc.reason
    : ''

  const rows = [
    [t('contracts.form.type'), t('contracts.type.non_revenue')],
    [t('contracts.form.staffDriver'), nrc.staffDriverName],
    [t('contracts.nrc.reason'), reasonLabel],
    [t('contracts.nrc.remarks'), nrc.remarks],
  ].filter(([, value]) => value)

  return (
    <section className="border-line bg-surface shadow-card grid gap-4 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{t('contracts.nrc.summaryTitle')}</h2>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label} className="grid min-w-0 content-start gap-1">
            <dt className="text-muted text-xs font-medium">{label}</dt>
            <dd className="min-w-0 text-sm font-medium break-words" dir="auto">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
