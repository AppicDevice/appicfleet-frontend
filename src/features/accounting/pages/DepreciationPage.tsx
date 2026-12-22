import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useCreateFixedAssetMutation,
  useGetFixedAssetsQuery,
  useLazyPreviewDepreciationQuery,
  useRunDepreciationMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type AssetRow = {
  id: string
  assetNumber: string
  name: string
  cost: string
  residualValue: string
  bookValue?: string
  usefulLifeMonths: number
  status: string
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
  const [preview, setPreview] = useState<Record<string, unknown>>()
  const [error, setError] = useState<string>()
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [assetForm, setAssetForm] = useState({
    assetNumber: '',
    name: '',
    cost: '',
    residualValue: '0.00',
    usefulLifeMonths: '60',
    method: 'STRAIGHT_LINE',
    availableForUseDate: todayDateInput(),
  })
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
  const [createAsset, createState] = useCreateFixedAssetMutation()
  const [runDepreciation, runState] = useRunDepreciationMutation()
  const [loadPreview] = useLazyPreviewDepreciationQuery()

  const selected = useMemo(
    () => (query.data?.items as AssetRow[] | undefined)?.find((row) => row.id === selectedId),
    [query.data, selectedId],
  )

  const columns: DataTableColumn<AssetRow>[] = [
    { id: 'number', header: t('accounting.depreciation.assetNumber'), cell: (row) => <span dir="ltr">{row.assetNumber}</span> },
    { id: 'name', header: t('accounting.fields.name'), cell: (row) => row.name },
    { id: 'cost', header: t('accounting.depreciation.cost'), cell: (row) => <span dir="ltr">{row.cost}</span> },
    { id: 'residual', header: t('accounting.depreciation.residual'), cell: (row) => <span dir="ltr">{row.residualValue}</span> },
    { id: 'book', header: t('accounting.depreciation.bookValue'), cell: (row) => <span dir="ltr">{row.bookValue ?? '—'}</span> },
    { id: 'life', header: t('accounting.depreciation.usefulLife'), cell: (row) => String(row.usefulLifeMonths) },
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
      !assetForm.cost ||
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
        cost: assetForm.cost,
        residualValue: assetForm.residualValue,
        usefulLifeMonths: Number(assetForm.usefulLifeMonths),
        method: assetForm.method,
        availableForUseDate: new Date(`${assetForm.availableForUseDate}T00:00:00.000Z`).toISOString(),
        activate: true,
      }).unwrap()
      setSelectedId(String(created.id))
      setAssetForm({
        assetNumber: '',
        name: '',
        cost: '',
        residualValue: '0.00',
        usefulLifeMonths: '60',
        method: 'STRAIGHT_LINE',
        availableForUseDate: todayDateInput(),
      })
      setShowCreateForm(false)
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPreview() {
    if (!selected) return
    setError(undefined)
    try {
      setPreview(await loadPreview({ id: selected.id }).unwrap())
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPost() {
    if (!selected) return
    setError(undefined)
    try {
      await runDepreciation({ id: selected.id, body: { post: true } }).unwrap()
      setPreview(undefined)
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
          <Input
            label={t('accounting.depreciation.cost')}
            value={assetForm.cost}
            onChange={(event) => setAssetForm((current) => ({ ...current, cost: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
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
            label={t('accounting.depreciation.availableForUseDate')}
            type="date"
            value={assetForm.availableForUseDate}
            onChange={(event) => setAssetForm((current) => ({ ...current, availableForUseDate: event.target.value }))}
            required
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
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-3">
          <p className="text-muted md:col-span-3 text-sm">
            {t('accounting.depreciation.selected')}: {selected.assetNumber} · {selected.name}
          </p>
          <Button type="button" variant="secondary" onClick={() => void runPreview()}>
            {t('accounting.depreciation.preview')}
          </Button>
          <Button type="button" disabled={runState.isLoading} onClick={() => void runPost()}>
            {t('accounting.depreciation.run')}
          </Button>
          {preview ? (
            <Alert tone="info" title={t('accounting.depreciation.previewResult')}>
              <span dir="ltr">
                {String(preview.amount)} (floor residual {String(preview.residualFloor)}) → book{' '}
                {String(preview.bookValueAfter)}
              </span>
            </Alert>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
