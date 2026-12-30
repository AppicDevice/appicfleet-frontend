import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { formatInZone, partsInZone, zonedLocalToUtc } from '@/features/bookings/utils/zonedTime'
import { useContractAddons } from '@/features/addons/hooks/useContractAddons'
import { Check } from '@/features/contracts/components/ContractFormFields'
import type { ContractDetail } from '@/features/contracts/schemas/contract.schema'
import { getContractFormOptions } from '@/features/contracts/utils/contractFormOptions'
import { extensionAddonsTotalFromDetails } from '@/features/contracts/utils/extensionAddons'
import {
  computeContractTotals,
  extensionRentalAmount,
  money,
  periodDayBasis,
  toNumber,
  type RentalPeriod,
} from '@/features/contracts/utils/contractPricing'
import { useGetApplicableTaxQuery } from '@/features/tax/api/taxApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  loading?: boolean
  contract: ContractDetail
  timeZone: string
  locale: string
  onClose: () => void
  onSubmit: (body: {
    startsAt: string
    endsAt: string
    renewalConsent: true
    rentalPeriod: RentalPeriod
    unitAmount: string
    addVat?: boolean
    amountContainsVat?: boolean
    idempotencyKey: string
  }) => void
}

function detailText(details: Record<string, unknown> | undefined, key: string): string {
  const value = details?.[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function detailFlag(details: Record<string, unknown> | undefined, key: string): boolean {
  return details?.[key] === true
}

function resolvePeriod(details: Record<string, unknown> | undefined): RentalPeriod {
  const raw = detailText(details, 'rentalPeriod').toLowerCase()
  if (raw === 'weekly' || raw === 'monthly' || raw === 'yearly' || raw === 'custom') return raw
  return 'daily'
}

function toLocalInput(iso: string, timeZone: string): string {
  const parts = partsInZone(iso, timeZone)
  if (!parts.date || !parts.time) return ''
  return `${parts.date}T${parts.time}`
}

function parseLocalInput(value: string, timeZone: string): Date | null {
  const [date, time] = value.split('T')
  if (!date || !time) return null
  const instant = zonedLocalToUtc(date, time, timeZone)
  return Number.isNaN(instant.getTime()) ? null : instant
}

export function ContractExtendDialog({
  open,
  loading = false,
  contract,
  timeZone,
  locale,
  onClose,
  onSubmit,
}: Props) {
  const { t, tm } = useTranslation()
  const formOptions = getContractFormOptions(t)
  const currency = String(contract.currency || 'AED')
  const [currentEndsAt, setCurrentEndsAt] = useState(contract.endsAt)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const contractAddons = useContractAddons({
    open,
    organizationId: contract.organizationId,
  })

  const [newEndLocal, setNewEndLocal] = useState('')
  const [rentalPeriod, setRentalPeriod] = useState<RentalPeriod>('daily')
  const [unitAmount, setUnitAmount] = useState('')
  const [addVat, setAddVat] = useState(false)
  const [amountContainsVat, setAmountContainsVat] = useState(false)
  const [formError, setFormError] = useState<string>()
  const applicableTaxQuery = useGetApplicableTaxQuery(
    {
      legalEntityId: contract.legalEntityId,
      vatApplicable: true,
      organizationId: contract.organizationId,
    },
    { skip: !open || !contract.legalEntityId, refetchOnMountOrArgChange: true },
  )
  const configuredVatRatePercent = Number.parseFloat(applicableTaxQuery.data?.taxRatePercent ?? '')
  const vatSelected = addVat || amountContainsVat
  const vatRateReady =
    Boolean(applicableTaxQuery.data?.ready) && Number.isFinite(configuredVatRatePercent)
  const vatRatePercent = vatSelected && vatRateReady ? configuredVatRatePercent : 0

  useEffect(() => {
    if (!open) return
    setCurrentEndsAt(contract.endsAt)
    setIdempotencyKey(crypto.randomUUID())
    setNewEndLocal(toLocalInput(contract.endsAt, timeZone))
    setRentalPeriod(resolvePeriod(contract.details))
    setUnitAmount('')
    setAddVat(detailFlag(contract.details, 'addVat'))
    setAmountContainsVat(detailFlag(contract.details, 'amountContainsVat'))
    setFormError(undefined)
    // Freeze the extension window and retry key for this dialog session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const preview = useMemo(() => {
    const ends = parseLocalInput(newEndLocal, timeZone)
    const starts = new Date(currentEndsAt)
    if (!ends || Number.isNaN(starts.getTime()) || !(ends.getTime() > starts.getTime())) {
      return null
    }
    const days = Math.max(1, Math.ceil((ends.getTime() - starts.getTime()) / (24 * 60 * 60 * 1000)))
    const rate = toNumber(unitAmount)
    const customPeriodDays = Number.parseInt(String(contract.details?.customPeriodDays ?? '1'), 10) || 1
    const rentalAmount = extensionRentalAmount(rate, days, rentalPeriod, customPeriodDays)
    const dailyRate =
      rentalPeriod === 'daily' ? rate : rate > 0 ? rate / periodDayBasis(rentalPeriod, customPeriodDays) : 0
    const periodAddons = extensionAddonsTotalFromDetails(contract.details, days, rentalPeriod, {
      babySeats: contractAddons.babySeats,
      insurance: contractAddons.insurance,
      protectionOptions: contractAddons.protectionOptions,
      customExtras: contractAddons.customExtras,
    })
    // VAT is always calculated on the combined total (rental + add-ons).
    const pricing = computeContractTotals({
      rate,
      units: days,
      amountOverride: money(rentalAmount),
      extrasTotal: periodAddons,
      addVat,
      amountContainsVat,
      vatRatePercent,
    })
    return {
      starts,
      ends,
      days,
      rate,
      dailyRate,
      periodAddons,
      ...pricing,
      rentalAmount,
    }
  }, [
    newEndLocal,
    timeZone,
    currentEndsAt,
    rentalPeriod,
    unitAmount,
    addVat,
    amountContainsVat,
    vatRatePercent,
    contract.details,
    contractAddons.babySeats,
    contractAddons.insurance,
    contractAddons.protectionOptions,
    contractAddons.customExtras,
  ])

  function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    if (!preview) {
      setFormError(t('contracts.extend.invalidEnd'))
      return
    }
    if (!(preview.rate > 0)) {
      setFormError(t('contracts.extend.unitAmountRequired'))
      return
    }
    onSubmit({
      startsAt: currentEndsAt,
      endsAt: preview.ends.toISOString(),
      renewalConsent: true,
      rentalPeriod,
      unitAmount: money(preview.rate),
      addVat,
      amountContainsVat,
      idempotencyKey,
    })
  }

  const unitLabel =
    rentalPeriod === 'weekly'
      ? t('contracts.form.periodWeekly')
      : rentalPeriod === 'monthly'
        ? t('contracts.form.periodMonthly')
        : rentalPeriod === 'yearly'
          ? t('contracts.form.periodYearly')
          : rentalPeriod === 'custom'
            ? t('contracts.form.periodCustom')
            : t('contracts.form.periodDaily')

  return (
    <Modal open={open} title={t('contracts.extend.title')} onClose={onClose} size="wide">
      <form className="grid gap-4" onSubmit={submit}>
        <Alert tone="info">{t('contracts.extendConsentHint')}</Alert>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('contracts.extend.currentEnd')}
            value={formatInZone(currentEndsAt, timeZone, locale)}
            readOnly
            dir="ltr"
          />
          <Input
            label={t('contracts.extend.newEnd')}
            type="datetime-local"
            value={newEndLocal}
            onChange={(event) => setNewEndLocal(event.target.value)}
            required
            dir="ltr"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t('contracts.form.rentalPeriod')}
            value={rentalPeriod}
            onChange={(event) => setRentalPeriod(event.target.value as RentalPeriod)}
            options={formOptions.rentalPeriodOptions}
          />
          <Input
            label={t('contracts.extend.unitAmount')}
            value={unitAmount}
            onChange={(event) => setUnitAmount(event.target.value)}
            numeric="decimal"
            placeholder="0.00"
            required
            dir="ltr"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Check
            label={t('contracts.form.addVat')}
            checked={addVat}
            onChange={(value) => {
              setAddVat(value)
              if (value) setAmountContainsVat(false)
            }}
          />
          <Check
            label={t('contracts.form.amountContainsVat')}
            checked={amountContainsVat}
            onChange={(value) => {
              setAmountContainsVat(value)
              if (value) setAddVat(false)
            }}
          />
        </div>

        {vatSelected && applicableTaxQuery.isFetching && !vatRateReady ? (
          <p className="text-muted text-sm">{t('contracts.form.taxRateLoading')}</p>
        ) : null}
        {vatSelected && vatRateReady ? (
          <p className="text-muted text-sm">
            {t('contracts.form.configuredVatRate', {
              rate: applicableTaxQuery.data?.taxRatePercent ?? '0.00',
            })}
          </p>
        ) : null}
        {vatSelected &&
        (applicableTaxQuery.isError || (applicableTaxQuery.data && !applicableTaxQuery.data.ready)) ? (
          <Alert tone="danger">
            {applicableTaxQuery.data?.message ??
              tm(normalizeApiError(applicableTaxQuery.error).message) ??
              t('tax.settings.incomplete')}
          </Alert>
        ) : null}

        <p className="text-muted text-sm">{t('contracts.extend.chargesHint')}</p>

        <div className="border-line bg-canvas/60 grid gap-2 rounded-xl border p-4 text-sm" aria-live="polite">
          <p className="font-medium">{t('contracts.extend.previewTitle')}</p>
          {preview ? (
            <>
              <PreviewRow
                label={t('contracts.extend.invoicePeriod')}
                value={`${formatInZone(preview.starts.toISOString(), timeZone, locale)} → ${formatInZone(preview.ends.toISOString(), timeZone, locale)}`}
              />
              <PreviewRow label={t('contracts.extend.days')} value={String(preview.days)} />
              <PreviewRow
                label={t('contracts.extend.unitAmount')}
                value={`${money(preview.rate)} ${currency} / ${unitLabel.toLowerCase()}`}
              />
              {rentalPeriod !== 'daily' ? (
                <PreviewRow
                  label={t('contracts.extend.dailyEquivalent')}
                  value={`${money(preview.dailyRate)} ${currency}`}
                />
              ) : null}
              <PreviewRow
                label={t('contracts.extend.rentalAmount')}
                value={`${money(preview.rentalAmount)} ${currency}`}
              />
              {preview.periodAddons > 0 ? (
                <PreviewRow
                  label={t('contracts.form.addons')}
                  value={`${money(preview.periodAddons)} ${currency}`}
                />
              ) : null}
              <PreviewRow
                label={t('contracts.extend.taxableTotal')}
                value={`${money(preview.taxableBase)} ${currency}`}
              />
              {amountContainsVat ? (
                <PreviewRow
                  label={t('contracts.form.amountExcludingVat')}
                  value={`${money(preview.net)} ${currency}`}
                />
              ) : null}
              <PreviewRow
                label={t('contracts.form.vatLine', {
                  rate: vatSelected && vatRateReady ? String(configuredVatRatePercent) : '0',
                })}
                value={`${money(preview.vat)} ${currency}`}
              />
              <div className="border-line border-t pt-2">
                <PreviewRow
                  label={t('contracts.form.total')}
                  value={`${money(preview.total)} ${currency}`}
                  strong
                />
              </div>
              {!(preview.rate > 0) ? (
                <p className="text-muted mt-1">{t('contracts.extend.unitAmountRequired')}</p>
              ) : null}
            </>
          ) : (
            <p className="text-muted">{t('contracts.extend.previewEmpty')}</p>
          )}
        </div>

        {loading ? <Alert tone="info">{t('contracts.actions.processing')}</Alert> : null}
        {formError ? <Alert tone="danger">{formError}</Alert> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={loading} disabled={!preview || !(preview.rate > 0)}>
            {t('contracts.actions.extend')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function PreviewRow({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={strong ? 'font-semibold' : undefined} dir="ltr">
        {value}
      </span>
    </div>
  )
}
