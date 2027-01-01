import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PERMISSIONS, accountingDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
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
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetJournalsQuery } from '@/features/accounting/api/accountingApi'
import type { Journal } from '@/features/accounting/schemas/accounting.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

const PAGE_SIZE = 20

const statusOptions = [
  { value: 'draft', labelKey: 'accounting.journalStatus.draft' as const },
  { value: 'pending_approval', labelKey: 'accounting.journalStatus.pending_approval' as const },
  { value: 'posted', labelKey: 'accounting.journalStatus.posted' as const },
  { value: 'reversed', labelKey: 'accounting.journalStatus.reversed' as const },
  { value: 'cancelled', labelKey: 'accounting.journalStatus.cancelled' as const },
]

function exportCsv(rows: readonly Journal[], filename: string) {
  const header = ['Number', 'Date', 'Type', 'Description', 'Debit', 'Credit', 'Status']
  const lines = rows.map((row) =>
    [
      row.journalNumber ?? '',
      row.accountingDate,
      row.journalType,
      row.description,
      row.totalDebit,
      row.totalCredit,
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

export function JournalsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.journals.title'))
  const navigate = useNavigate()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const canCreate = can(PERMISSIONS.accountingCreate) || hasAnyRole(roles, accountingDirectoryRoles)
  const hasFilters = Boolean(search || status)

  const query = useGetJournalsQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status: status || undefined,
    sort: 'createdAt',
    order: 'desc',
  })

  const badgeOptions = statusOptions.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }))

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }

  const detailPath = (id: string) => `${appConfig.routes.accountingJournals}/${encodeURIComponent(id)}`
  const cellLink =
    'text-brand hover:text-brand-strong inline-block max-w-[10rem] truncate text-[11px] font-medium sm:max-w-[14rem] sm:text-xs md:text-sm'
  const cellText = 'inline-block max-w-[10rem] truncate text-[11px] sm:max-w-[14rem] sm:text-xs md:text-sm'

  const columns: DataTableColumn<Journal>[] = [
    {
      id: 'number',
      header: t('accounting.fields.journalNumber'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <Link to={detailPath(row.id)} className={cellLink} dir="ltr" title={row.journalNumber ?? undefined}>
          {row.journalNumber ?? t('accounting.draftLabel')}
        </Link>
      ),
    },
    {
      id: 'date',
      header: t('accounting.fields.accountingDate'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className="text-[11px] whitespace-nowrap sm:text-xs md:text-sm" dir="ltr">
          {row.accountingDate}
        </span>
      ),
    },
    {
      id: 'type',
      header: t('accounting.fields.journalType'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className={cellText} title={row.sourceType ?? row.journalType}>
          {row.sourceType ?? row.journalType}
        </span>
      ),
    },
    {
      id: 'reference',
      header: t('accounting.fields.reference'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className={cellText} dir="ltr" title={row.reference}>
          {row.reference ?? '—'}
        </span>
      ),
    },
    {
      id: 'customer',
      header: t('accounting.fields.customer'),
      cell: (row) => (
        <span className={cellText} title={row.customerName ?? row.customerId}>
          {row.customerName ?? row.customerId ?? '—'}
        </span>
      ),
    },
    {
      id: 'description',
      header: t('accounting.fields.description'),
      cell: (row) => (
        <span className={cellText} title={row.description}>
          {row.description}
        </span>
      ),
    },
    {
      id: 'debit',
      header: t('accounting.fields.debit'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="text-[11px] sm:text-xs md:text-sm">
          {row.totalDebit}
        </span>
      ),
    },
    {
      id: 'credit',
      header: t('accounting.fields.credit'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="text-[11px] sm:text-xs md:text-sm">
          {row.totalCredit}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) => <StatusBadge value={row.status} options={badgeOptions} />,
    },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'w-16 text-end whitespace-nowrap',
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
      <PageHeader title={t('accounting.journals.title')} description={t('accounting.journals.description')} />

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('accounting.search.journals')}
              placeholder={t('accounting.search.journals')}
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
                  `journals-${todayDateInput()}.csv`,
                )
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('contracts.actions.export')}
            </Button>
            {canCreate ? (
              <Button type="button" onClick={() => navigate(`${appConfig.routes.accountingJournals}/new`)}>
                <PlusIcon className="size-4" />
                {t('accounting.journals.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[{ value: '', label: t('common.all') }, ...badgeOptions]}
          />
        </div>
      </div>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(d) => !Array.isArray(d.items) || d.items.length === 0}
        emptyTitle={t('accounting.journals.empty')}
        emptyDescription={hasFilters ? t('contracts.emptyFiltered') : undefined}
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
    </>
  )
}
