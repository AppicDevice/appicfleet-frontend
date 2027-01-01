import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingState } from '@/components/feedback/LoadingState'
import { QueryState } from '@/components/feedback/QueryState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { appConfig } from '@/config/app.config'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetBookingsQuery } from '@/features/bookings/api/bookingsApi'
import { useBookingOptions } from '@/features/bookings/hooks/useBookingOptions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useGetFinesQuery, useGetTollsQuery } from '@/features/charges/api/chargesApi'
import {
  useGetExpensesQuery,
  useGetVehicleExpenseSummaryQuery,
  useGetWorkOrdersQuery,
} from '@/features/procurement/api/procurementApi'
import {
  useAddVehicleFuelLogMutation,
  useClearVehiclePreparationMutation,
  useCompleteVehicleTransferMutation,
  useCreateVehicleClaimMutation,
  useCreateVehicleInspectionMutation,
  useGetPlateHistoryQuery,
  useGetVehicle360Query,
  useGetVehicleClaimsQuery,
  useGetVehicleFuelLogsQuery,
  useGetVehicleInspectionsQuery,
  useGetVehicleTransfersQuery,
  useRequestVehicleTransferMutation,
  useUpdateVehicleAcquisitionMutation,
  useUpdateVehicleGpsMutation,
} from '@/features/vehicles/api/vehiclesApi'
import { localDateTimeToIso, vehicleGpsSchema } from '@/features/vehicles/schemas/vehicle.schema'
import type { VehicleDetail } from '@/features/vehicles/schemas/vehicle.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { isRecord } from '@/lib/utils/typeGuards'
import { formatDateTime } from '@/utils/formatDate'

function asItems(data: { items: Record<string, unknown>[] } | undefined) {
  return data?.items ?? []
}

function readString(row: Record<string, unknown>, key: string, fallback = '—') {
  const value = row[key]
  return typeof value === 'string' && value.trim() ? value : fallback
}

function readNumber(row: Record<string, unknown>, key: string) {
  const value = row[key]
  return typeof value === 'number' ? value : null
}

function nowLocalInput() {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return <Alert tone="danger">{message}</Alert>
}

