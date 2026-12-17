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
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation, type MessageKey } from '@/i18n'
import { cn } from '@/utils/cn'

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
  onClose,
  onSubmit,
}: ContractReplaceVehicleDialogProps) {
  const { t } = useTranslation()
  const [replaceKind, setReplaceKind] = useState<'temporary' | 'permanent'>('permanent')
  const [newVehicleId, setNewVehicleId] = useState('')
  const [kmOut, setKmOut] = useState('0')
  const [fuelOut, setFuelOut] = useState('75')
  const [kmIn, setKmIn] = useState(handoverMileageKm != null ? String(handoverMileageKm) : '0')
  const [fuelIn, setFuelIn] = useState(
    handoverFuelPercent != null ? String(handoverFuelPercent) : '50',
  )
  const [hasDamage, setHasDamage] = useState(false)
  const [damageNotes, setDamageNotes] = useState('')
  const [otherCharges, setOtherCharges] = useState<OtherChargeRow[]>([createOtherChargeRow()])
  const [formError, setFormError] = useState<string>()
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
    setNewVehicleId('')
    setKmOut('0')
    setFuelOut('75')
    setKmIn(handoverMileageKm != null ? String(handoverMileageKm) : '0')
    setFuelIn(handoverFuelPercent != null ? String(handoverFuelPercent) : '50')
    setHasDamage(false)
    setDamageNotes('')
    setOtherCharges([createOtherChargeRow()])
    setFormError(undefined)
  }, [open, handoverMileageKm, handoverFuelPercent])

  return (
    <Modal
      open={open}
      title={t('contracts.form.replacementTitle')}
      description={t('contracts.form.replacementSubtitle')}
      onClose={resetAndClose}
      size="medium"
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

          if (!Number.isFinite(nextKm) || nextKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmOut'))
            return
          }
          if (!Number.isFinite(nextFuel) || nextFuel < 0 || nextFuel > 100) {
            setFormError(t('contracts.form.replacementInvalidFuel'))
            return
          }
          if (!Number.isFinite(previousKm) || previousKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmIn'))
            return
          }
          if (!Number.isFinite(previousFuel) || previousFuel < 0 || previousFuel > 100) {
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

          const occurredAt = new Date().toISOString()
          const otherSummary = filledOtherCharges
            .map((row) => `${row.type}: ${row.amount} ${currency}`)
            .join('; ')
          const reason =
            damageNotes.trim() ||
            (otherSummary
              ? `Replacement other charge: ${otherSummary}`
              : 'Vehicle recovered and replaced')

          onSubmit({
            vehicleId: newVehicleId,
            occurredAt,
            reason,
            replacementKind: replaceKind,
            newMileageKm: nextKm,
            mileageKm: nextKm,
            newFuelPercent: nextFuel,
            previousMileageKm: previousKm,
            previousFuelPercent: previousFuel,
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
        {formError ? (
          <p className="text-danger text-sm" role="alert">
            {formError}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
          <Select
            label={t('contracts.form.replacementKind')}
            value={replaceKind}
            onChange={(event) =>
              setReplaceKind(event.target.value === 'temporary' ? 'temporary' : 'permanent')
            }
            options={[
              { value: 'permanent', label: t('contracts.form.replacementPermanent') },
              { value: 'temporary', label: t('contracts.form.replacementTemporary') },
            ]}
            required
          />
          <Select
            label={t('contracts.form.replacementCurrentVehicle')}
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
      </form>
    </Modal>
  )
}
