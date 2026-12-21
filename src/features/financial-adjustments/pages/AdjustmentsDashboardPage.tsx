import { Link } from 'react-router'
import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { CheckCircleIcon, EyeIcon, InvoiceIcon, PencilIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { PERMISSIONS } from '@/app/router/access'
import { appConfig } from '@/config/app.config'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetAdjustmentDashboardQuery } from '@/features/financial-adjustments/api/adjustmentsApi'
import { useAdjustmentLabels } from '@/features/financial-adjustments/hooks/useAdjustmentLabels'
import { useAdjustmentStatusOptions } from '@/features/financial-adjustments/hooks/useAdjustmentStatusOptions'
import type { Adjustment, AdjustmentDashboard } from '@/features/financial-adjustments/schemas/adjustment.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

function AmountStatCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="border-line bg-surface shadow-card rounded-2xl border p-4 dark:border-white/8">
      <p className="text-muted text-sm">{label}</p>
      <p className="text-ink mt-1 text-2xl font-semibold tracking-tight tabular-nums" dir="ltr">
        {value}
      </p>
    </article>
  )
}

export function AdjustmentsDashboardPage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const statusOptions = useAdjustmentStatusOptions()
  const { typeLabel } = useAdjustmentLabels()
  useDocumentTitle(t('financialAdjustments.dashboardTitle'))
  const query = useGetAdjustmentDashboardQuery()
  const canCreate = can(PERMISSIONS.financialAdjustmentCreate)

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
      id: 'total',
      header: t('financialAdjustments.columns.total'),
      cell: (row) => (
        <span dir="ltr">
          {row.currency} {row.totalAmount}
        </span>
      ),
    },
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
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={() => false}
      emptyTitle={t('financialAdjustments.empty')}
    >
      {(data: AdjustmentDashboard) => {
        const totalDocs = data.stats.totalCreditNotes + data.stats.totalDebitNotes
        return (
          <section className="grid gap-6">
            <PageHeader
              title={t('financialAdjustments.dashboardTitle')}
              description={t('financialAdjustments.dashboardDescription')}
              action={
                <div className="flex flex-wrap gap-2">
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentRequests}>
                    {t('financialAdjustments.listTitle')}
                  </Link>
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentCreditNotes}>
                    {t('financialAdjustments.creditNotes')}
                  </Link>
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentDebitNotes}>
                    {t('financialAdjustments.debitNotes')}
                  </Link>
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentSupplierCredits}>
                    {t('financialAdjustments.supplierCredits')}
                  </Link>
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentSupplierDebits}>
                    {t('financialAdjustments.supplierDebits')}
                  </Link>
                  <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentApprovals}>
                    {t('financialAdjustments.approvalQueue')}
                  </Link>
                  {canCreate ? (
                    <>
                      <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.financialAdjustmentSupplierCreate}>
                        {t('financialAdjustments.createSupplier')}
                      </Link>
                      <Link
                        className={buttonClassName({ variant: 'secondary' })}
                        to={`${appConfig.routes.financialAdjustmentCreate}?type=customer_debit_note`}
                      >
                        {t('financialAdjustments.createDebit')}
                      </Link>
                      <Link className={buttonClassName()} to={appConfig.routes.financialAdjustmentCreate}>
                        {t('financialAdjustments.create')}
                      </Link>
                    </>
                  ) : null}
                </div>
              }
            />

            <InteractiveStatCards
              items={[
                {
                  label: t('financialAdjustments.stats.creditNotes'),
                  value: data.stats.totalCreditNotes,
                  icon: <InvoiceIcon className="size-5" />,
                  tone: 'up',
                  share: shareOf(data.stats.totalCreditNotes, totalDocs),
                },
                {
                  label: t('financialAdjustments.stats.debitNotes'),
                  value: data.stats.totalDebitNotes,
                  icon: <InvoiceIcon className="size-5" />,
                  tone: 'up',
                  share: shareOf(data.stats.totalDebitNotes, totalDocs),
                },
                {
                  label: t('financialAdjustments.stats.pending'),
                  value: data.stats.pending,
                  icon: <PencilIcon className="size-5" />,
                  tone: 'down',
                },
                {
                  label: t('financialAdjustments.stats.approved'),
                  value: data.stats.approved,
                  icon: <CheckCircleIcon className="size-5" />,
                  tone: 'up',
                },
              ]}
            />

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <AmountStatCard label={t('financialAdjustments.stats.issued')} value={String(data.stats.issued)} />
              <AmountStatCard label={t('financialAdjustments.stats.rejected')} value={String(data.stats.rejected)} />
              <AmountStatCard label={t('financialAdjustments.stats.creditAmount')} value={data.stats.totalCreditAmount} />
              <AmountStatCard label={t('financialAdjustments.stats.debitAmount')} value={data.stats.totalDebitAmount} />
            </div>

            <div className="grid gap-3">
              <h2 className="text-ink text-base font-semibold">{t('financialAdjustments.recent')}</h2>
              <div className={cn('border-line bg-surface shadow-card min-w-0 overflow-x-auto rounded-2xl border')}>
                <DataTable
                  variant="fleet"
                  columns={columns}
                  rows={data.recent}
                  rowKey={(row) => row.id}
                  emptyTitle={t('financialAdjustments.empty')}
                />
              </div>
            </div>
          </section>
        )
      }}
    </QueryState>
  )
}