export function VehicleLifecyclePanel({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const canUpdate = can(PERMISSIONS.vehicleUpdate)
  const summary = useGetVehicle360Query(vehicle.id)
  const plateHistory = useGetPlateHistoryQuery(vehicle.id)
  const [clearPrep, clearState] = useClearVehiclePreparationMutation()
  const [updateGps, gpsState] = useUpdateVehicleGpsMutation()
  const [updateAcquisition, acquisitionState] = useUpdateVehicleAcquisitionMutation()
  const [error, setError] = useState<string | null>(null)
  const [latitude, setLatitude] = useState(vehicle.gps?.latitude ?? vehicle.latitude ?? '')
  const [longitude, setLongitude] = useState(vehicle.gps?.longitude ?? vehicle.longitude ?? '')
  const [latitudeError, setLatitudeError] = useState<string>()
  const [longitudeError, setLongitudeError] = useState<string>()
  const [acquisition, setAcquisition] = useState({
    purchaseOrderId: vehicle.acquisition?.purchaseOrderId ?? '',
    goodsReceiptId: vehicle.acquisition?.goodsReceiptId ?? '',
    vendorInvoiceId: vehicle.acquisition?.vendorInvoiceId ?? '',
    landedCost: vehicle.acquisition?.landedCost ?? '',
    landedCostCurrency: vehicle.acquisition?.landedCostCurrency ?? 'AED',
    financingId: vehicle.acquisition?.financingId ?? '',
    investorId: vehicle.acquisition?.investorId ?? '',
    recognizeAsset: false,
  })

  const metrics = isRecord(summary.data?.metrics) ? summary.data.metrics : null

  async function onClearPreparation() {
    setError(null)
    try {
      await clearPrep(vehicle.id).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function onSaveGps(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setLatitudeError(undefined)
    setLongitudeError(undefined)
    const parsed = vehicleGpsSchema.safeParse({ latitude, longitude })
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (field === 'latitude') setLatitudeError(issue.message)
        if (field === 'longitude') setLongitudeError(issue.message)
      }
      return
    }
    try {
      await updateGps({
        id: vehicle.id,
        body: parsed.data,
      }).unwrap()
    } catch (err) {
      const normalized = normalizeApiError(err)
      if (normalized.fieldErrors?.latitude) setLatitudeError(normalized.fieldErrors.latitude)
      if (normalized.fieldErrors?.longitude) setLongitudeError(normalized.fieldErrors.longitude)
      if (!normalized.fieldErrors?.latitude && !normalized.fieldErrors?.longitude) {
        setError(normalized.message)
      }
    }
  }

  async function onSaveAcquisition(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await updateAcquisition({
        id: vehicle.id,
        body: {
          purchaseOrderId: acquisition.purchaseOrderId.trim() || undefined,
          goodsReceiptId: acquisition.goodsReceiptId.trim() || undefined,
          vendorInvoiceId: acquisition.vendorInvoiceId.trim() || undefined,
          landedCost: acquisition.landedCost.trim() || undefined,
          landedCostCurrency: acquisition.landedCostCurrency.trim() || undefined,
          financingId: acquisition.financingId.trim() || undefined,
          investorId: acquisition.investorId.trim() || undefined,
          recognizeAsset: acquisition.recognizeAsset || undefined,
        },
      }).unwrap()
      setAcquisition((current) => ({ ...current, recognizeAsset: false }))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title={t('vehicles.ops.lifecycle.title')} description={t('vehicles.ops.lifecycle.description')}>
        <FormError message={error ? tm(error) : null} />
        <div className="grid gap-3 sm:grid-cols-2">
          <InfoLine label={t('vehicles.ops.lifecycle.physical')} value={vehicle.physicalStatus} />
          <InfoLine label={t('vehicles.ops.lifecycle.financial')} value={vehicle.financialStatus} />
          <InfoLine
            label={t('vehicles.ops.lifecycle.preparation')}
            value={
              vehicle.preparationRequired
                ? t('vehicles.ops.lifecycle.preparationRequired')
                : t('vehicles.ops.lifecycle.preparationClear')
            }
          />
          <InfoLine label={t('vehicles.ops.lifecycle.compliance')} value={vehicle.compliance.overall} />
        </div>
        {canUpdate && vehicle.preparationRequired ? (
          <Button
            type="button"
            className="mt-3"
            size="sm"
            disabled={clearState.isLoading}
            onClick={() => void onClearPreparation()}
          >
            {t('vehicles.ops.lifecycle.clearPreparation')}
          </Button>
        ) : null}
        {summary.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {summary.error ? <ErrorState error={summary.error} onRetry={summary.refetch} /> : null}
        {metrics ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <InfoLine
              label={t('vehicles.ops.lifecycle.fuelSpend')}
              value={String(metrics.fuelSpend ?? '0')}
              ltr
            />
            <InfoLine
              label={t('vehicles.ops.lifecycle.openClaims')}
              value={String(metrics.openClaims ?? 0)}
              ltr
            />
            <InfoLine
              label={t('vehicles.ops.lifecycle.inspections')}
              value={String(metrics.inspections ?? 0)}
              ltr
            />
            <InfoLine
              label={t('vehicles.ops.lifecycle.activeRates')}
              value={String(metrics.activeRates ?? 0)}
              ltr
            />
          </div>
        ) : null}
      </Card>

      <Card title={t('vehicles.ops.gps.title')} description={t('vehicles.ops.gps.description')}>
        <div className="grid gap-2">
          <InfoLine
            label={t('vehicles.ops.gps.lastFix')}
            value={
              vehicle.gps?.gpsUpdatedAt
                ? formatDateTime(vehicle.gps.gpsUpdatedAt, locale)
                : t('common.notSet')
            }
          />
          <InfoLine
            label={t('vehicles.ops.gps.stale')}
            value={vehicle.gps?.stale ? t('common.yes') : t('common.no')}
          />
          <InfoLine
            label={t('vehicles.ops.gps.immobilize')}
            value={t('vehicles.ops.gps.immobilizeUnsupported')}
          />
        </div>
        {canUpdate ? (
          <form className="mt-3 grid gap-3 sm:grid-cols-2" noValidate onSubmit={onSaveGps}>
            <Input
              label={t('vehicles.form.latitude')}
              dir="ltr"
              numeric="signed-decimal"
              value={latitude}
              error={tm(latitudeError)}
              onChange={(event) => {
                setLatitude(event.target.value)
                setLatitudeError(undefined)
              }}
              required
            />
            <Input
              label={t('vehicles.form.longitude')}
              dir="ltr"
              numeric="signed-decimal"
              value={longitude}
              error={tm(longitudeError)}
              onChange={(event) => {
                setLongitude(event.target.value)
                setLongitudeError(undefined)
              }}
              required
            />
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={gpsState.isLoading}>
                {t('vehicles.ops.gps.save')}
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <Card
        title={t('vehicles.ops.acquisition.title')}
        description={t('vehicles.ops.acquisition.description')}
        className="xl:col-span-2"
      >
        <p className="text-muted mb-3 text-sm">{t('vehicles.ops.acquisition.poHint')}</p>
        <p className="text-muted mb-3 text-sm">
          {vehicle.ownershipType === 'company' || vehicle.ownershipType === 'financed'
            ? t('vehicles.ops.acquisition.purchasableHint')
            : t('vehicles.ops.acquisition.notPurchasableHint')}
        </p>
        <InfoLine
          label={t('vehicles.ops.acquisition.assetRecognized')}
          value={
            vehicle.acquisition?.assetRecognized ? t('common.yes') : t('common.no')
          }
        />
        {canUpdate ? (
          <form className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={onSaveAcquisition}>
            <Input
              label={t('vehicles.ops.acquisition.purchaseOrderId')}
              value={acquisition.purchaseOrderId}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, purchaseOrderId: event.target.value }))
              }
            />
            <Input
              label={t('vehicles.ops.acquisition.goodsReceiptId')}
              value={acquisition.goodsReceiptId}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, goodsReceiptId: event.target.value }))
              }
            />
            <Input
              label={t('vehicles.ops.acquisition.vendorInvoiceId')}
              value={acquisition.vendorInvoiceId}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, vendorInvoiceId: event.target.value }))
              }
            />
            <Input
              label={t('vehicles.ops.acquisition.landedCost')}
              value={acquisition.landedCost}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, landedCost: event.target.value }))
              }
              numeric="decimal"
            />
            <Input
              label={t('vehicles.ops.acquisition.landedCostCurrency')}
              value={acquisition.landedCostCurrency}
              onChange={(event) =>
                setAcquisition((current) => ({
                  ...current,
                  landedCostCurrency: event.target.value.toUpperCase(),
                }))
              }
            />
            <Input
              label={t('vehicles.ops.acquisition.financingId')}
              value={acquisition.financingId}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, financingId: event.target.value }))
              }
            />
            <Input
              label={t('vehicles.ops.acquisition.investorId')}
              value={acquisition.investorId}
              onChange={(event) =>
                setAcquisition((current) => ({ ...current, investorId: event.target.value }))
              }
            />
            {vehicle.ownershipType === 'company' || vehicle.ownershipType === 'financed' ? (
              <label className="text-ink flex items-center gap-2 text-sm md:col-span-2">
                <input
                  type="checkbox"
                  checked={acquisition.recognizeAsset}
                  onChange={(event) =>
                    setAcquisition((current) => ({
                      ...current,
                      recognizeAsset: event.target.checked,
                    }))
                  }
                />
                {t('vehicles.ops.acquisition.recognizeAsset')}
              </label>
            ) : null}
            <div className="md:col-span-2">
              <Button type="submit" size="sm" disabled={acquisitionState.isLoading}>
                {t('vehicles.ops.acquisition.save')}
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <Card
        title={t('vehicles.ops.plateHistory.title')}
        description={t('vehicles.ops.plateHistory.description')}
        className="xl:col-span-2"
      >
        {plateHistory.isLoading ||
        plateHistory.isUninitialized ||
        (plateHistory.isFetching && !plateHistory.data) ? (
          <LoadingState label={t('common.loading')} />
        ) : null}
        {plateHistory.error ? (
          <ErrorState error={plateHistory.error} onRetry={plateHistory.refetch} />
        ) : null}
        {!plateHistory.isLoading &&
        !plateHistory.isUninitialized &&
        !plateHistory.isFetching &&
        !plateHistory.error &&
        asItems(plateHistory.data).length === 0 ? (
          <p className="text-muted text-sm">{t('vehicles.ops.plateHistory.empty')}</p>
        ) : null}
        {asItems(plateHistory.data).length > 0 ? (
          <ul className="divide-line divide-y">
            {asItems(plateHistory.data).map((row) => (
              <li key={readString(row, 'id')} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-ink font-medium">
                  {readString(row, 'field')}:{' '}
                  <span dir="ltr">
                    {readString(row, 'previousValue', '—')} → {readString(row, 'nextValue', '—')}
                  </span>
                </span>
                <span className="text-muted">
                  {formatDateTime(readString(row, 'createdAt', ''), locale)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  )
}

export function VehicleFuelSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const canUpdate = can(PERMISSIONS.vehicleUpdate)
  const query = useGetVehicleFuelLogsQuery(vehicle.id)
  const [addLog, addState] = useAddVehicleFuelLogMutation()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    occurredAt: nowLocalInput(),
    liters: '',
    amount: '',
    currency: 'AED',
    odometerKm: '',
    notes: '',
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await addLog({
        id: vehicle.id,
        body: {
          occurredAt: localDateTimeToIso(form.occurredAt),
          liters: form.liters.trim(),
          amount: form.amount.trim(),
          currency: form.currency.trim().toUpperCase(),
          ...(form.odometerKm ? { odometerKm: Number(form.odometerKm) } : {}),
          ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        },
      }).unwrap()
      setForm((current) => ({
        ...current,
        liters: '',
        amount: '',
        odometerKm: '',
        notes: '',
        occurredAt: nowLocalInput(),
      }))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  const columns: DataTableColumn<Record<string, unknown>>[] = [
    {
      id: 'when',
      header: t('vehicles.ops.fuel.columns.when'),
      cell: (row) => formatDateTime(readString(row, 'occurredAt', ''), locale),
    },
    {
      id: 'liters',
      header: t('vehicles.ops.fuel.columns.liters'),
      cell: (row) => <span dir="ltr">{readString(row, 'liters')}</span>,
    },
    {
      id: 'amount',
      header: t('vehicles.ops.fuel.columns.amount'),
      cell: (row) => (
        <span dir="ltr">
          {readString(row, 'amount')} {readString(row, 'currency', '')}
        </span>
      ),
    },
    {
      id: 'odometer',
      header: t('vehicles.ops.fuel.columns.odometer'),
      cell: (row) => {
        const value = readNumber(row, 'odometerKm')
        return value == null ? '—' : <span dir="ltr">{value.toLocaleString(locale)}</span>
      },
    },
  ]

  return (
    <div className="grid gap-4">
      {canUpdate ? (
        <Card title={t('vehicles.ops.fuel.addTitle')}>
          <FormError message={error ? tm(error) : null} />
          <form className="grid gap-3 md:grid-cols-3" onSubmit={onSubmit}>
            <Input
              label={t('vehicles.ops.fuel.occurredAt')}
              type="datetime-local"
              value={form.occurredAt}
              onChange={(event) => setForm((current) => ({ ...current, occurredAt: event.target.value }))}
              required
            />
            <Input
              label={t('vehicles.ops.fuel.liters')}
              value={form.liters}
              onChange={(event) => setForm((current) => ({ ...current, liters: event.target.value }))}
              numeric="decimal"
              required
            />
            <Input
              label={t('vehicles.ops.fuel.amount')}
              value={form.amount}
              onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
              numeric="decimal"
              required
            />
            <Input
              label={t('vehicles.ops.fuel.currency')}
              value={form.currency}
              onChange={(event) =>
                setForm((current) => ({ ...current, currency: event.target.value.toUpperCase() }))
              }
              required
            />
            <Input
              label={t('vehicles.ops.fuel.odometer')}
              value={form.odometerKm}
              onChange={(event) => setForm((current) => ({ ...current, odometerKm: event.target.value }))}
              numeric="integer"
            />
            <Input
              label={t('vehicles.ops.fuel.notes')}
              value={form.notes}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            />
            <div className="md:col-span-3">
              <Button type="submit" size="sm" disabled={addState.isLoading}>
                {t('vehicles.ops.fuel.submit')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <Card title={t('vehicles.detail.nav.fuel')}>
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(data) => asItems(data).length === 0}
          emptyTitle={t('vehicles.ops.fuel.emptyTitle')}
          emptyDescription={t('vehicles.ops.fuel.emptyDescription')}
        >
          {(data) => (
            <div className="border-line overflow-x-auto rounded-lg border">
              <DataTable
                columns={columns}
                rows={asItems(data)}
                rowKey={(row) => readString(row, 'id')}
              />
            </div>
          )}
        </QueryState>
      </Card>
    </div>
  )
}

export function VehicleInspectionsSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const canUpdate = can(PERMISSIONS.vehicleUpdate)
  const query = useGetVehicleInspectionsQuery(vehicle.id)
  const [createInspection, createState] = useCreateVehicleInspectionMutation()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    kind: 'periodic',
    occurredAt: nowLocalInput(),
    mileageKm: String(vehicle.mileageKm || ''),
    fuelPercent: '',
    damageNotes: '',
    signatureName: '',
    createsCustomerLiability: false,
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await createInspection({
        id: vehicle.id,
        body: {
          kind: form.kind,
          occurredAt: localDateTimeToIso(form.occurredAt),
          ...(form.mileageKm ? { mileageKm: Number(form.mileageKm) } : {}),
          ...(form.fuelPercent ? { fuelPercent: Number(form.fuelPercent) } : {}),
          ...(form.damageNotes.trim() ? { damageNotes: form.damageNotes.trim() } : {}),
          ...(form.signatureName.trim() ? { signatureName: form.signatureName.trim() } : {}),
          createsCustomerLiability: form.createsCustomerLiability,
        },
      }).unwrap()
      setForm((current) => ({
        ...current,
        damageNotes: '',
        signatureName: '',
        createsCustomerLiability: false,
        occurredAt: nowLocalInput(),
      }))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <div className="grid gap-4">
      {canUpdate ? (
        <Card title={t('vehicles.ops.inspections.addTitle')} description={t('vehicles.ops.inspections.liabilityHint')}>
          <FormError message={error ? tm(error) : null} />
          <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit}>
            <Select
              label={t('vehicles.ops.inspections.kind')}
              value={form.kind}
              onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value }))}
              options={[
                { value: 'handover', label: t('vehicles.ops.inspections.kinds.handover') },
                { value: 'return', label: t('vehicles.ops.inspections.kinds.return') },
                { value: 'periodic', label: t('vehicles.ops.inspections.kinds.periodic') },
                { value: 'damage', label: t('vehicles.ops.inspections.kinds.damage') },
                { value: 'prep', label: t('vehicles.ops.inspections.kinds.prep') },
              ]}
            />
            <Input
              label={t('vehicles.ops.inspections.occurredAt')}
              type="datetime-local"
              value={form.occurredAt}
              onChange={(event) => setForm((current) => ({ ...current, occurredAt: event.target.value }))}
              required
            />
            <Input
              label={t('vehicles.ops.inspections.mileage')}
              value={form.mileageKm}
              onChange={(event) => setForm((current) => ({ ...current, mileageKm: event.target.value }))}
              numeric="integer"
            />
            <Input
              label={t('vehicles.ops.inspections.fuelPercent')}
              value={form.fuelPercent}
              onChange={(event) => setForm((current) => ({ ...current, fuelPercent: event.target.value }))}
              numeric="decimal"
            />
            <Input
              label={t('vehicles.ops.inspections.signature')}
              value={form.signatureName}
              onChange={(event) =>
                setForm((current) => ({ ...current, signatureName: event.target.value }))
              }
            />
            <Textarea
              label={t('vehicles.ops.inspections.damageNotes')}
              value={form.damageNotes}
              onChange={(event) => setForm((current) => ({ ...current, damageNotes: event.target.value }))}
            />
            <label className="text-ink flex items-center gap-2 text-sm md:col-span-2">
              <input
                type="checkbox"
                checked={form.createsCustomerLiability}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    createsCustomerLiability: event.target.checked,
                  }))
                }
              />
              {t('vehicles.ops.inspections.createLiability')}
            </label>
            <div className="md:col-span-2">
              <Button type="submit" size="sm" disabled={createState.isLoading}>
                {t('vehicles.ops.inspections.submit')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <Card title={t('vehicles.detail.nav.inspections')}>
        {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
        {asItems(query.data).length === 0 && !query.isLoading ? (
          <p className="text-muted text-sm">{t('vehicles.ops.inspections.empty')}</p>
        ) : (
          <ul className="divide-line divide-y">
            {asItems(query.data).map((row) => (
              <li key={readString(row, 'id')} className="grid gap-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-ink text-sm font-semibold">{readString(row, 'kind')}</p>
                  <span className="text-muted text-xs">
                    {formatDateTime(readString(row, 'occurredAt', ''), locale)}
                  </span>
                </div>
                <p className="text-muted text-sm">
                  {t('vehicles.ops.inspections.liability')}:{' '}
                  {row.createsCustomerLiability ? t('common.yes') : t('common.no')}
                </p>
                {readString(row, 'damageNotes', '') ? (
                  <p className="text-ink text-sm">{readString(row, 'damageNotes')}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export function VehicleTransfersSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const canUpdate = can(PERMISSIONS.vehicleUpdate)
  const branches = useBranchOptions({ organizationId: vehicle.organizationId })
  const query = useGetVehicleTransfersQuery(vehicle.id)
  const [requestTransfer, requestState] = useRequestVehicleTransferMutation()
  const [completeTransfer, completeState] = useCompleteVehicleTransferMutation()
  const [error, setError] = useState<string | null>(null)
  const [toBranchId, setToBranchId] = useState('')
  const [reason, setReason] = useState('')
  const [parkingSlot, setParkingSlot] = useState('')

  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => branch.id !== vehicle.branchId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, vehicle.branchId],
  )

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await requestTransfer({
        id: vehicle.id,
        body: {
          toBranchId,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(parkingSlot.trim() ? { parkingSlot: parkingSlot.trim() } : {}),
        },
      }).unwrap()
      setToBranchId('')
      setReason('')
      setParkingSlot('')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function onComplete(transferId: string) {
    setError(null)
    try {
      await completeTransfer({ id: vehicle.id, transferId }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <div className="grid gap-4">
      {canUpdate ? (
        <Card title={t('vehicles.ops.transfers.addTitle')}>
          <FormError message={error ? tm(error) : null} />
          <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit}>
            <Select
              label={t('vehicles.ops.transfers.toBranch')}
              value={toBranchId}
              onChange={(event) => setToBranchId(event.target.value)}
              options={[
                { value: '', label: t('vehicles.form.selectBranch') },
                ...branchOptions,
              ]}
              required
            />
            <Input
              label={t('vehicles.ops.transfers.parkingSlot')}
              value={parkingSlot}
              onChange={(event) => setParkingSlot(event.target.value)}
            />
            <div className="md:col-span-2">
              <Input
                label={t('vehicles.ops.transfers.reason')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" size="sm" disabled={requestState.isLoading || !toBranchId}>
                {t('vehicles.ops.transfers.submit')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <Card title={t('vehicles.detail.nav.transfers')}>
        {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
        {asItems(query.data).length === 0 && !query.isLoading ? (
          <p className="text-muted text-sm">{t('vehicles.ops.transfers.empty')}</p>
        ) : (
          <ul className="divide-line divide-y">
            {asItems(query.data).map((row) => {
              const id = readString(row, 'id')
              const status = readString(row, 'status')
              const fromName =
                branches.nameById.get(readString(row, 'fromBranchId', '')) ??
                readString(row, 'fromBranchId')
              const toName =
                branches.nameById.get(readString(row, 'toBranchId', '')) ??
                readString(row, 'toBranchId')
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="grid gap-1 text-sm">
                    <p className="text-ink font-medium">
                      {fromName} → {toName}
                    </p>
                    <p className="text-muted">
                      {status} · {formatDateTime(readString(row, 'createdAt', ''), locale)}
                    </p>
                  </div>
                  {canUpdate && status === 'requested' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={completeState.isLoading}
                      onClick={() => void onComplete(id)}
                    >
                      {t('vehicles.ops.transfers.complete')}
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}

export function VehicleClaimsSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const canUpdate = can(PERMISSIONS.vehicleManageDocuments)
  const query = useGetVehicleClaimsQuery(vehicle.id)
  const [createClaim, createState] = useCreateVehicleClaimMutation()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    claimNumber: '',
    insurer: '',
    occurredAt: nowLocalInput(),
    description: '',
    amount: '',
    currency: 'AED',
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await createClaim({
        id: vehicle.id,
        body: {
          claimNumber: form.claimNumber.trim(),
          occurredAt: localDateTimeToIso(form.occurredAt),
          description: form.description.trim(),
          ...(form.insurer.trim() ? { insurer: form.insurer.trim() } : {}),
          ...(form.amount.trim() ? { amount: form.amount.trim() } : {}),
          ...(form.currency.trim() ? { currency: form.currency.trim().toUpperCase() } : {}),
        },
      }).unwrap()
      setForm({
        claimNumber: '',
        insurer: '',
        occurredAt: nowLocalInput(),
        description: '',
        amount: '',
        currency: 'AED',
      })
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <div className="grid gap-4">
      {canUpdate ? (
        <Card title={t('vehicles.ops.claims.addTitle')}>
          <FormError message={error ? tm(error) : null} />
          <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit}>
            <Input
              label={t('vehicles.ops.claims.claimNumber')}
              value={form.claimNumber}
              onChange={(event) => setForm((current) => ({ ...current, claimNumber: event.target.value }))}
              required
            />
            <Input
              label={t('vehicles.ops.claims.insurer')}
              value={form.insurer}
              onChange={(event) => setForm((current) => ({ ...current, insurer: event.target.value }))}
            />
            <Input
              label={t('vehicles.ops.claims.occurredAt')}
              type="datetime-local"
              value={form.occurredAt}
              onChange={(event) => setForm((current) => ({ ...current, occurredAt: event.target.value }))}
              required
            />
            <Input
              label={t('vehicles.ops.claims.amount')}
              value={form.amount}
              onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
              numeric="decimal"
            />
            <div className="md:col-span-2">
              <Textarea
                label={t('vehicles.ops.claims.description')}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                required
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" size="sm" disabled={createState.isLoading}>
                {t('vehicles.ops.claims.submit')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <Card title={t('vehicles.detail.nav.claims')}>
        {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
        {asItems(query.data).length === 0 && !query.isLoading ? (
          <p className="text-muted text-sm">{t('vehicles.ops.claims.empty')}</p>
        ) : (
          <ul className="divide-line divide-y">
            {asItems(query.data).map((row) => (
              <li key={readString(row, 'id')} className="grid gap-1 py-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-ink font-semibold" dir="ltr">
                    {readString(row, 'claimNumber')}
                  </p>
                  <span className="text-muted">
                    {formatDateTime(readString(row, 'occurredAt', ''), locale)}
                  </span>
                </div>
                <p className="text-muted">{readString(row, 'status')}</p>
                <p className="text-ink">{readString(row, 'description')}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export function VehicleMaintenanceSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale } = useTranslation()
  const query = useGetWorkOrdersQuery({
    page: 1,
    pageSize: API_MAX_PAGE_SIZE,
    vehicleId: vehicle.id,
    sort: 'createdAt',
    order: 'desc',
  })

  return (
    <Card
      title={t('vehicles.detail.nav.maintenance')}
      description={t('vehicles.ops.maintenance.description')}
      action={
        <Link className="text-brand text-sm font-medium" to={appConfig.routes.service}>
          {t('vehicles.ops.maintenance.openService')}
        </Link>
      }
    >
      {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
      {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
      {query.data?.items.length === 0 ? (
        <p className="text-muted text-sm">{t('vehicles.ops.maintenance.empty')}</p>
      ) : null}
      {query.data?.items.length ? (
        <ul className="divide-line divide-y">
          {query.data.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="grid gap-1 text-sm">
                <Link
                  to={`${appConfig.routes.service}/${encodeURIComponent(item.id)}`}
                  className="text-brand font-medium hover:underline"
                  dir="ltr"
                >
                  {item.documentNumber ?? item.id}
                </Link>
                <p className="text-muted">
                  {item.serviceType} · {formatDateTime(item.createdAt ?? '', locale)}
                </p>
              </div>
              <StatusBadge value={item.status} options={[]} />
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}

export function VehicleExpensesSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale } = useTranslation()
  const query = useGetExpensesQuery({
    page: 1,
    pageSize: API_MAX_PAGE_SIZE,
    vehicleId: vehicle.id,
    sort: 'expenseDate',
    order: 'desc',
  })
  const summary = useGetVehicleExpenseSummaryQuery(vehicle.id)

  return (
    <Card
      title={t('vehicles.detail.nav.expenses')}
      action={
        <Link className="text-brand text-sm font-medium" to={appConfig.routes.expenses}>
          {t('vehicles.ops.expenses.open')}
        </Link>
      }
    >
      {summary.data ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.total')}</span>{' '}
            <span dir="ltr">{summary.data.totalExpenses}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.fuel')}</span>{' '}
            <span dir="ltr">{summary.data.fuelCost}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.maintenance')}</span>{' '}
            <span dir="ltr">{summary.data.maintenanceCost}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.costPerKm')}</span>{' '}
            <span dir="ltr">{summary.data.costPerKm ?? t('common.notSetDash')}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.revenue')}</span>{' '}
            <span dir="ltr">{summary.data.revenue}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.insurance')}</span>{' '}
            <span dir="ltr">{summary.data.insuranceCost ?? '0.00'}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.repairs')}</span>{' '}
            <span dir="ltr">{summary.data.repairCost ?? '0.00'}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.fines')}</span>{' '}
            <span dir="ltr">{summary.data.fineCost ?? '0.00'}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.workOrders')}</span>{' '}
            <span dir="ltr">{summary.data.workOrderCost ?? '0.00'}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.profitability')}</span>{' '}
            <span dir="ltr">{summary.data.profitability}</span>
          </p>
          <p>
            <span className="text-muted">{t('vehicles.ops.expenses.byCategory')}</span>{' '}
            {summary.data.byCategory.map((row) => `${row.categoryCode} ${row.amount}`).join(' · ') ||
              t('common.notSetDash')}
          </p>
          <p className="sm:col-span-2">
            <span className="text-muted">{t('vehicles.ops.expenses.byMonth')}</span>{' '}
            {summary.data.byMonth.map((row) => `${row.month} ${row.amount}`).join(' · ') ||
              t('common.notSetDash')}
          </p>
        </div>
      ) : null}
      {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
      {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
      {query.data?.items.length === 0 ? (
        <p className="text-muted text-sm">{t('vehicles.ops.expenses.empty')}</p>
      ) : null}
      {query.data?.items.length ? (
        <ul className="divide-line divide-y">
          {query.data.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="grid gap-1">
                <p className="text-ink font-medium">{item.description}</p>
                <p className="text-muted">
                  {item.categoryName ?? item.categoryCode} ·{' '}
                  {formatDateTime(item.expenseDate, locale)}
                </p>
              </div>
              <span className="text-ink font-semibold" dir="ltr">
                {item.totalAmount} {item.currency}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}

export function VehicleFinesSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale } = useTranslation()
  const fines = useGetFinesQuery({
    page: 1,
    pageSize: API_MAX_PAGE_SIZE,
    vehicleId: vehicle.id,
    sort: 'eventAt',
    order: 'desc',
  })
  const tolls = useGetTollsQuery({
    page: 1,
    pageSize: API_MAX_PAGE_SIZE,
    vehicleId: vehicle.id,
    sort: 'eventAt',
    order: 'desc',
  })

  return (
    <div className="grid gap-4">
      <Card
        title={t('vehicles.ops.fines.title')}
        action={
          <Link className="text-brand text-sm font-medium" to={appConfig.routes.fines}>
            {t('vehicles.ops.fines.open')}
          </Link>
        }
      >
        {fines.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {fines.error ? <ErrorState error={fines.error} onRetry={fines.refetch} /> : null}
        {fines.data?.items.length === 0 ? (
          <p className="text-muted text-sm">{t('vehicles.ops.fines.empty')}</p>
        ) : null}
        {fines.data?.items.length ? (
          <ul className="divide-line divide-y">
            {fines.data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                <div className="grid gap-1">
                  <p className="text-ink font-medium" dir="ltr">
                    {item.externalReference}
                  </p>
                  <p className="text-muted">{formatDateTime(item.eventAt, locale)}</p>
                </div>
                <span dir="ltr">
                  {item.amount} {item.currency}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
      <Card title={t('vehicles.ops.tolls.title')}>
        {tolls.isLoading ? <LoadingState label={t('common.loading')} /> : null}
        {tolls.error ? <ErrorState error={tolls.error} onRetry={tolls.refetch} /> : null}
        {tolls.data?.items.length === 0 ? (
          <p className="text-muted text-sm">{t('vehicles.ops.tolls.empty')}</p>
        ) : null}
        {tolls.data?.items.length ? (
          <ul className="divide-line divide-y">
            {tolls.data.items.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                <div className="grid gap-1">
                  <p className="text-ink font-medium" dir="ltr">
                    {item.externalReference}
                  </p>
                  <p className="text-muted">{formatDateTime(item.eventAt, locale)}</p>
                </div>
                <span dir="ltr">
                  {item.amount} {item.currency}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  )
}

export function VehicleBookingsSection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale } = useTranslation()
  const options = useBookingOptions()
  const query = useGetBookingsQuery({
    page: 1,
    pageSize: API_MAX_PAGE_SIZE,
    vehicleId: vehicle.id,
    sort: 'startsAt',
    order: 'desc',
  })

  return (
    <Card
      title={t('vehicles.detail.nav.bookings')}
      action={
        <Link className="text-brand text-sm font-medium" to={appConfig.routes.bookings}>
          {t('vehicles.ops.bookings.open')}
        </Link>
      }
    >
      {query.isLoading ? <LoadingState label={t('common.loading')} /> : null}
      {query.error ? <ErrorState error={query.error} onRetry={query.refetch} /> : null}
      {query.data?.items.length === 0 ? (
        <p className="text-muted text-sm">{t('vehicles.ops.bookings.empty')}</p>
      ) : null}
      {query.data?.items.length ? (
        <ul className="divide-line divide-y">
          {query.data.items.map((booking) => (
            <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="grid gap-1 text-sm">
                <Link
                  to={`${appConfig.routes.bookings}/${encodeURIComponent(booking.id)}`}
                  className="text-brand font-medium hover:underline"
                  dir="ltr"
                >
                  {booking.bookingNumber ?? booking.id}
                </Link>
                <p className="text-muted">
                  {formatDateTime(booking.startsAt, locale)} – {formatDateTime(booking.endsAt, locale)}
                </p>
              </div>
              <StatusBadge value={booking.status} options={options.statusOptions} />
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}

function InfoLine({
  label,
  value,
  ltr,
}: {
  label: string
  value: string
  ltr?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-muted shrink-0">{label}</span>
      <span className="text-ink text-end font-medium" dir={ltr ? 'ltr' : undefined}>
        {value}
      </span>
    </div>
  )
}
