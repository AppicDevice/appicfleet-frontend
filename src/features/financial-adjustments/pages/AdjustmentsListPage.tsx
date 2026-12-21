import { useState } from 'react'
import { Link } from 'react-router'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import { EyeIcon } from '@/components/ui/icons'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { PERMISSIONS } from '@/app/router/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetAdjustmentsQuery } from '@/features/financial-adjustments/api/adjustmentsApi'
import { useAdjustmentLabels } from '@/features/financial-adjustments/hooks/useAdjustmentLabels'
import { useAdjustmentStatusOptions } from '@/features/financial-adjustments/hooks/useAdjustmentStatusOptions'
import type { Adjustment } from '@/features/financial-adjustments/schemas/adjustment.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

const PAGE_SIZE = 20

type ListTitleKey =
  | 'financialAdjustments.listTitle'
  | 'financialAdjustments.creditNotes'
  | 'financialAdjustments.debitNotes'
  | 'financialAdjustments.supplierCredits'
  | 'financialAdjustments.supplierDebits'

export function AdjustmentsListPage({
  titleKey,
  adjustmentType,
  createTo,
  createLabelKey = 'financialAdjustments.create',
}: {
  titleKey: ListTitleKey
  adjustmentType?: string
  createTo?: string
  createLabelKey?:
    | 'financialAdjustments.create'
    | 'financialAdjustments.createDebit'
    | 'financialAdjustments.createSupplier'
}) {
  const { t } = useTranslation()
  useDocumentTitle(t(titleKey))
  const { can } = usePermissions()
  const statusOptions = useAdjustmentStatusOptions()
  const { typeLabel, approvalLabel, postingLabel } = useAdjustmentLabels()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const query = useGetAdjustmentsQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status: status || undefined,
    adjustmentType,
  })
  const hasFilters = Boolean(search || status)

  const columns: DataTableColumn<Adjustment>[] = [
    {
      id: 'number',
      header: t('financialAdjustments.columns.number'),
      cell: (row) => (
        <Link className="text-brand font-medium" to={`${appConfig.routes.financialAdjustments}/${row.id}`} dir="ltr">
          {row.adjustmentNumber ?? t('finance.draftLabel')}
        </Link>
      ),
    },
    {
      id: 'type',
      header: t('financialAdjustments.columns.type'),
      cell: (row) => typeLabel(row.adjustmentType),
    },
    { id: 'party', header: t('financialAdjustments.columns.party'), cell: (row) => row.customerName ?? row.supplierName ?? '—' },
    { id: 'invoice', header: t('financialAdjustments.columns.original'), cell: (row) => row.originalDocumentNumber ?? '—' },
    {
      id: 'total',
      header: t('financialAdjustments.columns.total'),
      cell: (row) => (
        <span dir="ltr">
          {row.currency} {row.totalAmount}
        </span>
      ),
    },
    { id: 'status', header: t('common.status'), cell: (row) => <StatusBadge value={row.status} options={statusOptions} /> },
    { id: 'approval', header: t('financialAdjustments.columns.approval'), cell: (row) => approvalLabel(row.approvalStatus) },
    { id: 'posting', header: t('financialAdjustments.columns.posting'), cell: (row) => postingLabel(row.postingStatus) },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'w-16 text-end whitespace-nowrap',
      sortable: false,
      cell: (row) => (
        <Link
          to={`${appConfig.routes.financialAdjustments}/${row.id}`}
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
        title={t(titleKey)}
        description={t('financialAdjustments.listDescription')}
        action={
          can(PERMISSIONS.financialAdjustmentCreate) && createTo ? (
            <Link to={createTo}>
              <Button>{t(createLabelKey)}</Button>
            </Link>
          ) : null
        }
      />
      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="min-w-0 w-full sm:max-w-sm">
          <SearchField
            value={searchInput}
            onChange={setSearchInput}
            label={t('common.search')}
            placeholder={t('common.search')}
            showLabel={false}
          />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={[{ value: '', label: t('common.all') }, ...statusOptions]}
          />
        </div>
      </div>
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('financialAdjustments.empty')}
        emptyDescription={hasFilters ? t('contracts.emptyFiltered') : undefined}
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
    </>
  )
}

export function CreditAdjustmentsPage() {
  return (
    <AdjustmentsListPage
      titleKey="financialAdjustments.creditNotes"
      adjustmentType="customer_credit_note"
      createTo={appConfig.routes.financialAdjustmentCreate}
    />
  )
}
export function DebitAdjustmentsPage() {
  return (
    <AdjustmentsListPage
      titleKey="financialAdjustments.debitNotes"
      adjustmentType="customer_debit_note,additional_tax_invoice"
      createTo={`${appConfig.routes.financialAdjustmentCreate}?type=customer_debit_note`}
      createLabelKey="financialAdjustments.createDebit"
    />
  )
}
export function SupplierCreditAdjustmentsPage() {
  return (
    <AdjustmentsListPage
      titleKey="financialAdjustments.supplierCredits"
      adjustmentType="supplier_credit_note"
      createTo={appConfig.routes.financialAdjustmentSupplierCreate}
      createLabelKey="financialAdjustments.createSupplier"
    />
  )
}
export function SupplierDebitAdjustmentsPage() {
  return (
    <AdjustmentsListPage
      titleKey="financialAdjustments.supplierDebits"
      adjustmentType="supplier_debit_note"
      createTo={appConfig.routes.financialAdjustmentSupplierCreate}
      createLabelKey="financialAdjustments.createSupplier"
    />
  )
}
export function AdjustmentRequestsPage() {
  return (
    <AdjustmentsListPage
      titleKey="financialAdjustments.listTitle"
      createTo={appConfig.routes.financialAdjustmentCreate}
    />
  )
}
