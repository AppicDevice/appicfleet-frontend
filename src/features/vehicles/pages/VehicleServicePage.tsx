import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PERMISSIONS, vehicleDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useCreateWorkOrderMutation, useGetWorkOrdersQuery } from '@/features/procurement/api/procurementApi'
import { WorkOrderFormDialog } from '@/features/procurement/components/WorkOrderFormDialog'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { WorkOrder } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 20

const WORKSHOP_STATUSES = new Set(['in_progress', 'waiting_for_parts'])
const SCHEDULED_STATUSES = new Set(['scheduled'])
const OPEN_STATUSES = new Set([
  'draft',
  'requested',
  'approved',
  'scheduled',
  'in_progress',
  'waiting_for_parts',
])

function formatDowntime(row: WorkOrder, empty: string): string {
  if (!row.downtimeStartsAt && !row.downtimeEndsAt) return empty
  const start = row.downtimeStartsAt ? row.downtimeStartsAt.slice(0, 16).replace('T', ' ') : '—'
  const end = row.downtimeEndsAt ? row.downtimeEndsAt.slice(0, 16).replace('T', ' ') : '—'
  return `${start} → ${end}`
}

function availabilityKey(status: string) {
  if (WORKSHOP_STATUSES.has(status)) return 'vehicles.service.availability.offline' as const
  if (SCHEDULED_STATUSES.has(status)) return 'vehicles.service.availability.planned' as const
  if (OPEN_STATUSES.has(status)) return 'vehicles.service.availability.open' as const
  return 'vehicles.service.availability.clear' as const
}

export function VehicleServicePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('vehicles.service.title'))
  const navigate = useNavigate()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useProcurementOptions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const [createWorkOrder] = useCreateWorkOrderMutation()
  const canCreate = can(PERMISSIONS.serviceCreate) || hasAnyRole(roles, vehicleDirectoryRoles)

  const query = useGetWorkOrdersQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status: status || undefined,
    sort: 'createdAt',
    order: 'desc',
  })

  const summaryQuery = useGetWorkOrdersQuery({
    page: 1,
    pageSize: PAGE_SIZE,
    sort: 'createdAt',
    order: 'desc',
  })

  const summary = useMemo(() => {
    const items = summaryQuery.data?.items ?? []
    return {
      workshop: items.filter((row) => WORKSHOP_STATUSES.has(row.status)).length,
      scheduled: items.filter((row) => SCHEDULED_STATUSES.has(row.status)).length,
      open: items.filter((row) => OPEN_STATUSES.has(row.status)).length,
    }
  }, [summaryQuery.data?.items])

  const columns: DataTableColumn<WorkOrder>[] = [
    {
      id: 'job',
      header: t('vehicles.service.columns.job'),
      cell: (row) => (
        <Link
          to={`${appConfig.routes.vehicleService}/${row.id}`}
          className="text-brand font-medium"
          dir="ltr"
        >
          {row.documentNumber ?? t('procurement.draftLabel')}
        </Link>
      ),
    },
    {
      id: 'vehicle',
      header: t('vehicles.service.columns.vehicle'),
      cell: (row) => (
        <Link to={`${appConfig.routes.vehicles}/${row.vehicleId}`} className="font-medium" dir="ltr">
          {row.vehiclePlate}
        </Link>
      ),
    },
    {
      id: 'type',
      header: t('vehicles.service.columns.type'),
      cell: (row) => <StatusBadge value={row.serviceType} options={options.serviceTypeOptions} />,
    },
    {
      id: 'downtime',
      header: t('vehicles.service.columns.downtime'),
      cell: (row) => (
        <span className="text-sm" dir="ltr">
          {formatDowntime(row, t('common.notSetDash'))}
        </span>
      ),
    },
    {
      id: 'priority',
      header: t('vehicles.service.columns.priority'),
      cell: (row) => <StatusBadge value={row.priority} options={options.priorityOptions} />,
    },
    {
      id: 'status',
      header: t('vehicles.service.columns.status'),
      cell: (row) => <StatusBadge value={row.status} options={options.workOrderStatusOptions} />,
    },
    {
      id: 'availability',
      header: t('vehicles.service.columns.availability'),
      cell: (row) => <span className="text-sm">{t(availabilityKey(row.status))}</span>,
    },
  ]

  return (
    <>
      <PageHeader
        title={t('vehicles.service.title')}
        action={
          canCreate ? (
            <Button onClick={() => setCreating(true)}>{t('vehicles.service.create')}</Button>
          ) : undefined
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {(
          [
            ['workshop', summary.workshop],
            ['scheduled', summary.scheduled],
            ['open', summary.open],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="border-line bg-surface rounded-lg border px-4 py-3">
            <p className="text-muted text-sm">{t(`vehicles.service.summary.${key}`)}</p>
            <p className="text-2xl font-semibold tabular-nums" dir="ltr">
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          label={t('vehicles.service.search')}
          placeholder={t('vehicles.service.search')}
        />
        <Select
          label={t('common.status')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
          options={[{ value: '', label: t('common.all') }, ...options.workOrderStatusOptions]}
        />
      </div>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('vehicles.service.empty')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      <WorkOrderFormDialog
        open={creating}
        title={t('vehicles.service.create')}
        onClose={() => setCreating(false)}
        onSubmit={async (body) => {
          const created = await createWorkOrder(body).unwrap()
          navigate(`${appConfig.routes.vehicleService}/${created.id}`)
        }}
      />
    </>
  )
}
