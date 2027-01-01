import { useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import { QueryState } from '@/components/feedback/QueryState'
import { SearchField } from '@/components/common/SearchField'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import {
  CheckCircleIcon,
  DownloadIcon,
  DriverIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
} from '@/components/ui/icons'
import { appConfig } from '@/config/app.config'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import {
  useGetEmployeeQuery,
  useGetEmployeeStatsQuery,
  useGetEmployeesQuery,
} from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { CreateEmployeeDialog } from '@/features/hr/components/CreateEmployeeDialog'
import { DeleteEmployeeDialog } from '@/features/hr/components/DeleteEmployeeDialog'
import { employmentStatusOptions } from '@/features/hr/statusOptions'
import type { Employee } from '@/features/hr/schemas/hr.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

const PAGE_SIZE = 20

function exportCsv(rows: readonly Employee[], filename: string) {
  const header = ['Employee number', 'Name', 'Category', 'Email', 'Phone', 'Job title', 'Status']
  const lines = rows.map((row) =>
    [
      row.employeeNumber,
      [row.firstName, row.middleName, row.lastName].filter(Boolean).join(' '),
      row.employeeCategory,
      row.workEmail ?? '',
      row.personalPhone && row.personalPhone !== '[REDACTED]' ? row.personalPhone : '',
      row.jobTitle ?? '',
      row.status,
    ]
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(','),
  )
  const blob = new Blob([`\uFEFF${[header.join(','), ...lines].join('\n')}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function EmployeesPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('hr.employees.title'))
  const { can } = usePermissions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [employeeCategory, setEmployeeCategory] = useState('')
  const [status, setStatus] = useState('')
  const [branchId, setBranchId] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)

  const query = useGetEmployeesQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      employeeCategory: employeeCategory || undefined,
      status: status || undefined,
      branchId: branchId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const statsQuery = useGetEmployeeStatsQuery(
    {
      search: search || undefined,
      branchId: branchId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const editQuery = useGetEmployeeQuery(editId ?? '', {
    skip: !editId,
    refetchOnMountOrArgChange: true,
  })

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }
  const hasFilters = Boolean(search || employeeCategory || status || branchId)
  const canUpdate = can(PERMISSIONS.hrEmployeeUpdate)
  const canDelete = can(PERMISSIONS.hrEmployeeDelete)
  const canDeactivateUsers = can(PERMISSIONS.usersDeactivate)
  const canCreate = can(PERMISSIONS.hrEmployeeCreate) && can(PERMISSIONS.usersCreate)
  const categoryLabels: Record<string, string> = {
    driver: t('hr.employees.categories.driver'),
    staff: t('hr.employees.categories.staff'),
    admin: t('hr.employees.categories.admin'),
  }
  const statusLabels: Record<string, string> = {
    probation: t('hr.employees.statuses.probation'),
    confirmed: t('hr.employees.statuses.confirmed'),
    active: t('hr.employees.statuses.active'),
    on_leave: t('hr.employees.statuses.on_leave'),
    suspended: t('hr.employees.statuses.suspended'),
    terminated: t('hr.employees.statuses.terminated'),
    resigned: t('hr.employees.statuses.resigned'),
    retired: t('hr.employees.statuses.retired'),
  }
  const localizedStatusOptions = employmentStatusOptions.map((option) => ({
    ...option,
    label: statusLabels[option.value] ?? option.label,
  }))
  const detailPath = (id: string) =>
    `${appConfig.routes.hrEmployees}/${encodeURIComponent(id)}`

  const columns: DataTableColumn<Employee>[] = [
    {
      id: 'employee',
      header: t('hr.employees.columns.number'),
      className: 'min-w-40 whitespace-nowrap',
      cell: (row) => (
        <>
          <Link to={detailPath(row.id)} className="text-brand hover:text-brand-strong font-medium">
            {row.employeeNumber}
          </Link>
          <p className="text-muted mt-1 text-xs whitespace-nowrap">
            {branches.nameById.get(row.branchId) ?? t('common.notSet')}
          </p>
        </>
      ),
    },
    {
      id: 'name',
      header: t('common.name'),
      className: 'min-w-48',
      cell: (row) => (
        <span className="font-medium">
          {[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}
        </span>
      ),
    },
    {
      id: 'category',
      header: t('hr.fields.employeeCategory'),
      className: 'min-w-28 whitespace-nowrap',
      cell: (row) => categoryLabels[row.employeeCategory] ?? row.employeeCategory,
    },
    {
      id: 'contact',
      header: t('hr.employees.columns.contact'),
      className: 'min-w-52',
      cell: (row) => (
        <div className="grid gap-1">
          <span className="truncate" dir="ltr">{row.workEmail ?? t('common.notSet')}</span>
          <span className="text-muted text-xs" dir="ltr">
            {row.personalPhone && row.personalPhone !== '[REDACTED]'
              ? row.personalPhone
              : t('common.notSet')}
          </span>
        </div>
      ),
    },
    {
      id: 'title',
      header: t('hr.employees.columns.title'),
      className: 'min-w-36',
      cell: (row) => row.jobTitle ?? t('common.notSet'),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'min-w-28 whitespace-nowrap',
      cell: (row) => <StatusBadge value={row.status} options={localizedStatusOptions} />,
    },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'min-w-28 text-end',
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          {canUpdate ? (
            <button
              type="button"
              className="text-muted hover:bg-control hover:text-ink inline-flex size-8 cursor-pointer items-center justify-center rounded-lg"
              aria-label={t('common.edit')}
              title={t('common.edit')}
              onClick={() => setEditId(row.id)}
            >
              <PencilIcon className="size-4" />
            </button>
          ) : null}
          {canDelete && (!row.userId || canDeactivateUsers) ? (
            <button
              type="button"
              className="text-muted hover:bg-danger-soft hover:text-danger inline-flex size-8 cursor-pointer items-center justify-center rounded-lg"
              aria-label={t('common.delete')}
              title={t('common.delete')}
              onClick={() =>
                setDeleteTarget({
                  id: row.id,
                  name: [row.firstName, row.middleName, row.lastName].filter(Boolean).join(' '),
                })
              }
            >
              <TrashIcon className="size-4" />
            </button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader title={t('hr.employees.title')} description={t('hr.employees.description')} />

      <QueryState
        data={statsQuery.data}
        isLoading={statsQuery.isLoading}
        isFetching={statsQuery.isFetching && !statsQuery.isLoading}
        error={statsQuery.error}
        onRetry={statsQuery.refetch}
        isEmpty={() => false}
        emptyTitle=""
      >
        {(stats) => (
          <InteractiveStatCards
            columns={4}
            items={[
              {
                label: t('hr.employees.stats.total'),
                value: stats.total,
                icon: <UsersIcon className="size-5" />,
                tone: 'up',
              },
              {
                label: t('hr.employees.stats.active'),
                value: stats.active,
                icon: <CheckCircleIcon className="size-5" />,
                tone: 'up',
                share: shareOf(stats.active, stats.total),
              },
              {
                label: t('hr.employees.stats.drivers'),
                value: stats.drivers,
                icon: <DriverIcon className="size-5" />,
                tone: 'up',
                share: shareOf(stats.drivers, stats.total),
              },
              {
                label: t('hr.employees.stats.staff'),
                value: stats.staff,
                icon: <UsersIcon className="size-5" />,
                tone: 'up',
                share: shareOf(stats.staff, stats.total),
              },
            ]}
          />
        )}
      </QueryState>

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={(value) => {
                setSearchInput(value)
                setPage(1)
              }}
              label={t('hr.employees.searchLabel')}
              placeholder={t('hr.employees.searchPlaceholder')}
              showLabel={false}
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                exportCsv(
                  query.data?.items ?? [],
                  `employees-${todayDateInput()}.csv`,
                )
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('hr.employees.actions.export')}
            </Button>
            {canCreate ? (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <PlusIcon className="size-4" />
                {t('hr.employees.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('hr.employees.filters.category')}
            value={employeeCategory}
            onChange={onFilter(setEmployeeCategory)}
            options={[
              { value: '', label: t('hr.employees.filters.allCategories') },
              { value: 'driver', label: t('hr.employees.categories.driver') },
              { value: 'staff', label: t('hr.employees.categories.staff') },
              { value: 'admin', label: t('hr.employees.categories.admin') },
            ]}
          />
          <FilterDropdown
            aria-label={t('hr.employees.filters.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[
              { value: '', label: t('hr.employees.filters.allStatuses') },
              ...employmentStatusOptions.map((option) => ({
                value: option.value,
                label: statusLabels[option.value] ?? option.label,
              })),
            ]}
          />
          {branches.allowed ? (
            <FilterDropdown
              aria-label={t('hr.employees.filters.branch')}
              value={branchId}
              onChange={onFilter(setBranchId)}
              options={[
                { value: '', label: t('hr.employees.filters.allBranches') },
                ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          ) : null}
        </div>
      </div>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('hr.employees.emptyTitle')}
        emptyDescription={hasFilters ? t('hr.employees.emptyFiltered') : t('hr.employees.emptyDescription')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <div className="min-w-[900px]">
                <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
              </div>
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      <CreateEmployeeDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        canEditSensitive={can(PERMISSIONS.hrEmployeeSensitiveUpdate)}
        canViewSensitive={can(PERMISSIONS.hrEmployeeSensitiveView)}
        canViewDocuments={can(PERMISSIONS.hrEmployeeDocumentView)}
        canManageDocuments={can(PERMISSIONS.hrEmployeeDocumentManage)}
        canUpdateLogin={can(PERMISSIONS.usersUpdate)}
        canCreateLogin={can(PERMISSIONS.usersCreate)}
        canLinkLogin={can(PERMISSIONS.usersView) && can(PERMISSIONS.usersUpdate)}
        onSaved={() => {
          void query.refetch()
          void statsQuery.refetch()
        }}
      />
      {editId ? (
        <QueryState
          data={editQuery.data}
          isLoading={editQuery.isLoading}
          isFetching={editQuery.isFetching && !editQuery.isLoading}
          error={editQuery.error}
          onRetry={editQuery.refetch}
          isEmpty={() => false}
          emptyTitle=""
        >
          {(employee) => (
            <CreateEmployeeDialog
              key={employee.id}
              open
              employee={employee}
              onClose={() => setEditId(null)}
              canEditSensitive={can(PERMISSIONS.hrEmployeeSensitiveUpdate)}
              canViewSensitive={can(PERMISSIONS.hrEmployeeSensitiveView)}
              canViewDocuments={can(PERMISSIONS.hrEmployeeDocumentView)}
              canManageDocuments={can(PERMISSIONS.hrEmployeeDocumentManage)}
              canUpdateLogin={can(PERMISSIONS.usersUpdate)}
              canCreateLogin={can(PERMISSIONS.usersCreate)}
              canLinkLogin={can(PERMISSIONS.usersView) && can(PERMISSIONS.usersUpdate)}
              onSaved={() => {
                void query.refetch()
                void statsQuery.refetch()
              }}
            />
          )}
        </QueryState>
      ) : null}
      {deleteTarget ? (
        <DeleteEmployeeDialog
          open
          employeeId={deleteTarget.id}
          employeeName={deleteTarget.name}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  )
}
