import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { FuelIcon, GaugeIcon } from '@/components/ui/icons'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import {
  useGetVehicleInspectionsQuery,
  useGetVehicleQuery,
  useGetVehiclesQuery,
} from '@/features/vehicles/api/vehiclesApi'
import {
  money,
  previewReplacementBilling,
  resolveOriginalRentalFromDetails,
  toNumber,
  type AdditionalCalcType,
  type ReplacementBillingMethod,
} from '@/features/contracts/utils/replacementBilling'
import type { RentalPeriod } from '@/features/contracts/utils/contractPricing'
import { useTranslation, type MessageKey } from '@/i18n'
import { cn } from '@/utils/cn'

const MS_PER_DAY_LOCAL = 24 * 60 * 60 * 1000

const OTHER_CHARGE_TYPES = [
  'fuel',
  'mileage',
  'cleaning',
  'damage',
  'toll',
  'other',
] as const

export type ReplaceOtherCharge = {
  type: string
  amount: string
}

export type ReplaceVehicleSubmitBody = {
  vehicleId: string
  occurredAt: string
  reason: string
  replacementKind: 'temporary' | 'permanent'
  previousVehicleStatus?: 'available' | 'reserved' | 'maintenance' | 'inspection' | 'out_of_service'
  newMileageKm: number
  mileageKm: number
  newFuelPercent: number
  previousMileageKm: number
  previousFuelPercent: number
  previousDamageNotes?: string
  previousOtherNotes?: string
  notes?: string
  /** First charge kept for older clients; prefer otherCharges. */
  otherChargeType?: string
  otherChargeAmount?: string
  otherCharges?: ReplaceOtherCharge[]
  billingMethod: 'adjust_amount' | 'additional_amount' | 'recalculate'
  additionalCalcType?: 'fixed' | 'daily' | 'weekly' | 'monthly'
  additionalAmount?: string
  replacementUnitRate?: string
  expectedReturnAt?: string
  replacementBillingReason?: string
  idempotencyKey: string
}

type OtherChargeRow = {
  id: string
  type: string
  amount: string
}

function createOtherChargeRow(): OtherChargeRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: '',
    amount: '',
  }
}

function latestInspectionReading(items: Record<string, unknown>[] | undefined): {
  mileageKm?: number
  fuelPercent?: number
} {
  for (const item of items ?? []) {
    const mileageKm = typeof item.mileageKm === 'number' ? item.mileageKm : Number(item.mileageKm)
    const fuelPercent = typeof item.fuelPercent === 'number' ? item.fuelPercent : Number(item.fuelPercent)
    const reading: { mileageKm?: number; fuelPercent?: number } = {}
    if (Number.isFinite(mileageKm)) reading.mileageKm = mileageKm
    if (Number.isFinite(fuelPercent)) reading.fuelPercent = fuelPercent
    if (reading.mileageKm != null || reading.fuelPercent != null) return reading
  }
  return {}
}

function maxMileage(...values: Array<number | undefined>): number | undefined {
  const finite = values.filter((value): value is number => value != null && Number.isFinite(value))
  return finite.length ? Math.max(...finite) : undefined
}

type ContractReplaceVehicleDialogProps = {
  open: boolean
  loading?: boolean
  organizationId?: string
  currentVehicleId?: string
  currentPlate?: string
  currentVehicleName?: string
  handoverMileageKm?: number
  handoverFuelPercent?: number
  currency?: string
  /** Remaining assignment window — used to list only vehicles free for that period. */
  availableFrom?: string
  availableTo?: string
  /** Contract context for billing preview. */
  contractNumber?: string
  contractStartsAt?: string
  contractEndsAt?: string
  contractDetails?: Record<string, unknown>
  onClose: () => void
  onSubmit: (body: ReplaceVehicleSubmitBody) => void
}

function FieldLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <span className="text-ink text-sm font-medium">
      {children}
      {required ? <span className="text-danger ms-0.5">*</span> : null}
    </span>
  )
}

function clampFuelPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

