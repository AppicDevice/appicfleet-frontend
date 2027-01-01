import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { appConfig } from '@/config/app.config'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetReportsOverviewQuery } from '@/features/reports/api/reportsApi'
import { KpiCard } from '@/features/reports/components/KpiCard'
import { ReportFiltersBar } from '@/features/reports/components/ReportFiltersBar'
import { useReportFilters } from '@/features/reports/hooks/useReportFilters'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

type ReportLink = {
  id: string
  to: string
  labelKey: string
  financial?: boolean
}

const LINKS: ReportLink[] = [
  { id: 'bookings', to: appConfig.routes.reportsBookings, labelKey: 'reports.nav.bookings' },
  { id: 'vehicles', to: appConfig.routes.reportsVehicles, labelKey: 'reports.nav.vehicles' },
  {
    id: 'utilization',
    to: appConfig.routes.reportsFleetUtilization,
    labelKey: 'reports.nav.fleetUtilization',
  },
  { id: 'customers', to: appConfig.routes.reportsCustomers, labelKey: 'reports.nav.customers' },
  { id: 'contracts', to: appConfig.routes.reportsContracts, labelKey: 'reports.nav.contracts' },
  {
    id: 'sales',
    to: appConfig.routes.reportsSales,
    labelKey: 'reports.nav.sales',
    financial: true,
  },
  {
    id: 'payments',
    to: appConfig.routes.reportsPayments,
    labelKey: 'reports.nav.payments',
    financial: true,
  },
  {
    id: 'receivables',
    to: appConfig.routes.reportsReceivables,
    labelKey: 'reports.nav.receivables',
    financial: true,
  },
  {
    id: 'expenses',
    to: appConfig.routes.reportsExpenses,
    labelKey: 'reports.nav.expenses',
    financial: true,
  },
  {
    id: 'maintenance',
    to: appConfig.routes.reportsMaintenance,
    labelKey: 'reports.nav.maintenance',
  },
  { id: 'fines', to: appConfig.routes.reportsFines, labelKey: 'reports.nav.fines' },
  {
    id: 'refunds',
    to: appConfig.routes.reportsRefunds,
    labelKey: 'reports.nav.refunds',
    financial: true,
  },
  {
    id: 'accounting',
    to: appConfig.routes.reportsAccounting,
    labelKey: 'reports.nav.accounting',
    financial: true,
  },
  { id: 'vat', to: appConfig.routes.reportsVat, labelKey: 'reports.nav.vat', financial: true },
  {
    id: 'einvoices',
    to: appConfig.routes.reportsEInvoices,
    labelKey: 'reports.nav.eInvoices',
    financial: true,
  },
  { id: 'pnl', to: appConfig.routes.reportsProfitAndLoss, labelKey: 'reports.nav.profitAndLoss', financial: true },
  { id: 'bs', to: appConfig.routes.reportsBalanceSheet, labelKey: 'reports.nav.balanceSheet', financial: true },
  { id: 'cf', to: appConfig.routes.reportsCashFlow, labelKey: 'reports.nav.cashFlow', financial: true },
  { id: 'jr', to: appConfig.routes.reportsJournalRegister, labelKey: 'reports.nav.journalRegister', financial: true },
  { id: 'ap', to: appConfig.routes.reportsPayables, labelKey: 'reports.nav.payables', financial: true },
  { id: 'bank', to: appConfig.routes.reportsBankReconciliation, labelKey: 'reports.nav.bankReconciliation', financial: true },
  { id: 'suppliers', to: appConfig.routes.reportsSuppliers, labelKey: 'reports.nav.suppliers', financial: true },
  { id: 'payroll', to: appConfig.routes.reportsPayroll, labelKey: 'reports.nav.payroll', financial: true },
  { id: 'assets', to: appConfig.routes.reportsAssets, labelKey: 'reports.nav.assets', financial: true },
  {
    id: 'dep',
    to: appConfig.routes.reportsDepreciationSchedule,
    labelKey: 'reports.nav.depreciationSchedule',
    financial: true,
  },
  {
    id: 'vp',
    to: appConfig.routes.reportsVehicleProfitability,
    labelKey: 'reports.nav.vehicleProfitability',
    financial: true,
  },
  {
    id: 'vrc',
    to: appConfig.routes.reportsVehicleRunningCost,
    labelKey: 'reports.nav.vehicleRunningCost',
    financial: true,
  },
  {
    id: 'vmc',
    to: appConfig.routes.reportsVehicleMaintenanceCost,
    labelKey: 'reports.nav.vehicleMaintenanceCost',
    financial: true,
  },
  {
    id: 'vd',
    to: appConfig.routes.reportsVehicleDepreciation,
    labelKey: 'reports.nav.vehicleDepreciation',
    financial: true,
  },
  { id: 'vf', to: appConfig.routes.reportsVehicleFinancing, labelKey: 'reports.nav.vehicleFinancing', financial: true },
  { id: 'ri', to: appConfig.routes.reportsRentalIncome, labelKey: 'reports.nav.rentalIncome', financial: true },
  {
    id: 'ip',
    to: appConfig.routes.reportsInvestorProfitability,
    labelKey: 'reports.nav.investorProfitability',
    financial: true,
  },
  { id: 'cpk', to: appConfig.routes.reportsCostPerKm, labelKey: 'reports.nav.costPerKm', financial: true },
]

