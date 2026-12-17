import { useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { SearchField } from '@/components/common/SearchField'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { PERMISSIONS } from '@/app/router/access'
import { appConfig } from '@/config/app.config'
import { useGetAddonsQuery, useUpdateAddonMutation } from '@/features/addons/api/addonsApi'
import { AddonFormDialog } from '@/features/addons/components/AddonFormDialog'
import type { Addon } from '@/features/addons/schemas/addon.schema'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useStatusOptions } from '@/hooks/useStatusOptions'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const PAGE_SIZE = 20

export function AddonsPage() {
  const { t, locale, tm } = useTranslation()
  useDocumentTitle(t('addons.title'))
  const { can } = usePermissions()
  const statusOptions = useStatusOptions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Addon | undefined>()
  const [editOpen, setEditOpen] = useState(false)
  const [error, setError] = useState<string>()
  const [updateAddon, updateState] = useUpdateAddonMutation()

  const canManage = can(PERMISSIONS.addonsManage)
  const organizationScope = useOrganizationScope()
  const query = useGetAddonsQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )

  async function toggleShowOnContract(row: Addon) {
    setError(undefined)
    try {
      await updateAddon({
        id: row.id,
        body: { showOnContract: !row.showOnContract },
      }).unwrap()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  const columns: DataTableColumn<Addon>[] = [
    {
      id: 'name',
      header: t('addons.columns.name'),
      cell: (row) => (
        <>
          <p className="text-ink font-medium">{locale.startsWith('ar') && row.nameAr ? row.nameAr : row.name}</p>
          <p className="text-muted text-xs" dir="ltr">
            {row.code}
          </p>
        </>
      ),
    },
    {
      id: 'category',
      header: t('addons.columns.category'),
      cell: (row) => t(`addons.category.${row.category}` as MessageKey),
    },
    {
      id: 'chargeType',
      header: t('addons.columns.chargeType'),
      cell: (row) =>
        row.category === 'protection'
          ? '—'
          : t(
              `addons.chargeType.${
                row.chargeType === 'per_unit'
                  ? 'perUnit'
                  : row.chargeType === 'address_fee'
                    ? 'addressFee'
                    : row.chargeType
              }` as MessageKey,
            ),
    },
    {
      id: 'charges',
      header: t('addons.columns.charges'),
      cell: (row) => {
        const daily = row.dailyFee ?? row.defaultFee
        const weekly = row.weeklyFee
        const monthly = row.monthlyFee
        if (daily == null && weekly == null && monthly == null) return '—'
        return (
          <span className="text-xs leading-5" dir="ltr">
            {daily != null ? `D ${daily.toFixed(2)}` : 'D —'}
            {' · '}
            {weekly != null ? `W ${weekly.toFixed(2)}` : 'W —'}
            {' · '}
            {monthly != null ? `M ${monthly.toFixed(2)}` : 'M —'}
          </span>
        )
      },
    },
    {
      id: 'vehicleTypes',
      header: t('addons.columns.vehicleTypes'),
      cell: (row) =>
        row.vehicleTypes?.length
          ? row.vehicleTypes.join(', ')
          : t('addons.noVehicleTypes'),
    },
    {
      id: 'showOnContract',
      header: t('addons.columns.showOnContract'),
      cell: (row) =>
        canManage ? (
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="border-line text-brand size-4 rounded"
              checked={row.showOnContract}
              disabled={updateState.isLoading}
              onChange={() => void toggleShowOnContract(row)}
            />
            <span className="text-muted">
              {row.showOnContract ? t('addons.visible') : t('addons.hidden')}
            </span>
          </label>
        ) : row.showOnContract ? (
          t('addons.visible')
        ) : (
          t('addons.hidden')
        ),
    },
    {
      id: 'status',
      header: t('addons.columns.status'),
      cell: (row) => <StatusBadge value={row.status} options={statusOptions} />,
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: t('common.actions'),
            className: 'text-end',
            cell: (row: Addon) => (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditing(row)
                  setEditOpen(true)
                }}
              >
                {t('common.edit')}
              </Button>
            ),
          },
        ]
      : []),
  ]

  return (
    <>
      <PageHeader
        title={t('addons.title')}
        description={t('addons.description')}
        action={
          canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              {t('addons.add')}
            </Button>
          ) : undefined
        }
      />

      <Alert tone="info">
        <span>
          {t('addons.contractsLinkHint')}{' '}
          <Link className="text-brand font-medium hover:underline" to={appConfig.routes.contracts}>
            {t('navigation.contracts')}
          </Link>
        </span>
      </Alert>

      {error ? <Alert tone="danger">{tm(error)}</Alert> : null}

      <SearchField
        value={searchInput}
        onChange={setSearchInput}
        label={t('addons.searchLabel')}
        placeholder={t('addons.searchPlaceholder')}
      />

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('addons.emptyTitle')}
        emptyDescription={t('addons.emptyDescription')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface shadow-card min-w-0 overflow-x-auto rounded-2xl border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      <AddonFormDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <AddonFormDialog
        open={editOpen}
        addon={editing}
        onClose={() => {
          setEditOpen(false)
          setEditing(undefined)
        }}
      />
    </>
  )
}
