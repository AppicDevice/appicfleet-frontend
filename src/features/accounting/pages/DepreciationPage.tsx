import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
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

  async function createSample() {
    if (!legalEntityId || !branchId) {
      setError(t('accounting.depreciation.entityBranchRequired'))
      return
    }
    setError(undefined)
    try {
      const created = await createAsset({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        branchId,
        assetNumber: `FA-${Date.now().toString().slice(-6)}`,
        name: 'Demo vehicle asset',
        cost: '60000.00',
        residualValue: '6000.00',
        usefulLifeMonths: 60,
        method: 'STRAIGHT_LINE',
        availableForUseDate: new Date().toISOString(),
        activate: true,
      }).unwrap()
      setSelectedId(String(created.id))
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
              <Button type="button" disabled={createState.isLoading} onClick={() => void createSample()}>
                {t('accounting.depreciation.createSample')}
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
