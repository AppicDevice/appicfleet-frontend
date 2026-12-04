import { useTranslation, type MessageKey } from '@/i18n'
import { getContractFormOptions } from '@/features/contracts/utils/contractFormOptions'
import {
  LPO_BILLING,
  LPO_BODY_TYPES,
  LPO_LINE_STATUSES,
  LPO_PAYMENT_TERMS,
  lpoAmounts,
  readLpo,
} from '@/features/contracts/utils/lpoFormState'
import { money } from '@/features/contracts/utils/contractPricing'

const PAYMENT_KEY: Record<string, MessageKey> = {
  due_on_receipt: 'contracts.lpo.payment.dueOnReceipt',
  net_15: 'contracts.lpo.payment.net15',
  net_30: 'contracts.lpo.payment.net30',
  net_45: 'contracts.lpo.payment.net45',
  net_60: 'contracts.lpo.payment.net60',
}

const BASIS_KEY: Record<string, MessageKey> = {
  daily: 'contracts.lpo.basis.daily',
  weekly: 'contracts.lpo.basis.weekly',
  monthly: 'contracts.lpo.basis.monthly',
}

const BODY_KEY: Record<string, MessageKey> = {
  suv: 'contracts.lpo.body.suv',
  sedan: 'contracts.lpo.body.sedan',
  hatchback: 'contracts.lpo.body.hatchback',
  coupe: 'contracts.lpo.body.coupe',
  van: 'contracts.lpo.body.van',
  pickup: 'contracts.lpo.body.pickup',
  bus: 'contracts.lpo.body.bus',
  luxury: 'contracts.lpo.body.luxury',
}

const STATUS_KEY: Record<string, MessageKey> = {
  open: 'contracts.lpo.lineStatus.open',
  on_hold: 'contracts.lpo.lineStatus.onHold',
  closed: 'contracts.lpo.lineStatus.closed',
  returned: 'contracts.lpo.lineStatus.returned',
}

function knownLabel(
  value: string,
  allowed: readonly string[],
  keys: Record<string, MessageKey>,
  t: (key: MessageKey) => string,
) {
  if (!value) return ''
  return allowed.includes(value) ? t(keys[value]!) : value
}

