import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import { DownloadIcon, EyeIcon, PlusIcon } from '@/components/ui/icons'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { PERMISSIONS, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useCreateInvoiceMutation, useGetInvoiceStatsQuery, useGetInvoicesQuery } from '@/features/finance/api/financeApi'
import { InvoiceCreateDialog } from '@/features/finance/components/InvoiceCreateDialog'
import { InvoiceStatCards } from '@/features/finance/components/InvoiceStatCards'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import type { Invoice } from '@/features/finance/schemas/finance.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'
import { todayDateInput } from '@/utils/dates'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { formatOperationalCalendarDate, operationalTimeZone } from '@/features/bookings/utils/operationalTime'

const PAGE_SIZE = 20

function exportCsv(
  rows: readonly Invoice[],
  filename: string,
  zoneFor: (row: Invoice) => string,
) {
  const header = [
    'Invoice Date',
    'Invoice #',
    'Contract #',
    'Vehicle',
    'Plate',
    'Start',
    'Customer',
    'Days',
    'Total',
    'Fines',
    'Outstanding',
    'Status',
  ]
  const lines = rows.map((row) =>
    [
      formatOperationalCalendarDate(row.documentDate, zoneFor(row)),
      row.documentNumber ?? '',
      row.contractNumber ?? '',
      row.vehicleName ?? '',
      row.vehiclePlate ?? '',
      row.rentalStartsAt ? formatOperationalCalendarDate(row.rentalStartsAt, zoneFor(row)) : '',
      row.customerName ?? '',
      row.rentalDays != null ? String(row.rentalDays) : '',
      row.totalAmount,
      row.finesTotal ?? '0.00',
      row.outstandingAmount,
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

function formatDate(value: string | undefined, timeZone: string) {
  return formatOperationalCalendarDate(value, timeZone)
}

export function InvoicesPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useDocumentTitle(t('finance.invoices.title'))
  const options = useFinanceOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const canCreate = can(PERMISSIONS.invoiceCreate) || hasAnyRole(roles, financeDirectoryRoles)
  const [creating, setCreating] = useState(false)
  const [createInvoice] = useCreateInvoiceMutation()
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({ organizationId: organizationScope.organizationId })
  const zoneFor = (row: Invoice) => operationalTimeZone(undefined, branches.timezoneById.get(row.branchId))
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const hasFilters = Boolean(search || status)

  const listFilters = {
    search: search || undefined,
    status: status || undefined,
    organizationId: organizationScope.organizationId,
    sort: 'createdAt' as const,
    order: 'desc' as const,
  }

  const query = useGetInvoicesQuery(
    { ...listFilters, page, pageSize: PAGE_SIZE },
    { skip: organizationScope.needsOrganization },
  )
  const statsQuery = useGetInvoiceStatsQuery(
    {
      search: search || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }

  const detailPath = (id: string) => `${appConfig.routes.invoices}/${encodeURIComponent(id)}`
  const cellLink =
    'text-brand hover:text-brand-strong inline-block max-w-[10rem] truncate text-[11px] font-medium sm:max-w-[14rem] sm:text-xs md:text-sm'
  const cellText = 'text-ink inline-block max-w-[10rem] truncate text-[11px] sm:max-w-[14rem] sm:text-xs md:text-sm'

  const columns: DataTableColumn<Invoice>[] = [
    {
      id: 'documentDate',
      header: t('finance.columns.invoiceDate'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className={cellText}>
          {formatDate(row.documentDate, zoneFor(row))}
        </span>
      ),
    },
    {
      id: 'number',
      header: t('finance.columns.number'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <Link to={detailPath(row.id)} className={cellLink} dir="ltr" title={row.documentNumber ?? undefined}>
          {row.documentNumber ?? t('finance.draftLabel')}
        </Link>
      ),
    },
    {
      id: 'contract',
      header: t('finance.columns.contractId'),
      className: 'whitespace-nowrap',
      cell: (row) =>
        row.contractId ? (
          <Link
            to={`${appConfig.routes.contracts}/${row.contractId}`}
            className={cellLink}
            dir="ltr"
            title={row.contractNumber}
          >
            {row.contractNumber ?? row.contractId.slice(-8)}
          </Link>
        ) : (
          <span className={cellText}>—</span>
        ),
    },
    {
      id: 'vehicle',
      header: t('finance.columns.makeModelYear'),
      className: 'min-w-40',
      cell: (row) => {
        const name = row.vehicleName ?? t('common.notSetDash')
        return (
          <span className={cellText} title={name}>
            {name}
          </span>
        )
      },
    },
    {
      id: 'plate',
      header: t('finance.columns.plateNo'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className="text-ink font-medium" dir="ltr">
          {row.vehiclePlate ?? '—'}
        </span>
      ),
    },
    {
      id: 'start',
      header: t('finance.columns.startDate'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className={cellText}>
          {formatDate(row.rentalStartsAt, zoneFor(row))}
        </span>
      ),
    },
    {
      id: 'customer',
      header: t('finance.columns.customer'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const name = row.customerName ?? t('common.notSet')
        return (
          <span className={cellText} title={name}>
            {name}
          </span>
        )
      },
    },
    {
      id: 'days',
      header: t('finance.columns.days'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className={cellText}>
          {row.rentalDays != null ? row.rentalDays : '—'}
        </span>
      ),
    },
    {
      id: 'total',
      header: t('finance.columns.totalFees'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="text-ink text-[11px] font-medium sm:text-xs md:text-sm">
          {row.currency} {row.totalAmount}
        </span>
      ),
    },
    {
      id: 'fines',
      header: t('finance.columns.fines'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className={cellText}>
          {row.finesTotal ?? '0.00'}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <StatusBadge value={row.collectionStatus ?? row.status} options={options.collectionStatusOptions} />
      ),
    },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'w-16 text-end whitespace-nowrap',
      sortable: false,
      cell: (row) => (
        <Link
          to={detailPath(row.id)}
          className="text-muted hover:bg-control hover:text-brand inline-flex size-8 items-center justify-center rounded-lg"
          aria-label={t('contracts.actions.view')}
          title={t('contracts.actions.view')}
        >
          <EyeIcon className="size-4" />
        </Link>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('finance.invoices.title')}
        description={t('finance.invoices.autoFromContract')}
      />

      <QueryState
        data={statsQuery.data}
        isLoading={statsQuery.isLoading}
        isFetching={statsQuery.isFetching && !statsQuery.isLoading}
        error={statsQuery.error}
        onRetry={statsQuery.refetch}
        isEmpty={() => false}
        emptyTitle=""
      >
        {(stats) => <InvoiceStatCards stats={stats} />}
      </QueryState>

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('finance.search.invoices')}
              placeholder={t('finance.search.invoices')}
              showLabel={false}
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                exportCsv(query.data?.items ?? [], `invoices-${todayDateInput()}.csv`, zoneFor)
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('contracts.actions.export')}
            </Button>
            {canCreate ? (
              <Button type="button" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" />
                {t('finance.invoices.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[{ value: '', label: t('common.all') }, ...options.docStatusOptions]}
          />
        </div>
      </div>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('finance.invoices.empty')}
        emptyDescription={
          hasFilters ? t('contracts.emptyFiltered') : t('finance.invoices.emptyFromContracts')
        }
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className={cn('border-line bg-surface shadow-card min-w-0 overflow-x-auto rounded-2xl border')}>
              <DataTable variant="fleet" columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>
      {creating ? (
        <InvoiceCreateDialog
          open={creating}
          onClose={() => setCreating(false)}
          onSubmit={async (body) => {
            const created = await createInvoice(body).unwrap()
            navigate(`${appConfig.routes.invoices}/${created.id}`)
          }}
        />
      ) : null}
    </>
  )
}
