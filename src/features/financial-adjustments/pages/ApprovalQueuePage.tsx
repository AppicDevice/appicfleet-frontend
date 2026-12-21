import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { EyeIcon } from '@/components/ui/icons'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { useGetApprovalQueueQuery } from '@/features/financial-adjustments/api/adjustmentsApi'
import { useAdjustmentLabels } from '@/features/financial-adjustments/hooks/useAdjustmentLabels'
import { useAdjustmentStatusOptions } from '@/features/financial-adjustments/hooks/useAdjustmentStatusOptions'
import type { Adjustment } from '@/features/financial-adjustments/schemas/adjustment.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

export function ApprovalQueuePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('financialAdjustments.approvalQueue'))
  const { page, setPage } = useSearchPagination()
  const statusOptions = useAdjustmentStatusOptions()
  const { typeLabel } = useAdjustmentLabels()
  const query = useGetApprovalQueueQuery({ page, pageSize: 20 })
  const columns: DataTableColumn<Adjustment>[] = [
    {
      id: 'number',
      header: t('financialAdjustments.columns.number'),
      cell: (row) => (
        <Link className="text-brand font-medium" to={`${appConfig.routes.financialAdjustments}/${row.id}`}>
          {row.adjustmentNumber ?? t('finance.draftLabel')}
        </Link>
      ),
    },
    { id: 'type', header: t('financialAdjustments.columns.type'), cell: (row) => typeLabel(row.adjustmentType) },
    { id: 'party', header: t('financialAdjustments.columns.party'), cell: (row) => row.customerName ?? row.supplierName ?? '—' },
    {
      id: 'amount',
      header: t('financialAdjustments.columns.total'),
      cell: (row) => (
        <span dir="ltr">
          {row.currency} {row.totalAmount}
        </span>
      ),
    },
    { id: 'reason', header: t('financialAdjustments.columns.reason'), cell: (row) => row.description },
    { id: 'status', header: t('common.status'), cell: (row) => <StatusBadge value={row.status} options={statusOptions} /> },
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
        title={t('financialAdjustments.approvalQueue')}
        description={t('financialAdjustments.approvalDescription')}
        back={{
          to: appConfig.routes.financialAdjustments,
          label: t('common.backTo', { name: t('navigation.financialAdjustments') }),
        }}
      />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('financialAdjustments.emptyQueue')}
      >
        {(data) => (
          <div className="grid gap-3">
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
