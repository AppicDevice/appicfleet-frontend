import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { PERMISSIONS } from '@/app/router/access'
import { useGetAddonsQuery } from '@/features/addons/api/addonsApi'
import { addonAppliesToVehicleType } from '@/features/addons/schemas/addon.schema'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetBookingAvailabilityQuery } from '@/features/bookings/api/bookingsApi'
import { bookingSources, type BookingWriteBody } from '@/features/bookings/schemas/booking.schema'
import { addonIsOneTime, quoteBookingPreview } from '@/features/bookings/utils/bookingPreview'
import { upcomingPickupDefaultsInZone, zonedLocalToUtc } from '@/features/bookings/utils/zonedTime'
import { branchTimeZone } from '@/features/bookings/utils/operationalTime'
import { getZonedYmd } from '@/features/vehicles/utils/fleetTimezone'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { getContractFormOptions } from '@/features/contracts/utils/contractFormOptions'
import { useGetCustomersQuery } from '@/features/customers/api/customersApi'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export type BookingFormInitial = {
  customerId?: string
  customerName?: string
  branchId?: string
  vehicleId?: string
  source?: string
  notes?: string
  emirate?: string
  addVat?: boolean
  amountContainsVat?: boolean
  paid?: boolean
  unitAmount?: string
  addons?: Array<{ code: string; qty: number }>
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
  organizationId?: string
}

type Props = {
  open: boolean
  title: string
  initial?: BookingFormInitial
  onClose: () => void
  onSubmit: (body: BookingWriteBody) => Promise<void>
}

