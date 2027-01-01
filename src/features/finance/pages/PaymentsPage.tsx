import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { PERMISSIONS, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { LoadingState } from '@/components/feedback/LoadingState'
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
import { useCreatePaymentMutation, useGetPaymentsQuery } from '@/features/finance/api/financeApi'
import { PaymentFormDialog } from '@/features/finance/components/PaymentFormDialog'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import type { Payment } from '@/features/finance/schemas/finance.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

const PAGE_SIZE = 20

function exportCsv(rows: readonly Payment[], filename: string) {
  const header = ['Number', 'Customer', 'Amount', 'Method', 'Status', 'Currency']
  const lines = rows.map((row) =>
    [
      row.paymentNumber ?? '',
      row.customerName ?? '',
      row.amount,
      row.method,
      row.status,
      row.currency,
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

export function PaymentsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('finance.payments.title'))
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useFinanceOptions()
  const organizationScope = useOrganizationScope()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const [method, setMethod] = useState('')
  const [creating, setCreating] = useState(false)
  const [createPayment] = useCreatePaymentMutation()
  const canCreate = can(PERMISSIONS.paymentCreate) || hasAnyRole(roles, financeDirectoryRoles)
  const payCustomerId = searchParams.get('customerId') ?? ''
  const payInvoiceId = searchParams.get('invoiceId') ?? ''
  const payFromInvoice = Boolean(canCreate && payCustomerId && payInvoiceId)

  useEffect(() => {
    if (payFromInvoice) setCreating(true)
  }, [payFromInvoice])

  const closePaymentForm = () => {
    setCreating(false)
    if (!payCustomerId && !payInvoiceId) return
    const next = new URLSearchParams(searchParams)
    next.delete('customerId')
    next.delete('invoiceId')
    setSearchParams(next, { replace: true })
  }
  const hasFilters = Boolean(search || status || method)
  const waitingForOrganization = organizationScope.isLoading || organizationScope.needsOrganization

  const query = useGetPaymentsQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      status: status || undefined,
      method: method || undefined,
      organizationId: organizationScope.organizationId,
      sort: 'createdAt',
      order: 'desc',
    },
    { skip: waitingForOrganization },
  )

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }

  const detailPath = (id: string) => `${appConfig.routes.payments}/${encodeURIComponent(id)}`
  const cellLink =
    'text-brand hover:text-brand-strong inline-block max-w-[10rem] truncate text-[11px] font-medium sm:max-w-[14rem] sm:text-xs md:text-sm'
  const cellText = 'inline-block max-w-[10rem] truncate text-[11px] sm:max-w-[14rem] sm:text-xs md:text-sm'

  const columns: DataTableColumn<Payment>[] = [
    {
      id: 'number',
      header: t('finance.columns.number'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <Link to={detailPath(row.id)} className={cellLink} dir="ltr" title={row.paymentNumber ?? undefined}>
          {row.paymentNumber ?? t('finance.draftLabel')}
        </Link>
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
      id: 'amount',
      header: t('finance.columns.amount'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr" className="text-[11px] sm:text-xs md:text-sm">
          {row.currency} {row.amount}
        </span>
      ),
    },
    {
      id: 'method',
      header: t('finance.fields.method'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span className={cellText}>{options.labelOf(options.methodOptions, row.method)}</span>
      ),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) => <StatusBadge value={row.status} options={options.paymentStatusOptions} />,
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
      <PageHeader title={t('finance.payments.title')} description={t('finance.payments.description')} />

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('finance.search.payments')}
              placeholder={t('finance.search.payments')}
              showLabel={false}
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                exportCsv(query.data?.items ?? [], `payments-${todayDateInput()}.csv`)
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('contracts.actions.export')}
            </Button>
            {canCreate ? (
              <Button type="button" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" />
                {t('finance.payments.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[{ value: '', label: t('common.all') }, ...options.paymentStatusOptions]}
          />
          <FilterDropdown
            aria-label={t('finance.fields.method')}
            value={method}
            onChange={onFilter(setMethod)}
            options={[{ value: '', label: t('common.all') }, ...options.methodOptions]}
          />
        </div>
      </div>

      {organizationScope.needsOrganization ? (
        <p className="text-muted text-sm">{t('organizations.workingScope.required')}</p>
      ) : waitingForOrganization ? (
        <LoadingState />
      ) : (
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
          emptyTitle={t('finance.payments.empty')}
          emptyDescription={hasFilters ? t('finance.payments.emptyFiltered') : undefined}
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
      )}

      {creating ? (
        <PaymentFormDialog
          open={creating}
          customerId={payFromInvoice ? payCustomerId : undefined}
          invoiceId={payFromInvoice ? payInvoiceId : undefined}
          onClose={closePaymentForm}
          onSubmit={async (body) => {
            const created = await createPayment(body).unwrap()
            navigate(`${appConfig.routes.payments}/${created.id}`)
          }}
        />
      ) : null}
    </>
  )
}