export function ContractLpoSummary({ details }: { details?: Record<string, unknown> }) {
  const { t } = useTranslation()
  const lpo = readLpo(details)
  if (!lpo) return null
  const emirateLabel =
    getContractFormOptions(t).emirateOptions.find((option) => option.value === lpo.emirate)?.label ?? lpo.emirate

  const rows = [
    [t('contracts.form.type'), t('contracts.type.lpo')],
    [t('contracts.form.emirate'), emirateLabel],
    [t('contracts.lpo.lpoNumber'), lpo.lpoNumber],
    [t('contracts.lpo.lpoDate'), lpo.lpoDate],
    [t('contracts.lpo.validUntil'), lpo.validUntil],
    [t('contracts.lpo.paymentTerms'), knownLabel(lpo.paymentTerms, LPO_PAYMENT_TERMS, PAYMENT_KEY, t)],
    [t('contracts.lpo.billingBasis'), knownLabel(lpo.billingBasis, LPO_BILLING, BASIS_KEY, t)],
    [t('contracts.lpo.clientCompanyName'), lpo.clientCompanyName],
    [t('contracts.lpo.clientTradeLicenseNumber'), lpo.clientTradeLicenseNumber],
    [t('contracts.lpo.clientTradeLicenseExpiry'), lpo.clientTradeLicenseExpiry],
    [`${t('contracts.lpo.client')} · ${t('contracts.lpo.trn')}`, lpo.clientTrn],
    [`${t('contracts.lpo.client')} · ${t('contracts.lpo.address')}`, lpo.clientAddress],
    [t('contracts.lpo.supplierCompanyName'), lpo.supplierCompanyName],
    [t('contracts.lpo.supplierTradeLicenseNumber'), lpo.supplierTradeLicenseNumber],
    [t('contracts.lpo.supplierTradeLicenseExpiry'), lpo.supplierTradeLicenseExpiry],
    [`${t('contracts.lpo.supplier')} · ${t('contracts.lpo.trn')}`, lpo.supplierTrn],
    [`${t('contracts.lpo.supplier')} · ${t('contracts.lpo.address')}`, lpo.supplierAddress],
    [t('contracts.lpo.mobile'), lpo.supplierMobile],
    [t('contracts.lpo.email'), lpo.supplierEmail],
    [t('contracts.lpo.costCenter'), lpo.costCenter],
    [t('contracts.lpo.netAmount'), lpo.netAmount ? `${lpo.netAmount} AED` : ''],
    [t('contracts.lpo.vatLine'), lpo.vatAmount ? `${lpo.vatAmount} AED` : ''],
    [t('contracts.lpo.finalTitle'), lpo.amountWithVat ? `${lpo.amountWithVat} AED` : ''],
  ].filter(([, value]) => value)

  return (
    <section className="border-line bg-surface shadow-card grid gap-4 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{t('contracts.lpo.summaryTitle')}</h2>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label} className="grid min-w-0 content-start gap-1">
            <dt className="text-muted text-xs font-medium">{label}</dt>
            <dd className="min-w-0 text-sm font-medium break-words" dir="ltr">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {lpo.vehicles.length ? (
        <div className="grid gap-3">
          <h3 className="text-sm font-semibold">{t('contracts.lpo.vehicles')}</h3>
          <ul className="grid gap-3">
            {lpo.vehicles.map((line, index) => {
              const priced = lpoAmounts(line.amount, line.addVat, line.amountContainsVat)
              const title = [line.plate, line.make, line.model].filter(Boolean).join(' · ') || t('contracts.lpo.vehicleHeading', { index: index + 1 })
              return (
                <li key={line.key} className="border-line grid gap-2 rounded-xl border p-3 sm:grid-cols-2 xl:grid-cols-4">
                  <p className="text-sm font-semibold sm:col-span-2 xl:col-span-4">{title}</p>
                  <Field label={t('contracts.lpo.type')} value={knownLabel(line.vehicleType, LPO_BODY_TYPES, BODY_KEY, t)} />
                  <Field label={t('contracts.lpo.status')} value={knownLabel(line.status, LPO_LINE_STATUSES, STATUS_KEY, t)} />
                  <Field label={t('contracts.lpo.vin')} value={line.vin} />
                  <Field label={t('contracts.lpo.dailyKm')} value={line.dailyKmLimit} />
                  <Field label={t('contracts.lpo.dailyRent')} value={line.dailyRent ? `${line.dailyRent} AED` : ''} />
                  <Field label={t('contracts.lpo.weeklyRent')} value={line.weeklyRent ? `${line.weeklyRent} AED` : ''} />
                  <Field label={t('contracts.lpo.monthlyRent')} value={line.monthlyRent ? `${line.monthlyRent} AED` : ''} />
                  <Field label={t('contracts.lpo.amount')} value={`${line.amount || '0'} AED`} />
                  <Field label={t('contracts.lpo.vatLine')} value={`${money(priced.vat)} AED`} />
                  <Field label={t('contracts.lpo.amountWithVat')} value={`${money(priced.total)} AED`} />
                  <Field label={t('contracts.lpo.startDate')} value={[line.startDate, line.startTime].filter(Boolean).join(' ')} />
                  <Field label={t('contracts.lpo.endDate')} value={[line.endDate, line.endTime].filter(Boolean).join(' ')} />
                  <Field label={t('contracts.lpo.pickup')} value={line.pickupLocation} />
                  <Field label={t('contracts.lpo.dropoff')} value={line.dropoffLocation} />
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <p className="grid gap-0.5">
      <span className="text-muted text-xs">{label}</span>
      <span className="text-sm font-medium" dir="ltr">
        {value}
      </span>
    </p>
  )
}