export function BookingFormDialog({ open, title, initial, onClose, onSubmit }: Props) {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  const organizations = useOrganizationOptions()
  const organizationScope = useOrganizationScope()
  const formOptions = getContractFormOptions(t)
  const [organizationId, setOrganizationId] = useState(
    initial?.organizationId ?? organizationScope.organizationId ?? '',
  )
  const branches = useBranchOptions({ organizationId: organizationId || undefined })
  const [customerQuery, setCustomerQuery] = useState(initial?.customerName ?? '')
  const [customerId, setCustomerId] = useState(initial?.customerId ?? '')
  const [branchId, setBranchId] = useState(initial?.branchId ?? '')
  const [pickupDate, setPickupDate] = useState(initial?.pickupDate ?? '')
  const [pickupTime, setPickupTime] = useState(initial?.pickupTime ?? '')
  const [returnDate, setReturnDate] = useState(initial?.returnDate ?? '')
  const [returnTime, setReturnTime] = useState(initial?.returnTime ?? '')
  const [vehicleId, setVehicleId] = useState(initial?.vehicleId ?? '')
  const [source, setSource] = useState(initial?.source ?? 'admin')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [emirate, setEmirate] = useState(initial?.emirate ?? '')
  const [addVat, setAddVat] = useState(initial?.addVat !== false)
  const [amountContainsVat, setAmountContainsVat] = useState(initial?.amountContainsVat === true)
  const [paid, setPaid] = useState(initial?.paid === true)
  const [baseRate, setBaseRate] = useState(initial?.unitAmount ?? '')
  const [rateEdited, setRateEdited] = useState(Boolean(initial?.unitAmount))
  const [selectedAddons, setSelectedAddons] = useState<Record<string, number>>(() =>
    Object.fromEntries((initial?.addons ?? []).map((row) => [row.code, row.qty])),
  )
  const [reviewing, setReviewing] = useState(false)
  const [formError, setFormError] = useState<string>()
  const [pending, setPending] = useState(false)

  const debouncedCustomer = useDebouncedValue(customerQuery, 300)
  const customers = useGetCustomersQuery(
    { search: debouncedCustomer, pageSize: 8 },
    { skip: !open || debouncedCustomer.trim().length < 2 || Boolean(customerId) },
  )

  const timeZone = branchTimeZone(branches.items, branchId)
  const needsOrganization = organizations.required && !organizationId
  useEffect(() => {
    if (!open || !branchId || initial?.pickupDate) return
    if (!branches.timezoneById.get(branchId)) return
    const defaults = upcomingPickupDefaultsInZone(timeZone)
    setPickupDate((current) => current || defaults.pickupDate)
    setPickupTime((current) => current || defaults.pickupTime)
    setReturnDate((current) => current || defaults.returnDate)
    setReturnTime((current) => current || defaults.returnTime)
  }, [open, branchId, timeZone, initial?.pickupDate, branches.timezoneById])
  const earliestPickup = getZonedYmd(new Date(), timeZone)
  const canViewAddons = can(PERMISSIONS.addonsView)

  const window = useMemo(() => {
    if (!pickupDate || !returnDate || !pickupTime || !returnTime) return undefined
    const starts = zonedLocalToUtc(pickupDate, pickupTime, timeZone)
    const ends = zonedLocalToUtc(returnDate, returnTime, timeZone)
    if (!(ends > starts)) return undefined
    return { startsAt: starts.toISOString(), endsAt: ends.toISOString() }
  }, [pickupDate, pickupTime, returnDate, returnTime, timeZone])

  const availability = useGetBookingAvailabilityQuery(
    {
      startsAt: window?.startsAt ?? '',
      endsAt: window?.endsAt ?? '',
      organizationId: organizationId || undefined,
    },
    { skip: !open || !window || needsOrganization },
  )

  const addonsQuery = useGetAddonsQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'active',
    },
    { skip: !open || needsOrganization || !canViewAddons || !vehicleId },
  )

  useEffect(() => {
    if (!open) return
    setOrganizationId(initial?.organizationId ?? organizationScope.organizationId ?? '')
    setReviewing(false)
    setBaseRate(initial?.unitAmount ?? '')
    setRateEdited(Boolean(initial?.unitAmount))
  }, [open, initial?.organizationId, initial?.unitAmount, organizationScope.organizationId])

  const vehicles = availability.data?.items ?? []
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId)
  const selectedStillAvailable = !vehicleId || vehicles.some((vehicle) => vehicle.id === vehicleId)
  useEffect(() => {
    if (availability.isFetching || !availability.data || !vehicleId) return
    if (!selectedStillAvailable) {
      setVehicleId('')
      setSelectedAddons({})
    }
  }, [availability.data, availability.isFetching, vehicleId, selectedStillAvailable])

  const linkedAddons = (addonsQuery.data?.items ?? []).filter((item) =>
    addonAppliesToVehicleType(item, selectedVehicle?.category),
  )

  useEffect(() => {
    if (rateEdited || !selectedVehicle?.dailyRate) return
    setBaseRate(selectedVehicle.dailyRate)
  }, [rateEdited, selectedVehicle?.dailyRate])

  const preview = window
    ? quoteBookingPreview({
        dailyRate: baseRate || selectedVehicle?.dailyRate,
        currency: selectedVehicle?.currency,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
        addons: linkedAddons,
        selections: Object.entries(selectedAddons).map(([code, qty]) => ({ code, qty })),
        addVat,
        amountContainsVat,
      })
    : undefined

  function validate(): string | undefined {
    if (needsOrganization || !customerId || !window) return t('bookings.form.required')
    if (pickupDate < earliestPickup) return t('bookings.form.futurePickup')
    if (new Date(window.startsAt).getTime() <= Date.now()) return t('bookings.form.futurePickup')
    if (!vehicleId) return t('bookings.form.vehicleRequired')
    if (!/^\d+(\.\d{1,2})?$/.test(baseRate.trim())) return t('bookings.form.baseRentalRequired')
    if (!emirate) return t('bookings.form.emirateRequired')
    if (availability.data && !selectedStillAvailable) return t('bookings.form.staleVehicle')
    return undefined
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const error = validate()
    if (error) {
      setFormError(error)
      if (error === t('bookings.form.staleVehicle')) setVehicleId('')
      return
    }
    if (!reviewing) {
      setFormError(undefined)
      setReviewing(true)
      return
    }
    if (!window || !vehicleId) return
    setPending(true)
    setFormError(undefined)
    try {
      await onSubmit({
        organizationId: organizationId || undefined,
        customerId,
        vehicleId,
        returnBranchId: branchId || undefined,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
        source,
        notes: notes.trim() || undefined,
        emirate,
        addVat,
        amountContainsVat,
        paid,
        unitAmount: baseRate.trim(),
        addons: Object.entries(selectedAddons).map(([code, qty]) => ({ code, qty })),
      })
      onClose()
    } catch (caught) {
      setFormError(normalizeApiError(caught).message)
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      title={reviewing ? t('bookings.form.previewTitle') : title}
      description={
        reviewing
          ? t('bookings.form.previewDescription')
          : t('bookings.form.description', { timezone: timeZone })
      }
      size="wide"
      onClose={onClose}
    >
      <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
        {reviewing ? (
          <div className="grid gap-3 text-sm">
            <p>
              <span className="text-muted">{t('bookings.columns.customer')}: </span>
              {customerQuery}
            </p>
            <p>
              <span className="text-muted">{t('bookings.columns.vehicle')}: </span>
              <span dir="ltr">
                {selectedVehicle?.plateNumber} {selectedVehicle?.make} {selectedVehicle?.model}
              </span>
            </p>
            <p>
              <span className="text-muted">{t('bookings.form.emirate')}: </span>
              {formOptions.emirateOptions.find((option) => option.value === emirate)?.label ?? emirate}
            </p>
            <p>
              <span className="text-muted">{t('bookings.columns.pickup')}: </span>
              <span dir="ltr">
                {pickupDate} {pickupTime}
              </span>
            </p>
            <p>
              <span className="text-muted">{t('bookings.columns.return')}: </span>
              <span dir="ltr">
                {returnDate} {returnTime}
              </span>
            </p>
            {preview ? (
              <div className="border-line grid gap-2 rounded-md border p-3">
                <PreviewRow
                  label={t('bookings.form.rental', { days: preview.days })}
                  value={`${preview.rental} ${preview.currency}`}
                />
                {preview.lines.map((line) => (
                  <PreviewRow
                    key={line.code}
                    label={`${line.name} × ${line.qty}`}
                    value={`${line.amount} ${preview.currency}`}
                  />
                ))}
                {preview.lines.length > 0 ? (
                  <PreviewRow
                    label={t('bookings.form.addonsTotal')}
                    value={`${preview.extrasTotal} ${preview.currency}`}
                  />
                ) : null}
                {amountContainsVat ? (
                  <PreviewRow
                    label={t('bookings.form.amountExcludingVat')}
                    value={`${preview.net} ${preview.currency}`}
                  />
                ) : null}
                <PreviewRow label={t('bookings.form.vat')} value={`${preview.vat} ${preview.currency}`} />
                <PreviewRow
                  strong
                  label={t('bookings.form.total')}
                  value={`${preview.total} ${preview.currency}`}
                />
                <PreviewRow
                  label={t('bookings.form.paidTotal')}
                  value={`${paid ? preview.total : '0.00'} ${preview.currency}`}
                />
                <PreviewRow
                  label={t('bookings.form.balanceDue')}
                  value={`${paid ? '0.00' : preview.total} ${preview.currency}`}
                />
              </div>
            ) : null}
            <p>
              <span className="text-muted">{t('bookings.form.paid')}: </span>
              {paid ? t('bookings.paid') : t('bookings.unpaid')}
            </p>
            <p className="text-muted">{t('bookings.form.reserveHint')}</p>
          </div>
        ) : (
          <>
            {organizations.required ? (
              <Select
                label={t('bookings.form.organization')}
                value={organizationId}
                required
                onChange={(event) => setOrganizationId(event.target.value)}
                options={[{ value: '', label: t('bookings.form.organizationPlaceholder') }, ...organizations.options]}
              />
            ) : null}
            <Input
              label={t('bookings.form.customer')}
              value={customerQuery}
              onChange={(event) => {
                setCustomerQuery(event.target.value)
                setCustomerId('')
              }}
              placeholder={t('bookings.form.customerSearch')}
              autoComplete="off"
              required
            />
            {customers.data && customers.data.items.length > 0 && !customerId ? (
              <ul className="border-line max-h-40 overflow-auto rounded-md border">
                {customers.data.items.map((customer) => (
                  <li key={customer.id}>
                    <button
                      type="button"
                      className="hover:bg-canvas flex w-full flex-col px-3 py-2 text-start"
                      onClick={() => {
                        setCustomerId(customer.id)
                        setCustomerQuery(customer.displayName)
                        if (!branchId && customer.branchId) setBranchId(customer.branchId)
                      }}
                    >
                      <span>{customer.displayName}</span>
                      <span className="text-muted text-xs" dir="ltr">
                        {customer.customerNumber}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {branches.allowed ? (
              <Select
                label={t('bookings.form.branch')}
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
                options={[
                  { value: '', label: t('bookings.form.branchAny') },
                  ...branches.items.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            ) : null}
            <Select
              label={t('bookings.form.emirate')}
              value={emirate}
              required
              onChange={(event) => setEmirate(event.target.value)}
              options={formOptions.emirateOptions}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('bookings.form.pickupDate')}
                type="date"
                min={earliestPickup}
                value={pickupDate}
                required
                onChange={(event) => setPickupDate(event.target.value)}
              />
              <Input
                label={t('bookings.form.pickupTime')}
                type="time"
                value={pickupTime}
                required
                onChange={(event) => setPickupTime(event.target.value)}
              />
              <Input
                label={t('bookings.form.returnDate')}
                type="date"
                min={pickupDate || earliestPickup}
                value={returnDate}
                required
                onChange={(event) => setReturnDate(event.target.value)}
              />
              <Input
                label={t('bookings.form.returnTime')}
                type="time"
                value={returnTime}
                required
                onChange={(event) => setReturnTime(event.target.value)}
              />
            </div>
            <fieldset className="grid gap-2">
              <legend className="text-ink text-sm font-medium">{t('bookings.form.vehicle')}</legend>
              {!window ? (
                <p className="text-muted text-sm">{t('bookings.form.datesFirst')}</p>
              ) : availability.isFetching && vehicles.length === 0 ? (
                <p className="text-muted text-sm">{t('bookings.form.checking')}</p>
              ) : availability.isError ? (
                <Alert tone="danger">{t('bookings.loadError')}</Alert>
              ) : vehicles.length === 0 ? (
                <p className="text-muted text-sm">{t('bookings.form.noVehicles')}</p>
              ) : (
                <ul className="grid max-h-48 gap-1 overflow-auto">
                  {vehicles.map((vehicle) => (
                    <li key={vehicle.id}>
                      <label className="hover:bg-canvas flex items-center gap-2 rounded-md px-2 py-1">
                        <input
                          type="radio"
                          name="booking-vehicle"
                          checked={vehicleId === vehicle.id}
                          onChange={() => {
                            setVehicleId(vehicle.id)
                            setSelectedAddons({})
                            setRateEdited(false)
                            setBaseRate(vehicle.dailyRate ?? '')
                          }}
                        />
                        <span dir="ltr">{vehicle.plateNumber}</span>
                        <span className="text-muted text-sm">
                          {vehicle.make} {vehicle.model}
                        </span>
                        {vehicle.dailyRate ? (
                          <span className="text-muted ms-auto text-xs" dir="ltr">
                            {vehicle.dailyRate} {vehicle.currency ?? ''}
                          </span>
                        ) : null}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {vehicleId && availability.data && !selectedStillAvailable ? (
                <Alert tone="warning">{t('bookings.form.staleVehicle')}</Alert>
              ) : null}
            </fieldset>
            {vehicleId ? (
              <Input
                label={t('bookings.form.baseRental', { currency: selectedVehicle?.currency ?? 'AED' })}
                value={baseRate}
                numeric="decimal"
                sanitizeNumeric={false}
                dir="ltr"
                onChange={(event) => {
                  setRateEdited(true)
                  setBaseRate(event.target.value)
                }}
              />
            ) : null}
            {vehicleId ? (
              <fieldset className="grid gap-2">
                <legend className="text-ink text-sm font-medium">{t('bookings.form.addons')}</legend>
                {!canViewAddons ? (
                  <p className="text-muted text-sm">{t('bookings.form.addonsUnavailable')}</p>
                ) : addonsQuery.isLoading ? (
                  <p className="text-muted text-sm">{t('common.loading')}</p>
                ) : linkedAddons.length === 0 ? (
                  <p className="text-muted text-sm">{t('bookings.form.noAddons')}</p>
                ) : (
                  <ul className="grid gap-2">
                    {linkedAddons.map((addon) => {
                      const checked = selectedAddons[addon.code] != null
                      const qty = selectedAddons[addon.code] ?? 1
                      const showQty = addon.chargeType === 'per_unit'
                      return (
                        <li key={addon.id} className="border-line rounded-md border px-3 py-2">
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                setSelectedAddons((current) => {
                                  const next = { ...current }
                                  if (event.target.checked) next[addon.code] = 1
                                  else delete next[addon.code]
                                  return next
                                })
                              }}
                            />
                            <span>{addon.name}</span>
                            <span className="text-muted ms-auto text-xs" dir="ltr">
                              {addon.dailyFee ?? addon.defaultFee ?? 0}
                              {addonIsOneTime(addon) ? '' : ` / ${t('bookings.form.perDay')}`}
                            </span>
                          </label>
                          {checked && showQty ? (
                            <Input
                              label={t('bookings.form.qty')}
                              type="number"
                              min={1}
                              max={20}
                              value={String(qty)}
                              onChange={(event) => {
                                const nextQty = Math.max(1, Math.min(20, Number(event.target.value) || 1))
                                setSelectedAddons((current) => ({ ...current, [addon.code]: nextQty }))
                              }}
                            />
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </fieldset>
            ) : null}
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={addVat}
                  onChange={(event) => {
                    setAddVat(event.target.checked)
                    if (event.target.checked) setAmountContainsVat(false)
                  }}
                />
                {t('bookings.form.addVat')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={amountContainsVat}
                  onChange={(event) => {
                    setAmountContainsVat(event.target.checked)
                    if (event.target.checked) setAddVat(false)
                  }}
                />
                {t('bookings.form.amountContainsVat')}
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={paid} onChange={(event) => setPaid(event.target.checked)} />
              {t('bookings.form.paid')}
            </label>
            {preview && selectedVehicle ? (
              <div className="border-line bg-canvas grid gap-2 rounded-md border p-3 text-sm" aria-live="polite">
                <PreviewRow
                  label={t('bookings.form.rental', { days: preview.days })}
                  value={`${preview.rental} ${preview.currency}`}
                />
                {preview.lines.length > 0 ? (
                  <PreviewRow
                    label={t('bookings.form.addonsTotal')}
                    value={`${preview.extrasTotal} ${preview.currency}`}
                  />
                ) : null}
                <PreviewRow label={t('bookings.form.vat')} value={`${preview.vat} ${preview.currency}`} />
                <PreviewRow
                  strong
                  label={t('bookings.form.total')}
                  value={`${preview.total} ${preview.currency}`}
                />
                <PreviewRow
                  label={t('bookings.form.paidTotal')}
                  value={`${paid ? preview.total : '0.00'} ${preview.currency}`}
                />
                <PreviewRow
                  label={t('bookings.form.balanceDue')}
                  value={`${paid ? '0.00' : preview.total} ${preview.currency}`}
                />
              </div>
            ) : null}
            <Select
              label={t('bookings.form.source')}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              options={bookingSources.map((value) => ({
                value,
                label: t(`bookings.source.${value}` as MessageKey),
              }))}
            />
            <label className="grid gap-1.5 text-sm font-medium">
              {t('bookings.form.notes')}
              <textarea
                className="border-line bg-surface text-ink focus-visible:border-brand focus-visible:ring-brand/30 min-h-20 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
                value={notes}
                maxLength={2000}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
          </>
        )}
        {formError ? <Alert tone="danger">{tm(formError)}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (reviewing) setReviewing(false)
              else onClose()
            }}
          >
            {reviewing ? t('common.back') : t('common.cancel')}
          </Button>
          <Button type="submit" loading={pending}>
            {reviewing ? t('bookings.form.saveReservation') : t('bookings.form.review')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function PreviewRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold' : ''}`}>
      <span>{label}</span>
      <span dir="ltr">{value}</span>
    </div>
  )
}