/** Draggable fuel line — drag the handle (or click the track) to set 0–100%. */
function FuelLine({
  label,
  value,
  onChange,
  required,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const percent = clampFuelPercent(Number(value))

  const setFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current
      if (!track) return
      const rect = track.getBoundingClientRect()
      if (rect.width <= 0) return
      const ratio = (clientX - rect.left) / rect.width
      onChange(String(clampFuelPercent(ratio * 100)))
    },
    [onChange],
  )

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    setFromClientX(event.clientX)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    setFromClientX(event.clientX)
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div className="grid gap-1.5">
      <FieldLabel required={required}>{label}</FieldLabel>
      <div className="border-line bg-surface flex h-10 items-center gap-2 rounded-xl border px-3">
        <FuelIcon className="text-muted size-4 shrink-0" aria-hidden />
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}%`}
          className="relative h-8 min-w-0 flex-1 cursor-pointer touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
              event.preventDefault()
              onChange(String(clampFuelPercent(percent + 1)))
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
              event.preventDefault()
              onChange(String(clampFuelPercent(percent - 1)))
            } else if (event.key === 'Home') {
              event.preventDefault()
              onChange('0')
            } else if (event.key === 'End') {
              event.preventDefault()
              onChange('100')
            }
          }}
        >
          <div className="bg-control absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full">
            <div
              className="bg-brand h-full rounded-full"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div
            className="border-brand bg-surface absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm"
            style={{ left: `${percent}%` }}
            aria-hidden
          />
        </div>
        <span className="text-ink text-sm font-medium tabular-nums" dir="ltr">
          {percent}%
        </span>
      </div>
      <input type="hidden" value={String(percent)} required={required} readOnly />
    </div>
  )
}

function KmInput({
  label,
  value,
  onChange,
  required,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  return (
    <label className="grid gap-1.5">
      <FieldLabel required={required}>{label}</FieldLabel>
      <div className="border-line bg-surface flex h-10 items-center gap-2 rounded-xl border px-3">
        <GaugeIcon className="text-muted size-4 shrink-0" />
        <input
          className="text-ink h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ''))}
          inputMode="numeric"
          required={required}
          dir="ltr"
        />
      </div>
    </label>
  )
}

export function ContractReplaceVehicleDialog({
  open,
  loading = false,
  organizationId,
  currentVehicleId,
  currentPlate,
  currentVehicleName,
  handoverMileageKm,
  handoverFuelPercent,
  currency = 'AED',
  availableFrom,
  availableTo,
  contractNumber,
  contractStartsAt,
  contractEndsAt,
  contractDetails,
  onClose,
  onSubmit,
}: ContractReplaceVehicleDialogProps) {
  const { t } = useTranslation()
  const [replaceKind, setReplaceKind] = useState<'temporary' | 'permanent'>('permanent')
  const [previousVehicleStatus, setPreviousVehicleStatus] = useState<
    NonNullable<ReplaceVehicleSubmitBody['previousVehicleStatus']>
  >('available')
  const [newVehicleId, setNewVehicleId] = useState('')
  const [kmOut, setKmOut] = useState('')
  const [fuelOut, setFuelOut] = useState('')
  const [kmIn, setKmIn] = useState(handoverMileageKm != null ? String(handoverMileageKm) : '')
  const [fuelIn, setFuelIn] = useState(
    handoverFuelPercent != null ? String(handoverFuelPercent) : '',
  )
  const appliedOriginalReadings = useRef(false)
  const appliedReplacementId = useRef('')
  const [hasDamage, setHasDamage] = useState(false)
  const [damageNotes, setDamageNotes] = useState('')
  const [otherCharges, setOtherCharges] = useState<OtherChargeRow[]>([createOtherChargeRow()])
  const [billingMethod, setBillingMethod] = useState<ReplacementBillingMethod>('adjust_amount')
  const [additionalCalcType, setAdditionalCalcType] = useState<AdditionalCalcType>('fixed')
  const [additionalAmount, setAdditionalAmount] = useState('')
  const [replacementUnitRate, setReplacementUnitRate] = useState('')
  const [expectedReturnLocal, setExpectedReturnLocal] = useState('')
  const [billingReason, setBillingReason] = useState('')
  const [formError, setFormError] = useState<string>()
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString())
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const otherTypeListId = 'replacement-other-charge-types'
  // Freeze "from now" when the dialog opens so the query key stays stable while open.
  const [windowFrom, setWindowFrom] = useState<string | undefined>(availableFrom)
  useEffect(() => {
    if (!open) {
      setWindowFrom(undefined)
      return
    }
    setWindowFrom(availableFrom ?? new Date().toISOString())
  }, [open, availableFrom])
  const windowTo = availableTo
  const hasAvailabilityWindow = Boolean(windowFrom && windowTo)

  const originalVehicleQuery = useGetVehicleQuery(currentVehicleId ?? '', {
    skip: !open || !currentVehicleId,
  })
  const originalInspectionsQuery = useGetVehicleInspectionsQuery(currentVehicleId ?? '', {
    skip: !open || !currentVehicleId,
  })
  const replacementVehicleQuery = useGetVehicleQuery(newVehicleId, {
    skip: !open || !newVehicleId,
  })
  const replacementInspectionsQuery = useGetVehicleInspectionsQuery(newVehicleId, {
    skip: !open || !newVehicleId,
  })
  const originalInspection = latestInspectionReading(originalInspectionsQuery.data?.items)
  const replacementInspection = latestInspectionReading(replacementInspectionsQuery.data?.items)
  const originalLatestMileage = maxMileage(
    originalVehicleQuery.data?.mileageKm,
    originalInspection.mileageKm,
    handoverMileageKm,
  )
  const originalLatestFuel = handoverFuelPercent ?? originalInspection.fuelPercent
  const replacementLatestMileage = maxMileage(
    replacementVehicleQuery.data?.mileageKm,
    replacementInspection.mileageKm,
  )
  const replacementLatestFuel = replacementInspection.fuelPercent
  const vehiclesQuery = useGetVehiclesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'available',
      sort: 'plateNumber',
      order: 'asc',
      ...(hasAvailabilityWindow
        ? { availableFrom: windowFrom, availableTo: windowTo }
        : {}),
    },
    { skip: !open || !organizationId || !hasAvailabilityWindow },
  )

  const vehicleOptions = useMemo(() => {
    const items = (vehiclesQuery.data?.items ?? []).filter(
      (vehicle) => vehicle.id !== currentVehicleId,
    )
    return [
      { value: '', label: t('contracts.form.replacementSelectVehicle') },
      ...items.map((vehicle) => {
        const name = [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')
        return {
          value: vehicle.id,
          label: name ? `${vehicle.plateNumber} · ${name}` : vehicle.plateNumber,
        }
      }),
    ]
  }, [vehiclesQuery.data?.items, currentVehicleId, t])

  const currentVehicleLabel =
    currentPlate || currentVehicleName
      ? `${currentPlate || '—'}${currentVehicleName ? ` · ${currentVehicleName}` : ''}`
      : t('contracts.form.replacementPreviousUnknown')

  const resetAndClose = () => {
    setFormError(undefined)
    onClose()
  }

  useEffect(() => {
    if (!open) return
    setReplaceKind('permanent')
    setPreviousVehicleStatus('available')
    setNewVehicleId('')
    setKmOut('')
    setFuelOut('')
    setKmIn(handoverMileageKm != null ? String(handoverMileageKm) : '')
    setFuelIn(handoverFuelPercent != null ? String(handoverFuelPercent) : '')
    appliedOriginalReadings.current = false
    appliedReplacementId.current = ''
    setHasDamage(false)
    setDamageNotes('')
    setOtherCharges([createOtherChargeRow()])
    setBillingMethod('adjust_amount')
    setAdditionalCalcType('fixed')
    setAdditionalAmount('')
    setReplacementUnitRate(String(contractDetails?.dailyRate ?? ''))
    setExpectedReturnLocal('')
    setBillingReason('')
    setFormError(undefined)
    setOccurredAt(new Date().toISOString())
    setIdempotencyKey(crypto.randomUUID())
    // Keep the retry key and replacement time stable while this dialog stays open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open || appliedOriginalReadings.current) return
    if (originalVehicleQuery.isFetching || originalInspectionsQuery.isFetching) return
    if (originalLatestMileage == null && originalLatestFuel == null) return
    if (originalLatestMileage != null) setKmIn(String(originalLatestMileage))
    if (originalLatestFuel != null) setFuelIn(String(originalLatestFuel))
    appliedOriginalReadings.current = true
  }, [
    open,
    originalInspectionsQuery.isFetching,
    originalLatestFuel,
    originalLatestMileage,
    originalVehicleQuery.isFetching,
  ])

  useEffect(() => {
    if (!open || !newVehicleId) return
    if (appliedReplacementId.current === newVehicleId) return
    if (replacementVehicleQuery.isFetching || replacementInspectionsQuery.isFetching) return
    if (replacementLatestMileage != null) setKmOut(String(replacementLatestMileage))
    else setKmOut('')
    if (replacementLatestFuel != null) setFuelOut(String(Math.round(replacementLatestFuel)))
    else setFuelOut('')
    appliedReplacementId.current = newVehicleId
  }, [
    open,
    newVehicleId,
    replacementInspectionsQuery.isFetching,
    replacementLatestFuel,
    replacementLatestMileage,
    replacementVehicleQuery.isFetching,
  ])

  const rentalPeriod = useMemo<RentalPeriod>(() => {
    const raw = String(contractDetails?.rentalPeriod ?? 'daily').toLowerCase()
    if (raw === 'weekly' || raw === 'monthly' || raw === 'yearly' || raw === 'custom') return raw
    return 'daily'
  }, [contractDetails?.rentalPeriod])

  const billingPreview = useMemo(() => {
    if (!contractStartsAt || !contractEndsAt) return null
    const totalDays = Math.max(
      1,
      Math.ceil((Date.parse(contractEndsAt) - Date.parse(contractStartsAt)) / MS_PER_DAY_LOCAL),
    )
    const original = resolveOriginalRentalFromDetails(contractDetails, totalDays, rentalPeriod)
    const otherTotal = otherCharges.reduce((sum, row) => {
      const amount = toNumber(row.amount)
      return sum + (row.type.trim() && amount > 0 ? amount : 0)
    }, 0)
    const pricing =
      contractDetails?.replacementPricing && typeof contractDetails.replacementPricing === 'object'
        ? (contractDetails.replacementPricing as {
            originalUnitRate?: string
            segments?: Array<{
              startsAt: string
              endsAt: string
              unitRate: string
              rentalPeriod?: string
              agreedAmount?: string
            }>
          })
        : undefined
    return previewReplacementBilling({
      billingMethod,
      contractStartsAt,
      contractEndsAt: availableTo || contractEndsAt,
      occurredAt,
      originalRentalAmount: original,
      originalUnitRate: toNumber(String(pricing?.originalUnitRate ?? contractDetails?.originalDailyRate ?? contractDetails?.dailyRate ?? '0')),
      rentalPeriod,
      replacementUnitRate: toNumber(replacementUnitRate || String(pricing?.originalUnitRate ?? contractDetails?.dailyRate ?? '0')),
      segments: pricing?.segments,
      additionalCalcType,
      additionalAmount: toNumber(additionalAmount),
      addVat: contractDetails?.addVat === true || contractDetails?.addVat === 'true',
      amountContainsVat:
        contractDetails?.amountContainsVat === true || contractDetails?.amountContainsVat === 'true',
      otherChargesTotal: otherTotal,
    })
  }, [
    contractStartsAt,
    contractEndsAt,
    availableTo,
    contractDetails,
    rentalPeriod,
    billingMethod,
    additionalCalcType,
    additionalAmount,
    replacementUnitRate,
    otherCharges,
    occurredAt,
  ])

  return (
    <Modal
      open={open}
      title={t('contracts.form.replacementTitle')}
      description={t('contracts.form.replacementSubtitle')}
      onClose={resetAndClose}
      size="wide"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={resetAndClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="contract-replace-vehicle-form" loading={loading}>
            <ArrowLeftRight className="size-4" strokeWidth={2} aria-hidden />
            {t('contracts.form.replacementRecoverReplace')}
          </Button>
        </div>
      }
    >
      <form
        id="contract-replace-vehicle-form"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setFormError(undefined)

          if (!newVehicleId) {
            setFormError(t('contracts.form.replacementSelectVehicleRequired'))
            return
          }

          const nextKm = Number(kmOut)
          const nextFuel = Number(fuelOut)
          const previousKm = Number(kmIn)
          const previousFuel = Number(fuelIn)

          if (!kmOut.trim() || !Number.isFinite(nextKm) || nextKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmOut'))
            return
          }
          if (!fuelOut.trim() || !Number.isFinite(nextFuel) || nextFuel < 0 || nextFuel > 100) {
            setFormError(t('contracts.form.replacementInvalidFuel'))
            return
          }
          if (replacementLatestMileage != null && nextKm < replacementLatestMileage) {
            setFormError(t('contracts.form.replacementKmOutBelowVehicle'))
            return
          }
          if (!kmIn.trim() || !Number.isFinite(previousKm) || previousKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmIn'))
            return
          }
          if (!fuelIn.trim() || !Number.isFinite(previousFuel) || previousFuel < 0 || previousFuel > 100) {
            setFormError(t('contracts.form.replacementInvalidFuel'))
            return
          }
          if (handoverMileageKm != null && previousKm < handoverMileageKm) {
            setFormError(t('contracts.updateContract.kmInBeforeOut'))
            return
          }
          if (hasDamage && !damageNotes.trim()) {
            setFormError(t('contracts.form.replacementDamageRequired'))
            return
          }

          if (billingMethod === 'additional_amount') {
            if (!additionalAmount.trim() || !/^\d+(\.\d{1,2})?$/.test(additionalAmount) || Number(additionalAmount) <= 0) {
              setFormError(t('contracts.form.replacementBillingAdditionalRequired'))
              return
            }
          }
          if (billingMethod === 'recalculate') {
            if (
              replacementUnitRate.trim() &&
              (!/^\d+(\.\d{1,2})?$/.test(replacementUnitRate) || Number(replacementUnitRate) < 0)
            ) {
              setFormError(t('contracts.form.replacementBillingRateInvalid'))
              return
            }
          }
          if (replaceKind === 'temporary' && expectedReturnLocal) {
            const expectedMs = Date.parse(expectedReturnLocal)
            if (!Number.isFinite(expectedMs) || expectedMs <= Date.now()) {
              setFormError(t('contracts.form.replacementExpectedReturnInvalid'))
              return
            }
          }

          const filledOtherCharges = otherCharges
            .map((row) => ({
              type: row.type.trim(),
              amount: row.amount.trim(),
            }))
            .filter((row) => row.type || row.amount)

          for (const row of filledOtherCharges) {
            if (!row.type) {
              setFormError(t('contracts.form.replacementOtherChargeTypeRequired'))
              return
            }
            if (!row.amount || !/^\d+(\.\d{1,2})?$/.test(row.amount) || Number(row.amount) <= 0) {
              setFormError(t('contracts.form.replacementOtherAmountRequired'))
              return
            }
          }

          const otherSummary = filledOtherCharges
            .map((row) => `${row.type}: ${row.amount} ${currency}`)
            .join('; ')
          const reason =
            billingReason.trim() ||
            damageNotes.trim() ||
            (otherSummary
              ? `Replacement other charge: ${otherSummary}`
              : 'Vehicle recovered and replaced')

          onSubmit({
            vehicleId: newVehicleId,
            occurredAt,
            idempotencyKey,
            reason,
            replacementKind: replaceKind,
            previousVehicleStatus: hasDamage ? 'inspection' : previousVehicleStatus,
            newMileageKm: nextKm,
            mileageKm: nextKm,
            newFuelPercent: nextFuel,
            previousMileageKm: previousKm,
            previousFuelPercent: previousFuel,
            billingMethod,
            ...(billingMethod === 'additional_amount'
              ? {
                  additionalCalcType,
                  additionalAmount: money(toNumber(additionalAmount)),
                }
              : {}),
            ...(billingMethod === 'recalculate' && replacementUnitRate.trim()
              ? { replacementUnitRate: money(toNumber(replacementUnitRate)) }
              : {}),
            ...(replaceKind === 'temporary' && expectedReturnLocal
              ? { expectedReturnAt: new Date(expectedReturnLocal).toISOString() }
              : {}),
            ...(billingReason.trim() ? { replacementBillingReason: billingReason.trim() } : {}),
            ...(hasDamage && damageNotes.trim()
              ? { previousDamageNotes: damageNotes.trim() }
              : {}),
            ...(filledOtherCharges.length
              ? {
                  otherChargeType: filledOtherCharges[0]?.type,
                  otherChargeAmount: filledOtherCharges[0]?.amount,
                  otherCharges: filledOtherCharges,
                  previousOtherNotes: otherSummary,
                  notes: otherSummary,
                }
              : {}),
          })
        }}
      >
        {loading ? (
          <p className="text-muted text-sm" role="status">
            {t('contracts.actions.processing')}
          </p>
        ) : null}
        {formError ? (
          <p className="text-danger text-sm" role="alert">
            {formError}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
          <Select
            label={t('contracts.form.replacementKind')}
            value={replaceKind}
            onChange={(event) => {
              const next = event.target.value === 'temporary' ? 'temporary' : 'permanent'
              setReplaceKind(next)
              setPreviousVehicleStatus(next === 'temporary' ? 'reserved' : 'available')
            }}
            options={[
              { value: 'permanent', label: t('contracts.form.replacementPermanent') },
              { value: 'temporary', label: t('contracts.form.replacementTemporary') },
            ]}
            required
          />
          <Select
            label={t('contracts.form.replacementPreviousStatus')}
            value={hasDamage ? 'inspection' : previousVehicleStatus}
            onChange={(event) =>
              setPreviousVehicleStatus(
                event.target.value as NonNullable<ReplaceVehicleSubmitBody['previousVehicleStatus']>,
              )
            }
            options={[
              { value: 'available', label: t('contracts.form.replacementStatusAvailable') },
              { value: 'reserved', label: t('contracts.form.replacementStatusReserved') },
              { value: 'maintenance', label: t('contracts.form.replacementStatusMaintenance') },
              { value: 'inspection', label: t('contracts.form.replacementStatusInspection') },
              { value: 'out_of_service', label: t('contracts.form.replacementStatusOutOfService') },
            ]}
            required
          />
          <p className="text-muted text-xs sm:col-span-2">{t('contracts.form.replacementPreviousStatusHint')}</p>
          <Select
            label={t('contracts.form.replacementOriginalVehicle')}
            value={currentVehicleId || 'current'}
            options={[
              {
                value: currentVehicleId || 'current',
                label: currentVehicleLabel,
              },
            ]}
            required
            disabled
            dir="ltr"
            className="disabled:cursor-default disabled:opacity-100"
          />
        </div>
        <section className="border-line bg-canvas/50 grid gap-2 rounded-2xl border p-4">
          <h3 className="text-ink text-sm font-semibold">{t('contracts.form.replacementHandoverSummary')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <p className="text-ink text-sm font-medium">{t('contracts.form.replacementOriginalVehicle')}</p>
              <p className="text-muted text-xs" dir="ltr">{currentVehicleLabel}</p>
              <p className="text-sm" dir="ltr">
                {t('contracts.form.replacementLatestMileage')}: {originalLatestMileage ?? '—'} KM
              </p>
              <p className="text-sm" dir="ltr">
                {t('contracts.form.replacementLatestFuel')}: {originalLatestFuel != null ? `${originalLatestFuel}%` : '—'}
              </p>
            </div>
            <div className="grid gap-1">
              <p className="text-ink text-sm font-medium">{t('contracts.form.replacementNewVehicle')}</p>
              <p className="text-muted text-xs" dir="ltr">
                {replacementVehicleQuery.data
                  ? `${replacementVehicleQuery.data.plateNumber} · ${replacementVehicleQuery.data.make} ${replacementVehicleQuery.data.model}`
                  : t('contracts.form.replacementSelectVehicle')}
              </p>
              <p className="text-sm" dir="ltr">
                {t('contracts.form.replacementLatestMileage')}: {replacementLatestMileage ?? '—'} KM
              </p>
              <p className="text-sm" dir="ltr">
                {t('contracts.form.replacementLatestFuel')}: {replacementLatestFuel != null ? `${replacementLatestFuel}%` : '—'}
              </p>
              {newVehicleId ? (
                <p className="text-sm" dir="ltr">
                  {t('contracts.form.replacementCapturedHandover')}: {kmOut || '—'} KM · {fuelOut || '—'}%
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="border-brand/20 bg-brand/5 grid gap-3 rounded-2xl border p-4">
          <h3 className="text-ink text-sm font-semibold">{t('contracts.form.replacementNewSection')}</h3>
          <Select
            label={t('contracts.form.replacementNewVehicle')}
            value={newVehicleId}
            onChange={(event) => setNewVehicleId(event.target.value)}
            options={vehicleOptions}
            required
          />
          {vehiclesQuery.isLoading ? (
            <p className="text-muted text-sm">{t('common.loading')}</p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <KmInput
              label={t('contracts.form.replacementKmOut')}
              value={kmOut}
              onChange={setKmOut}
              required
            />
            <FuelLine
              label={t('contracts.form.replacementFuelOut')}
              value={fuelOut}
              onChange={setFuelOut}
              required
            />
          </div>
        </section>

        <section className="border-brand/20 bg-brand/5 grid gap-3 rounded-2xl border p-4">
          <h3 className="text-ink text-sm font-semibold">
            {t('contracts.form.replacementPreviousSection')}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <KmInput
              label={t('contracts.form.replacementKmIn')}
              value={kmIn}
              onChange={setKmIn}
              required
            />
            <FuelLine
              label={t('contracts.form.replacementFuelIn')}
              value={fuelIn}
              onChange={setFuelIn}
              required
            />
          </div>

          <fieldset className="grid gap-2">
            <FieldLabel>{t('contracts.form.replacementDamage')}</FieldLabel>
            <div className="flex flex-wrap gap-4">
              <label className="text-ink flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="replace-damage"
                  checked={!hasDamage}
                  onChange={() => {
                    setHasDamage(false)
                    setDamageNotes('')
                  }}
                  className="accent-brand size-4"
                />
                {t('contracts.form.replacementNoDamage')}
              </label>
              <label className="text-ink flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="replace-damage"
                  checked={hasDamage}
                  onChange={() => setHasDamage(true)}
                  className="accent-brand size-4"
                />
                {t('contracts.form.replacementYesDamage')}
              </label>
            </div>
            {hasDamage ? (
              <Input
                label={t('contracts.form.replacementDamageDetails')}
                value={damageNotes}
                onChange={(event) => setDamageNotes(event.target.value)}
                required
              />
            ) : null}
          </fieldset>

          <div className="grid gap-2">
            <FieldLabel>{t('contracts.form.replacementOther')}</FieldLabel>
            <p className="text-muted text-xs">{t('contracts.form.replacementOtherHint')}</p>
            <datalist id={otherTypeListId}>
              {OTHER_CHARGE_TYPES.map((kind) => (
                <option key={kind} value={t(`contracts.form.replacementOtherCharge.${kind}` as MessageKey)} />
              ))}
            </datalist>
            <div className="grid gap-3">
              {otherCharges.map((row, index) => (
                <div key={row.id} className="grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                  <label className="grid gap-1.5">
                    {index === 0 ? (
                      <span className="text-muted text-xs font-medium">
                        {t('contracts.form.replacementOtherChargeType')}
                      </span>
                    ) : null}
                    <input
                      className="border-line bg-surface text-ink h-10 w-full rounded-xl border px-3 text-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25"
                      list={otherTypeListId}
                      value={row.type}
                      onChange={(event) =>
                        setOtherCharges((current) =>
                          current.map((item) =>
                            item.id === row.id ? { ...item, type: event.target.value } : item,
                          ),
                        )
                      }
                      placeholder={t('contracts.form.replacementOtherChargeTypePlaceholder')}
                    />
                  </label>
                  <label className="grid gap-1.5">
                    {index === 0 ? (
                      <span className="text-muted text-xs font-medium">
                        {t('contracts.form.replacementOtherAmount', { currency })}
                      </span>
                    ) : null}
                    <div className="border-line bg-surface flex h-10 items-center gap-2 rounded-xl border px-3">
                      <span className="text-muted shrink-0 text-xs font-semibold" dir="ltr">
                        {currency}
                      </span>
                      <input
                        className={cn(
                          'text-ink h-full min-w-0 flex-1 bg-transparent text-sm outline-none',
                        )}
                        value={row.amount}
                        onChange={(event) =>
                          setOtherCharges((current) =>
                            current.map((item) =>
                              item.id === row.id
                                ? {
                                    ...item,
                                    amount: event.target.value
                                      .replace(/[^\d.]/g, '')
                                      .replace(/(\..*)\./g, '$1'),
                                  }
                                : item,
                            ),
                          )
                        }
                        inputMode="decimal"
                        placeholder="0.00"
                        dir="ltr"
                      />
                    </div>
                  </label>
                  <div className={cn('flex items-end', index === 0 && 'pt-5')}>
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-10 px-3"
                      disabled={otherCharges.length <= 1}
                      onClick={() =>
                        setOtherCharges((current) =>
                          current.length <= 1 ? current : current.filter((item) => item.id !== row.id),
                        )
                      }
                    >
                      {t('common.remove')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setOtherCharges((current) => [...current, createOtherChargeRow()])}
              >
                {t('contracts.form.replacementOtherAdd')}
              </Button>
            </div>
          </div>
        </section>

        <section className="border-brand/20 bg-brand/5 grid gap-3 rounded-2xl border p-4">
          <h3 className="text-ink text-sm font-semibold">
            {t('contracts.form.replacementBillingTitle')}
          </h3>
          <p className="text-muted text-xs">{t('contracts.form.replacementBillingHint')}</p>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <ReadonlyFact
              label={t('contracts.form.replacementBillingContractNumber')}
              value={contractNumber || '—'}
            />
            <ReadonlyFact
              label={t('contracts.form.replacementBillingOriginalVehicle')}
              value={currentVehicleLabel}
            />
            <ReadonlyFact
              label={t('contracts.form.replacementBillingOriginalAmount')}
              value={
                billingPreview
                  ? `${money(resolveOriginalRentalFromDetails(contractDetails, billingPreview.totalDays, rentalPeriod))} ${currency}`
                  : '—'
              }
            />
            {billingPreview ? (
              <>
                <ReadonlyFact
                  label={t('contracts.form.replacementBillingDuration')}
                  value={`${billingPreview.totalDays}`}
                />
                <ReadonlyFact
                  label={t('contracts.form.replacementBillingUsedDays')}
                  value={`${billingPreview.previousDays}`}
                />
                <ReadonlyFact
                  label={t('contracts.form.replacementBillingRemainingDays')}
                  value={`${billingPreview.remainingDays}`}
                />
              </>
            ) : null}
          </div>

          <Select
            label={t('contracts.form.replacementBillingMethod')}
            value={billingMethod}
            onChange={(event) => setBillingMethod(event.target.value as ReplacementBillingMethod)}
            options={[
              { value: 'adjust_amount', label: t('contracts.form.replacementBillingAdjust') },
              { value: 'additional_amount', label: t('contracts.form.replacementBillingAdditional') },
              { value: 'recalculate', label: t('contracts.form.replacementBillingRecalculate') },
            ]}
            required
          />

          {billingMethod === 'additional_amount' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label={t('contracts.form.replacementBillingCalcType')}
                value={additionalCalcType}
                onChange={(event) => setAdditionalCalcType(event.target.value as AdditionalCalcType)}
                options={[
                  { value: 'fixed', label: t('contracts.form.replacementBillingCalcFixed') },
                  { value: 'daily', label: t('contracts.form.replacementBillingCalcDaily') },
                  { value: 'weekly', label: t('contracts.form.replacementBillingCalcWeekly') },
                  { value: 'monthly', label: t('contracts.form.replacementBillingCalcMonthly') },
                ]}
              />
              <Input
                label={t('contracts.form.replacementBillingAdditionalAmount', { currency })}
                value={additionalAmount}
                onChange={(event) => setAdditionalAmount(event.target.value)}
                numeric="decimal"
                placeholder="0.00"
                required
                dir="ltr"
              />
            </div>
          ) : null}

          {billingMethod === 'recalculate' ? (
            <Input
              label={t('contracts.form.replacementBillingReplacementRate', { currency })}
              value={replacementUnitRate}
              onChange={(event) => setReplacementUnitRate(event.target.value)}
              numeric="decimal"
              placeholder="0.00"
              dir="ltr"
            />
          ) : null}

          {replaceKind === 'temporary' ? (
            <Input
              label={t('contracts.form.replacementExpectedReturn')}
              type="datetime-local"
              value={expectedReturnLocal}
              onChange={(event) => setExpectedReturnLocal(event.target.value)}
              dir="ltr"
            />
          ) : null}

          <Input
            label={t('contracts.form.replacementBillingReason')}
            value={billingReason}
            onChange={(event) => setBillingReason(event.target.value)}
          />

          {billingPreview ? (
            <div className="border-line bg-canvas/50 grid gap-1.5 rounded-xl border p-3 text-sm">
              <p className="text-ink font-medium">{t('contracts.form.replacementBillingSummary')}</p>
              <SummaryRow
                label={t('contracts.form.replacementBillingOriginalAmount')}
                value={`${money(resolveOriginalRentalFromDetails(contractDetails, billingPreview.totalDays, rentalPeriod))} ${currency}`}
              />
              <SummaryRow
                label={t('contracts.form.replacementBillingPreviousAlloc')}
                value={`${money(billingPreview.previousAllocation)} ${currency}`}
              />
              <SummaryRow
                label={t('contracts.form.replacementBillingReplacementAlloc')}
                value={`${money(billingPreview.replacementAllocation)} ${currency}`}
              />
              <SummaryRow
                label={t('contracts.form.replacementBillingRevised')}
                value={`${money(billingPreview.revisedRental)} ${currency}`}
              />
              {billingMethod !== 'adjust_amount' ? (
                <SummaryRow
                  label={t('contracts.form.replacementBillingAdditionalLine')}
                  value={`${money(billingPreview.additionalRental)} ${currency}`}
                />
              ) : null}
              {billingPreview.creditAmount > 0 ? (
                <SummaryRow
                  label={t('contracts.form.replacementBillingCredit')}
                  value={`${money(billingPreview.creditAmount)} ${currency}`}
                />
              ) : null}
              {billingPreview.otherChargesTotal > 0 ? (
                <SummaryRow
                  label={t('contracts.form.replacementOther')}
                  value={`${money(billingPreview.otherChargesTotal)} ${currency}`}
                />
              ) : null}
              {billingPreview.vatOnDelta > 0 ? (
                <SummaryRow
                  label={t('contracts.form.vatLine', {
                    rate: String(contractDetails?.taxRatePercent ?? '5.00'),
                  })}
                  value={`${money(billingPreview.vatOnDelta)} ${currency}`}
                />
              ) : null}
              {billingPreview.newInvoiceAmount > 0 ? (
                <SummaryRow
                  label={t('contracts.form.replacementBillingNewInvoice')}
                  value={`${money(billingPreview.newInvoiceAmount)} ${currency}`}
                  strong
                />
              ) : (
                <p className="text-muted text-xs">{t('contracts.form.replacementBillingNoNewInvoice')}</p>
              )}
            </div>
          ) : null}
        </section>
      </form>
    </Modal>
  )
}

function ReadonlyFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-muted text-xs">{label}</span>
      <span className="text-ink text-sm font-medium" dir="ltr">
        {value}
      </span>
    </div>
  )
}

function SummaryRow({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={cn('tabular-nums', strong ? 'text-ink font-semibold' : 'text-ink')} dir="ltr">
        {value}
      </span>
    </div>
  )
}
