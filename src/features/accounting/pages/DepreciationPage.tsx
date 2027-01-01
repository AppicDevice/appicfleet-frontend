import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { appConfig } from '@/config/app.config'
import {
  useCapitalizeFixedAssetMutation,
  useCreateFixedAssetMutation,
  useDisposeFixedAssetMutation,
  useGetFixedAssetQuery,
  useGetFixedAssetsQuery,
  useImpairFixedAssetMutation,
  useLazyPreviewDepreciationQuery,
  useRevalueFixedAssetMutation,
  useRunDepreciationMutation,
  useTransferFixedAssetMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useGetVendorsQuery } from '@/features/procurement/api/procurementApi'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type AssetRow = {
  id: string
  assetNumber: string
  name: string
  category?: string
  cost: string
  residualValue: string
  accumulatedDepreciation?: string
  bookValue?: string
  usefulLifeMonths: number
  status: string
  location?: string
  branchId?: string
  availableForUseDate?: string
}

type ScheduleRow = {
  periodKey: string
  openingNetBookValue: string
  depreciationAmount: string
  accumulatedDepreciation: string
  closingNetBookValue: string
  posted: boolean
}

type HistoryRow = {
  at: string
  action: string
  detail?: Record<string, unknown>
}

const emptyForm = {
  assetNumber: '',
  name: '',
  category: 'EQUIPMENT',
  purchaseDate: todayDateInput(),
  supplierId: '',
  purchaseInvoice: '',
  acquisitionCost: '',
  recoverableVat: '0.00',
  residualValue: '6000.00',
  usefulLifeMonths: '60',
  method: 'STRAIGHT_LINE',
  taxDepreciationMethod: '',
  decliningRatePercent: '20.00',
  availableForUseDate: todayDateInput(),
  location: '',
  vehicleId: '',
}

function isoDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`).toISOString()
}

export function DepreciationPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.depreciation.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: Boolean(legalEntityId) && !organizationScope.needsOrganization,
  })
  const [branchId, setBranchId] = useState('')
  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => !legalEntityId || branch.legalEntityId === legalEntityId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, legalEntityId],
  )
  const [selectedId, setSelectedId] = useState('')
  const [asOfDate, setAsOfDate] = useState(todayDateInput())
  const [preview, setPreview] = useState<Record<string, unknown>>()
  const [error, setError] = useState<string>()
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [assetForm, setAssetForm] = useState(emptyForm)
  const [proceeds, setProceeds] = useState('0.00')
  const [disposalKind, setDisposalKind] = useState('SALE')
  const [transferBranchId, setTransferBranchId] = useState('')
  const [transferLocation, setTransferLocation] = useState('')
  const [revalueCost, setRevalueCost] = useState('')
  const [impairAmount, setImpairAmount] = useState('')
  const canManage = can(PERMISSIONS.accountingManageAssets)

  const query = useGetFixedAssetsQuery(
    {
      page: 1,
      pageSize: 50,
      legalEntityId: legalEntityId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const detailQuery = useGetFixedAssetQuery(selectedId, { skip: !selectedId })
  const vendorsQuery = useGetVendorsQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE },
    { skip: organizationScope.needsOrganization },
  )
  const vehiclesQuery = useGetVehiclesQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createAsset, createState] = useCreateFixedAssetMutation()
  const [capitalizeAsset, capitalizeState] = useCapitalizeFixedAssetMutation()
  const [runDepreciation, runState] = useRunDepreciationMutation()
  const [disposeAsset, disposeState] = useDisposeFixedAssetMutation()
  const [transferAsset, transferState] = useTransferFixedAssetMutation()
  const [revalueAsset, revalueState] = useRevalueFixedAssetMutation()
  const [impairAsset, impairState] = useImpairFixedAssetMutation()
  const [loadPreview] = useLazyPreviewDepreciationQuery()

  const selected = useMemo(
    () => (query.data?.items as AssetRow[] | undefined)?.find((row) => row.id === selectedId),
    [query.data, selectedId],
  )
  const detail = detailQuery.data
  const schedule = (detail?.schedule as ScheduleRow[] | undefined) ?? []
  const history = (detail?.history as HistoryRow[] | undefined) ?? []
  const ownedVehicles = (vehiclesQuery.data?.items ?? []).filter(
    (vehicle) => vehicle.ownershipType === 'company' || vehicle.ownershipType === 'financed',
  )

  useEffect(() => {
    if (selected?.availableForUseDate) {
      setAsOfDate(selected.availableForUseDate.slice(0, 10))
    }
    setPreview(undefined)
  }, [selected?.availableForUseDate, selectedId])

  const columns: DataTableColumn<AssetRow>[] = [
    { id: 'number', header: t('accounting.depreciation.assetNumber'), cell: (row) => <span dir="ltr">{row.assetNumber}</span> },
    { id: 'name', header: t('accounting.fields.name'), cell: (row) => row.name },
    { id: 'category', header: t('accounting.depreciation.category'), cell: (row) => row.category ?? '—' },
    { id: 'cost', header: t('accounting.depreciation.capitalizedCost'), cell: (row) => <span dir="ltr">{row.cost}</span> },
    { id: 'accum', header: t('accounting.depreciation.accumulated'), cell: (row) => <span dir="ltr">{row.accumulatedDepreciation ?? '0.00'}</span> },
    { id: 'book', header: t('accounting.depreciation.bookValue'), cell: (row) => <span dir="ltr">{row.bookValue ?? '—'}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
          {t('accounting.depreciation.select')}
        </Button>
      ),
    },
  ]

  async function submitAsset() {
    if (!legalEntityId || !branchId) {
      setError(t('accounting.depreciation.entityBranchRequired'))
      return
    }
    if (
      !assetForm.assetNumber.trim() ||
      !assetForm.name.trim() ||
      !assetForm.acquisitionCost ||
      !assetForm.residualValue ||
      !assetForm.availableForUseDate ||
      !Number.isInteger(Number(assetForm.usefulLifeMonths)) ||
      Number(assetForm.usefulLifeMonths) < 1 ||
      Number(assetForm.usefulLifeMonths) > 600
    ) {
      setError(t('accounting.depreciation.requiredFields'))
      return
    }
    setError(undefined)
    try {
      const created = await createAsset({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        branchId,
        assetNumber: assetForm.assetNumber.trim(),
        name: assetForm.name.trim(),
        category: assetForm.category,
        purchaseDate: isoDate(assetForm.purchaseDate),
        supplierId: assetForm.supplierId || undefined,
        purchaseInvoice: assetForm.purchaseInvoice.trim() || undefined,
        acquisitionCost: assetForm.acquisitionCost,
        recoverableVat: assetForm.recoverableVat || '0.00',
        residualValue: assetForm.residualValue,
        usefulLifeMonths: Number(assetForm.usefulLifeMonths),
        method: assetForm.method,
        taxDepreciationMethod: assetForm.taxDepreciationMethod.trim() || undefined,
        decliningRatePercent: assetForm.method === 'DECLINING_BALANCE' ? assetForm.decliningRatePercent : undefined,
        availableForUseDate: isoDate(assetForm.availableForUseDate),
        location: assetForm.location.trim() || undefined,
        vehicleId: assetForm.vehicleId || undefined,
      }).unwrap()
      setSelectedId(String(created.id))
      setAssetForm({ ...emptyForm, purchaseDate: todayDateInput(), availableForUseDate: todayDateInput() })
      setShowCreateForm(false)
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPreview() {
    if (!selected) return
    setError(undefined)
    try {
      setPreview(await loadPreview({ id: selected.id, asOf: isoDate(asOfDate) }).unwrap())
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPost() {
    if (!selected) return
    setError(undefined)
    try {
      await runDepreciation({ id: selected.id, body: { post: true, asOf: isoDate(asOfDate) } }).unwrap()
      setPreview(await loadPreview({ id: selected.id, asOf: isoDate(asOfDate) }).unwrap())
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runAction(action: () => Promise<unknown>) {
    setError(undefined)
    try {
      await action()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('accounting.depreciation.title')}
        description={t('accounting.depreciation.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.accountingJournals}>
              {t('accounting.overview.links.journals')}
            </Link>
            {canManage ? (
              <Button type="button" onClick={() => setShowCreateForm((current) => !current)}>
                {showCreateForm ? t('common.cancel') : t('accounting.depreciation.createAsset')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t('accounting.fields.legalEntity')}
          value={legalEntityId}
          onChange={(event) => {
            setLegalEntityId(event.target.value)
            setBranchId('')
          }}
          options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
        />
        <Select
          label={t('accounting.fields.branch')}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[{ value: '', label: t('common.none') }, ...branchOptions]}
        />
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {showCreateForm && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-3">
          <Input
            label={t('accounting.depreciation.assetNumber')}
            value={assetForm.assetNumber}
            onChange={(event) => setAssetForm((current) => ({ ...current, assetNumber: event.target.value }))}
            maxLength={40}
            required
          />
          <Input
            label={t('accounting.fields.name')}
            value={assetForm.name}
            onChange={(event) => setAssetForm((current) => ({ ...current, name: event.target.value }))}
            maxLength={200}
            required
          />
          <Select
            label={t('accounting.depreciation.category')}
            value={assetForm.category}
            onChange={(event) => setAssetForm((current) => ({ ...current, category: event.target.value }))}
            options={[
              { value: 'VEHICLE', label: t('accounting.depreciation.categories.vehicle') },
              { value: 'EQUIPMENT', label: t('accounting.depreciation.categories.equipment') },
              { value: 'BUILDING', label: t('accounting.depreciation.categories.building') },
              { value: 'FURNITURE', label: t('accounting.depreciation.categories.furniture') },
              { value: 'OTHER', label: t('accounting.depreciation.categories.other') },
            ]}
          />
          <Input
            label={t('accounting.depreciation.purchaseDate')}
            type="date"
            value={assetForm.purchaseDate}
            onChange={(event) => setAssetForm((current) => ({ ...current, purchaseDate: event.target.value }))}
            required
          />
          <Select
            label={t('accounting.depreciation.supplier')}
            value={assetForm.supplierId}
            onChange={(event) => setAssetForm((current) => ({ ...current, supplierId: event.target.value }))}
            options={[
              { value: '', label: t('common.none') },
              ...(vendorsQuery.data?.items ?? []).map((vendor) => ({ value: vendor.id, label: vendor.name })),
            ]}
          />
          <Input
            label={t('accounting.depreciation.purchaseInvoice')}
            value={assetForm.purchaseInvoice}
            onChange={(event) => setAssetForm((current) => ({ ...current, purchaseInvoice: event.target.value }))}
          />
          <Input
            label={t('accounting.depreciation.acquisitionCost')}
            value={assetForm.acquisitionCost}
            onChange={(event) => setAssetForm((current) => ({ ...current, acquisitionCost: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('accounting.depreciation.recoverableVat')}
            value={assetForm.recoverableVat}
            onChange={(event) => setAssetForm((current) => ({ ...current, recoverableVat: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
          />
          <Input
            label={t('accounting.depreciation.residual')}
            value={assetForm.residualValue}
            onChange={(event) => setAssetForm((current) => ({ ...current, residualValue: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('accounting.depreciation.usefulLife')}
            type="number"
            min={1}
            max={600}
            value={assetForm.usefulLifeMonths}
            onChange={(event) => setAssetForm((current) => ({ ...current, usefulLifeMonths: event.target.value }))}
            required
          />
          <Select
            label={t('accounting.depreciation.method')}
            value={assetForm.method}
            onChange={(event) => setAssetForm((current) => ({ ...current, method: event.target.value }))}
            options={[
              { value: 'STRAIGHT_LINE', label: t('accounting.depreciation.straightLine') },
              { value: 'DECLINING_BALANCE', label: t('accounting.depreciation.decliningBalance') },
            ]}
          />
          <Input
            label={t('accounting.depreciation.taxMethod')}
            value={assetForm.taxDepreciationMethod}
            onChange={(event) => setAssetForm((current) => ({ ...current, taxDepreciationMethod: event.target.value }))}
          />
          {assetForm.method === 'DECLINING_BALANCE' ? (
            <Input
              label={t('accounting.depreciation.decliningRate')}
              value={assetForm.decliningRatePercent}
              onChange={(event) => setAssetForm((current) => ({ ...current, decliningRatePercent: event.target.value }))}
              inputMode="decimal"
              dir="ltr"
            />
          ) : null}
          <Input
            label={t('accounting.depreciation.availableForUseDate')}
            type="date"
            value={assetForm.availableForUseDate}
            onChange={(event) => setAssetForm((current) => ({ ...current, availableForUseDate: event.target.value }))}
            required
          />
          <Input
            label={t('accounting.depreciation.location')}
            value={assetForm.location}
            onChange={(event) => setAssetForm((current) => ({ ...current, location: event.target.value }))}
          />
          <Select
            label={t('accounting.depreciation.vehicle')}
            value={assetForm.vehicleId}
            onChange={(event) =>
              setAssetForm((current) => ({
                ...current,
                vehicleId: event.target.value,
                category: event.target.value ? 'VEHICLE' : current.category,
              }))
            }
            options={[
              { value: '', label: t('common.none') },
              ...ownedVehicles.map((vehicle) => ({
                value: vehicle.id,
                label: vehicle.plateNumber,
              })),
            ]}
          />
          <div className="md:col-span-2 xl:col-span-3">
            <Button type="button" disabled={createState.isLoading} onClick={() => void submitAsset()}>
              {t('accounting.depreciation.createAsset')}
            </Button>
          </div>
        </section>
      ) : null}

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.depreciation.empty')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items as AssetRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>

      {selected && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4">
          <p className="text-muted text-sm">
            {t('accounting.depreciation.selected')}: {selected.assetNumber} · {selected.name} · {selected.status}
          </p>
          {detail ? (
            <p className="text-muted text-sm" dir="ltr">
              {t('accounting.depreciation.acquisitionCost')} {String(detail.acquisitionCost)} ·{' '}
              {t('accounting.depreciation.recoverableVat')} {String(detail.recoverableVat)} ·{' '}
              {t('accounting.depreciation.capitalizedCost')} {String(detail.capitalizedCost)} ·{' '}
              {t('accounting.depreciation.accumulated')} {String(detail.accumulatedDepreciation)} ·{' '}
              {t('accounting.depreciation.bookValue')} {String(detail.netBookValue ?? detail.bookValue)}
            </p>
          ) : null}
          <div className="grid gap-3 md:grid-cols-3">
            <Input
              label={t('accounting.depreciation.periodDate')}
              type="date"
              value={asOfDate}
              onChange={(event) => setAsOfDate(event.target.value)}
            />
            <Button type="button" variant="secondary" onClick={() => void runPreview()}>
              {t('accounting.depreciation.preview')}
            </Button>
            <Button type="button" disabled={runState.isLoading} onClick={() => void runPost()}>
              {t('accounting.depreciation.run')}
            </Button>
          </div>
          {selected.status === 'draft' || selected.status === 'DRAFT' ? (
            <Button
              type="button"
              disabled={capitalizeState.isLoading}
              onClick={() =>
                void runAction(() => capitalizeAsset({ id: selected.id, body: { fundingSource: 'payable' } }).unwrap())
              }
            >
              {t('accounting.depreciation.capitalize')}
            </Button>
          ) : null}
          {preview ? (
            <Alert tone="info" title={t('accounting.depreciation.previewResult')}>
              <span dir="ltr">
                {String(preview.periodKey)} · {t('accounting.depreciation.openingNbv')} {String(preview.openingNetBookValue ?? preview.bookValueBefore)} ·{' '}
                {String(preview.amount)} · {t('accounting.depreciation.accumulated')} {String(preview.accumulatedDepreciation)} ·{' '}
                {t('accounting.depreciation.closingNbv')} {String(preview.closingNetBookValue ?? preview.bookValueAfter)}
                {preview.alreadyPosted ? ` · ${t('accounting.depreciation.alreadyPosted')}` : ''}
              </span>
            </Alert>
          ) : null}

          <div className="grid gap-3 md:grid-cols-3">
            <Select
              label={t('accounting.depreciation.disposalKind')}
              value={disposalKind}
              onChange={(event) => setDisposalKind(event.target.value)}
              options={[
                { value: 'DISPOSAL', label: t('accounting.depreciation.disposal') },
                { value: 'SALE', label: t('accounting.depreciation.sale') },
                { value: 'WRITE_OFF', label: t('accounting.depreciation.writeOff') },
              ]}
            />
            <Input
              label={t('accounting.depreciation.proceeds')}
              value={proceeds}
              onChange={(event) => setProceeds(event.target.value)}
              inputMode="decimal"
              dir="ltr"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={disposeState.isLoading}
              onClick={() =>
                void runAction(() =>
                  disposeAsset({
                    id: selected.id,
                    body: { kind: disposalKind, proceeds, disposalDate: isoDate(asOfDate) },
                  }).unwrap(),
                )
              }
            >
              {t('accounting.depreciation.dispose')}
            </Button>
            <Select
              label={t('accounting.depreciation.transferBranch')}
              value={transferBranchId}
              onChange={(event) => setTransferBranchId(event.target.value)}
              options={[{ value: '', label: t('common.none') }, ...branchOptions]}
            />
            <Input
              label={t('accounting.depreciation.location')}
              value={transferLocation}
              onChange={(event) => setTransferLocation(event.target.value)}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={transferState.isLoading || !transferBranchId}
              onClick={() =>
                void runAction(() =>
                  transferAsset({
                    id: selected.id,
                    body: { branchId: transferBranchId, location: transferLocation || undefined },
                  }).unwrap(),
                )
              }
            >
              {t('accounting.depreciation.transfer')}
            </Button>
            <Input
              label={t('accounting.depreciation.revalueCost')}
              value={revalueCost}
              onChange={(event) => setRevalueCost(event.target.value)}
              inputMode="decimal"
              dir="ltr"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={revalueState.isLoading || !revalueCost}
              onClick={() =>
                void runAction(() =>
                  revalueAsset({
                    id: selected.id,
                    body: { newCost: revalueCost, approved: true, revaluationDate: isoDate(asOfDate) },
                  }).unwrap(),
                )
              }
            >
              {t('accounting.depreciation.revalue')}
            </Button>
            <Input
              label={t('accounting.depreciation.impairAmount')}
              value={impairAmount}
              onChange={(event) => setImpairAmount(event.target.value)}
              inputMode="decimal"
              dir="ltr"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={impairState.isLoading || !impairAmount}
              onClick={() =>
                void runAction(() =>
                  impairAsset({
                    id: selected.id,
                    body: { amount: impairAmount, impairmentDate: isoDate(asOfDate) },
                  }).unwrap(),
                )
              }
            >
              {t('accounting.depreciation.impair')}
            </Button>
          </div>

          {schedule.length > 0 ? (
            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium">{t('accounting.depreciation.schedule')}</p>
              <DataTable
                columns={[
                  { id: 'period', header: t('accounting.depreciation.period'), cell: (row) => row.periodKey },
                  { id: 'open', header: t('accounting.depreciation.openingNbv'), cell: (row) => row.openingNetBookValue },
                  { id: 'dep', header: t('accounting.depreciation.periodAmount'), cell: (row) => row.depreciationAmount },
                  { id: 'accum', header: t('accounting.depreciation.accumulated'), cell: (row) => row.accumulatedDepreciation },
                  { id: 'close', header: t('accounting.depreciation.closingNbv'), cell: (row) => row.closingNetBookValue },
                  {
                    id: 'posted',
                    header: t('common.status'),
                    cell: (row) => (row.posted ? t('accounting.depreciation.posted') : t('accounting.depreciation.planned')),
                  },
                ]}
                rows={schedule}
                rowKey={(row) => row.periodKey}
              />
            </div>
          ) : null}

          {history.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium">{t('accounting.depreciation.history')}</p>
              <ul className="text-muted grid gap-1 text-sm">
                {history.map((row) => (
                  <li key={`${row.at}-${row.action}`}>
                    {row.at.slice(0, 10)} · {row.action}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