export function ReportsOverviewPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.title'))
  const { can } = usePermissions()
  const filters = useReportFilters()
  const query = useGetReportsOverviewQuery(filters.filters, { skip: !can(PERMISSIONS.reportsView) })
  const canFinancial = can(PERMISSIONS.reportsFinancial)

  return (
    <>
      <PageHeader title={t('reports.title')} description={t('reports.description')} />
      <div className="grid gap-4">
        <ReportFiltersBar
          preset={filters.preset}
          onPresetChange={filters.setPreset}
          presets={filters.presets}
          from={filters.from}
          to={filters.to}
          onFromChange={filters.setFrom}
          onToChange={filters.setTo}
          branchId={filters.branchId}
          onBranchChange={filters.setBranchId}
          legalEntityId={filters.legalEntityId}
          onLegalEntityChange={filters.setLegalEntityId}
        />

        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={() => false}
          emptyTitle={t('reports.empty')}
        >
          {(data) => {
            const booking = data.bookingPerformance as {
              total?: number
              cancellationRate?: number | null
            }
            const utilization = data.utilization as {
              utilizationPercent?: number | null
              rented?: number
              eligible?: number
            }
            const revenue = data.revenue as {
              amount?: string
              currency?: string | null
              count?: number
              creditNotes?: string
              netInvoicedSales?: string
              salesInvoiced?: string
              revenueRecognized?: string
              cashCollected?: string
              accountsReceivable?: string
              expensesIncurred?: string
              expensesPaid?: string
            }
            return (
              <div className="grid gap-4">
                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    label={t('reports.summary.bookings')}
                    value={String(booking?.total ?? 0)}
                    empty={(booking?.total ?? 0) === 0}
                    emptyLabel={t('reports.empty')}
                  />
                  <KpiCard
                    label={t('reports.summary.cancellationRate')}
                    value={booking?.cancellationRate == null ? '—' : `${booking.cancellationRate}%`}
                  />
                  <KpiCard
                    label={t('reports.summary.utilization')}
                    value={
                      utilization?.utilizationPercent == null
                        ? '—'
                        : `${utilization.utilizationPercent}%`
                    }
                    hint={`${utilization?.rented ?? 0} / ${utilization?.eligible ?? 0}`}
                  />
                  <KpiCard
                    label={t('reports.summary.salesInvoiced')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.salesInvoiced ?? revenue.amount ?? '0.00'}`
                        : String(revenue?.salesInvoiced ?? revenue?.amount ?? '0.00')
                    }
                    empty={!canFinancial || (revenue?.count ?? 0) === 0}
                    emptyLabel={t('reports.empty')}
                  />
                  <KpiCard
                    label={t('reports.summary.revenueRecognized')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.revenueRecognized ?? '0.00'}`
                        : String(revenue.revenueRecognized ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.cashCollected')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.cashCollected ?? '0.00'}`
                        : String(revenue.cashCollected ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.accountsReceivable')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.accountsReceivable ?? '0.00'}`
                        : String(revenue.accountsReceivable ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.expensesIncurred')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.expensesIncurred ?? '0.00'}`
                        : String(revenue.expensesIncurred ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.expensesPaid')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.expensesPaid ?? '0.00'}`
                        : String(revenue.expensesPaid ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.creditNotes')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.creditNotes ?? '0.00'}`
                        : String(revenue.creditNotes ?? '0.00')
                    }
                  />
                  <KpiCard
                    label={t('reports.summary.netSales')}
                    value={
                      revenue?.currency
                        ? `${revenue.currency} ${revenue.netInvoicedSales ?? revenue.amount ?? '0.00'}`
                        : String(revenue.netInvoicedSales ?? revenue.amount ?? '0.00')
                    }
                  />
                </section>

                <section className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {LINKS.filter((link) => !link.financial || canFinancial).map((link) => (
                    <Link
                      key={link.id}
                      to={link.to}
                      className="border-line bg-surface hover:border-brand rounded-lg border p-4 transition-colors"
                    >
                      <span className="text-ink text-sm font-medium">{t(link.labelKey as never)}</span>
                    </Link>
                  ))}
                </section>
              </div>
            )
          }}
        </QueryState>
      </div>
    </>
  )
}
