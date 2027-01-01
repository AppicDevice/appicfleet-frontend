import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { appConfig } from '@/config/app.config'
import {
  useGetAssetRegisterReportQuery,
  useGetBalanceSheetReportQuery,
  useGetBankReconciliationReportQuery,
  useGetCashFlowReportQuery,
  useGetCostPerKmReportQuery,
  useGetDepreciationScheduleReportQuery,
  useGetInvestorVehicleProfitabilityReportQuery,
  useGetJournalRegisterReportQuery,
  useGetPayablesReportQuery,
  useGetPayrollReportQuery,
  useGetProfitAndLossReportQuery,
  useGetRentalIncomeReportQuery,
  useGetReportFiscalPeriodsQuery,
  useGetSupplierReportQuery,
  useGetVehicleDepreciationReportQuery,
  useGetVehicleFinancingReportQuery,
  useGetVehicleMaintenanceCostReportQuery,
  useGetVehicleProfitabilityReportQuery,
  useGetVehicleRunningCostReportQuery,
} from '@/features/reports/api/reportsApi'
import { KpiCard } from '@/features/reports/components/KpiCard'
import { ReportFiltersBar } from '@/features/reports/components/ReportFiltersBar'
import { useReportFilters } from '@/features/reports/hooks/useReportFilters'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import type { Paginated } from '@/types/pagination'

function cell(value: unknown) {
  return value == null || value === '' ? '—' : String(value)
}

function asPage(data: Record<string, unknown> | undefined): Paginated<Record<string, unknown>> | null {
  if (!data || !Array.isArray(data.items)) return null
  return {
    items: data.items as Array<Record<string, unknown>>,
    page: Number(data.page ?? 1),
    pageSize: Number(data.pageSize ?? 20),
    total: Number(data.total ?? 0),
  }
}

function SourceLink({ to, label }: { to: string; label: unknown }) {
  if (!label) return <span>—</span>
  return (
    <Link className="text-brand text-sm font-medium" to={to} dir="ltr">
      {cell(label)}
    </Link>
  )
}

function ledgerHref(accountId: unknown, from?: unknown, to?: unknown) {
  const params = new URLSearchParams({ accountId: String(accountId ?? '') })
  if (typeof from === 'string' && from) params.set('from', from.slice(0, 10))
  if (typeof to === 'string' && to) params.set('to', to.slice(0, 10))
  return `${appConfig.routes.accountingLedger}?${params.toString()}`
}

function StatementPeriodBar({
  fiscalPeriodId,
  onChange,
  legalEntityId,
}: {
  fiscalPeriodId: string
  onChange: (value: string) => void
  legalEntityId?: string
}) {
  const { t } = useTranslation()
  const periods = useGetReportFiscalPeriodsQuery(legalEntityId ? { legalEntityId } : undefined)
  return (
    <Select
      label={t('reports.statements.fiscalPeriod')}
      value={fiscalPeriodId}
      onChange={(e) => onChange(e.target.value)}
      options={[
        { value: '', label: t('common.none') },
        ...(periods.data ?? []).map((row) => ({ value: String(row.id), label: String(row.name) })),
      ]}
    />
  )
}

function AccountRows({
  rows,
  from,
  to,
}: {
  rows: Array<Record<string, unknown>>
  from?: unknown
  to?: unknown
}) {
  const { t } = useTranslation()
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    {
      id: 'account',
      header: t('reports.columns.account'),
      cell: (row) => (
        <SourceLink
          to={ledgerHref(row.accountId, from, to)}
          label={`${cell(row.accountCode)} ${cell(row.accountName)}`}
        />
      ),
    },
    { id: 'amount', header: t('reports.columns.amount'), cell: (row) => <span dir="ltr">{cell(row.amount)}</span> },
  ]
  return (
    <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
      <DataTable columns={columns} rows={rows} rowKey={(row) => String(row.accountId)} />
    </div>
  )
}

export function ProfitAndLossPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.statements.profitAndLoss'))
  const filters = useReportFilters()
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const query = useGetProfitAndLossReportQuery(
    { ...filters.filters, fiscalPeriodId },
    { skip: !fiscalPeriodId },
  )
  return (
    <>
      <PageHeader title={t('reports.statements.profitAndLoss')} description={t('reports.statements.profitAndLossHint')} />
      <div className="grid gap-4">
        <StatementPeriodBar
          fiscalPeriodId={fiscalPeriodId}
          onChange={setFiscalPeriodId}
          legalEntityId={filters.legalEntityId || undefined}
        />
        {fiscalPeriodId ? (
          <QueryState
            data={query.data}
            isLoading={query.isLoading}
            error={query.error}
            onRetry={query.refetch}
            isEmpty={() => false}
            emptyTitle={t('reports.empty')}
          >
            {(data) => (
              <div className="grid gap-4">
                <section className="grid gap-3 sm:grid-cols-3">
                  <KpiCard label={t('reports.summary.revenueRecognized')} value={cell(data.totalRevenue)} />
                  <KpiCard label={t('reports.summary.expensesIncurred')} value={cell(data.totalExpense)} />
                  <KpiCard label={t('reports.statements.netProfit')} value={cell(data.netProfit)} />
                </section>
                <h2 className="text-ink text-sm font-semibold">{t('reports.statements.revenue')}</h2>
                <AccountRows
                  rows={Array.isArray(data.revenue) ? (data.revenue as Array<Record<string, unknown>>) : []}
                  from={data.from}
                  to={data.to}
                />
                <h2 className="text-ink text-sm font-semibold">{t('reports.statements.expenses')}</h2>
                <AccountRows
                  rows={Array.isArray(data.expenses) ? (data.expenses as Array<Record<string, unknown>>) : []}
                  from={data.from}
                  to={data.to}
                />
              </div>
            )}
          </QueryState>
        ) : null}
      </div>
    </>
  )
}

export function BalanceSheetPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.statements.balanceSheet'))
  const filters = useReportFilters()
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const query = useGetBalanceSheetReportQuery({ ...filters.filters, fiscalPeriodId }, { skip: !fiscalPeriodId })
  return (
    <>
      <PageHeader title={t('reports.statements.balanceSheet')} description={t('reports.statements.balanceSheetHint')} />
      <div className="grid gap-4">
        <StatementPeriodBar
          fiscalPeriodId={fiscalPeriodId}
          onChange={setFiscalPeriodId}
          legalEntityId={filters.legalEntityId || undefined}
        />
        {fiscalPeriodId ? (
          <QueryState
            data={query.data}
            isLoading={query.isLoading}
            error={query.error}
            onRetry={query.refetch}
            isEmpty={() => false}
            emptyTitle={t('reports.empty')}
          >
            {(data) => (
              <div className="grid gap-4">
                <section className="grid gap-3 sm:grid-cols-3">
                  <KpiCard label={t('reports.statements.assets')} value={cell(data.totalAssets)} />
                  <KpiCard label={t('reports.statements.liabilities')} value={cell(data.totalLiabilities)} />
                  <KpiCard
                    label={t('reports.statements.balanced')}
                    value={data.balanced ? t('reports.statements.yes') : t('reports.statements.no')}
                  />
                </section>
                <AccountRows
                  rows={Array.isArray(data.assets) ? (data.assets as Array<Record<string, unknown>>) : []}
                  to={data.asOf}
                />
                <AccountRows
                  rows={Array.isArray(data.liabilities) ? (data.liabilities as Array<Record<string, unknown>>) : []}
                  to={data.asOf}
                />
                <AccountRows
                  rows={Array.isArray(data.equity) ? (data.equity as Array<Record<string, unknown>>) : []}
                  to={data.asOf}
                />
                <p dir="ltr">
                  {t('reports.statements.currentEarnings')}: {cell(data.currentEarnings)}
                </p>
              </div>
            )}
          </QueryState>
        ) : null}
      </div>
    </>
  )
}

export function CashFlowPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.statements.cashFlow'))
  const filters = useReportFilters()
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const [method, setMethod] = useState('indirect')
  const query = useGetCashFlowReportQuery(
    { ...filters.filters, fiscalPeriodId, method },
    { skip: !fiscalPeriodId },
  )
  const items = Array.isArray(query.data?.items) ? (query.data?.items as Array<Record<string, unknown>>) : []
  return (
    <>
      <PageHeader title={t('reports.statements.cashFlow')} description={t('reports.statements.cashFlowHint')} />
      <div className="grid gap-4">
        <StatementPeriodBar
          fiscalPeriodId={fiscalPeriodId}
          onChange={setFiscalPeriodId}
          legalEntityId={filters.legalEntityId || undefined}
        />
        <Select
          label={t('reports.statements.method')}
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          options={[
            { value: 'indirect', label: t('reports.statements.indirect') },
            { value: 'direct', label: t('reports.statements.direct') },
          ]}
        />
        {fiscalPeriodId ? (
          <QueryState
            data={query.data}
            isLoading={query.isLoading}
            error={query.error}
            onRetry={query.refetch}
            isEmpty={() => false}
            emptyTitle={t('reports.empty')}
          >
            {(data) => {
              const sections = (data.sections ?? {}) as Record<string, unknown>
              return (
                <div className="grid gap-4">
                  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <KpiCard label={t('reports.statements.openingCash')} value={cell(data.openingCash)} />
                    <KpiCard label={t('reports.statements.closingCash')} value={cell(data.closingCash)} />
                    <KpiCard label={t('reports.statements.netChange')} value={cell(data.netChange)} />
                    <KpiCard
                      label={t('reports.statements.reconciled')}
                      value={data.reconciled ? t('reports.statements.yes') : t('reports.statements.no')}
                    />
                  </section>
                  <p className="text-sm" dir="ltr">
                    {Object.entries(sections)
                      .map(([key, value]) => `${key}: ${cell(value)}`)
                      .join(' · ')}
                  </p>
                  <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                    <DataTable
                      columns={[
                        {
                          id: 'journal',
                          header: t('reports.columns.journal'),
                          cell: (row) =>
                            row.journalId ? (
                              <SourceLink
                                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                                label={row.journalNumber ?? row.journalId}
                              />
                            ) : (
                              '—'
                            ),
                        },
                        { id: 'section', header: t('reports.columns.section'), cell: (row) => cell(row.section) },
                        { id: 'movement', header: t('reports.columns.amount'), cell: (row) => cell(row.movement) },
                      ]}
                      rows={items}
                      rowKey={(row) => String(row.id)}
                    />
                  </div>
                </div>
              )
            }}
          </QueryState>
        ) : null}
      </div>
    </>
  )
}

function PagedReport({
  titleKey,
  descriptionKey,
  emptyKey,
  useQuery,
  columns,
}: {
  titleKey: string
  descriptionKey: string
  emptyKey: string
  useQuery: (filters: ReturnType<typeof useReportFilters>['filters']) => {
    data?: Record<string, unknown>
    isLoading: boolean
    isFetching: boolean
    error: unknown
    refetch: () => void
  }
  columns: (t: (key: never) => string) => DataTableColumn<Record<string, unknown>>[]
}) {
  const { t } = useTranslation()
  useDocumentTitle(t(titleKey as never))
  const filterState = useReportFilters()
  const query = useQuery(filterState.filters)
  const page = asPage(query.data)
  return (
    <>
      <PageHeader title={t(titleKey as never)} description={t(descriptionKey as never)} />
      <div className="grid gap-4">
        <ReportFiltersBar
          preset={filterState.preset}
          onPresetChange={filterState.setPreset}
          presets={filterState.presets}
          from={filterState.from}
          to={filterState.to}
          onFromChange={filterState.setFrom}
          onToChange={filterState.setTo}
          branchId={filterState.branchId}
          onBranchChange={filterState.setBranchId}
          legalEntityId={filterState.legalEntityId}
          onLegalEntityChange={filterState.setLegalEntityId}
        />
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(row) => !Array.isArray(row.items) || row.items.length === 0}
          emptyTitle={t(emptyKey as never)}
        >
          {() => (
            <div className="grid gap-3">
              <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                <DataTable columns={columns(t as never)} rows={page?.items ?? []} rowKey={(row) => String(row.id)} />
              </div>
              {page ? (
                <Pagination data={page} page={filterState.page} onPageChange={filterState.setPage} disabled={query.isFetching} />
              ) : null}
            </div>
          )}
        </QueryState>
      </div>
    </>
  )
}

export function JournalRegisterPage() {
  return (
    <PagedReport
      titleKey="reports.journalRegister.title"
      descriptionKey="reports.journalRegister.description"
      emptyKey="reports.journalRegister.empty"
      useQuery={(filters) => useGetJournalRegisterReportQuery(filters)}
      columns={(t) => [
        {
          id: 'number',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.accountingJournals}/${String(row.id)}`} label={row.journalNumber ?? row.id} />
          ),
        },
        { id: 'date', header: t('reports.columns.date' as never), cell: (row) => cell(row.accountingDate) },
        { id: 'source', header: t('reports.columns.source' as never), cell: (row) => cell(row.sourceModule) },
        { id: 'debit', header: t('reports.columns.amount' as never), cell: (row) => cell(row.totalDebit) },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
      ]}
    />
  )
}

export function PayablesReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.payables.title'))
  const filterState = useReportFilters()
  const query = useGetPayablesReportQuery(filterState.filters)
  const page = asPage(query.data)
  const expenses = Array.isArray(query.data?.expenses) ? (query.data?.expenses as Array<Record<string, unknown>>) : []
  const summary = query.data?.summary as { total?: string } | undefined
  return (
    <>
      <PageHeader title={t('reports.payables.title')} description={t('reports.payables.description')} />
      <div className="grid gap-4">
        <ReportFiltersBar
          preset={filterState.preset}
          onPresetChange={filterState.setPreset}
          presets={filterState.presets}
          from={filterState.from}
          to={filterState.to}
          onFromChange={filterState.setFrom}
          onToChange={filterState.setTo}
          branchId={filterState.branchId}
          onBranchChange={filterState.setBranchId}
          legalEntityId={filterState.legalEntityId}
          onLegalEntityChange={filterState.setLegalEntityId}
        />
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={() => (page?.items.length ?? 0) === 0 && expenses.length === 0}
          emptyTitle={t('reports.payables.empty')}
        >
          {() => (
            <div className="grid gap-3">
              <KpiCard label={t('reports.columns.outstanding')} value={cell(summary?.total)} />
              <DataTable
                columns={[
                  {
                    id: 'bill',
                    header: t('reports.columns.number'),
                    cell: (row) => (
                      <SourceLink to={`${appConfig.routes.vendorBills}/${String(row.id)}`} label={row.number ?? row.id} />
                    ),
                  },
                  { id: 'vendor', header: t('reports.columns.vendor'), cell: (row) => cell(row.vendorName) },
                  { id: 'outstanding', header: t('reports.columns.outstanding'), cell: (row) => cell(row.outstanding) },
                  {
                    id: 'journal',
                    header: t('reports.columns.journal'),
                    cell: (row) =>
                      row.journalId ? (
                        <SourceLink
                          to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                          label={row.journalId}
                        />
                      ) : (
                        '—'
                      ),
                  },
                ]}
                rows={page?.items ?? []}
                rowKey={(row) => String(row.id)}
              />
              {expenses.map((row) => (
                <p key={String(row.id)} className="text-sm">
                  <SourceLink to={`${appConfig.routes.expenses}/${String(row.id)}`} label={row.number ?? row.id} />{' '}
                  {cell(row.outstanding)}
                </p>
              ))}
            </div>
          )}
        </QueryState>
      </div>
    </>
  )
}

export function BankReconciliationReportPage() {
  return (
    <PagedReport
      titleKey="reports.bankRecon.title"
      descriptionKey="reports.bankRecon.description"
      emptyKey="reports.bankRecon.empty"
      useQuery={(filters) => useGetBankReconciliationReportQuery(filters)}
      columns={(t) => [
        {
          id: 'id',
          header: t('reports.columns.number' as never),
          cell: (row) => <SourceLink to={appConfig.routes.banking} label={row.id} />,
        },
        { id: 'date', header: t('reports.columns.date' as never), cell: (row) => cell(row.statementDate) },
        { id: 'open', header: t('reports.statements.openingCash' as never), cell: (row) => cell(row.openingBalance) },
        { id: 'close', header: t('reports.statements.closingCash' as never), cell: (row) => cell(row.closingBalance) },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
      ]}
    />
  )
}

export function SupplierReportPage() {
  return (
    <PagedReport
      titleKey="reports.suppliers.title"
      descriptionKey="reports.suppliers.description"
      emptyKey="reports.suppliers.empty"
      useQuery={(filters) => useGetSupplierReportQuery(filters)}
      columns={(t) => [
        {
          id: 'bill',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.vendorBills}/${String(row.id)}`} label={row.number ?? row.id} />
          ),
        },
        { id: 'vendor', header: t('reports.columns.vendor' as never), cell: (row) => cell(row.vendorName) },
        { id: 'total', header: t('reports.columns.amount' as never), cell: (row) => cell(row.totalAmount) },
        { id: 'paid', header: t('reports.columns.paid' as never), cell: (row) => cell(row.paidAmount) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <SourceLink
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                label={row.journalId}
              />
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function PayrollReportPage() {
  return (
    <PagedReport
      titleKey="reports.payroll.title"
      descriptionKey="reports.payroll.description"
      emptyKey="reports.payroll.empty"
      useQuery={(filters) => useGetPayrollReportQuery(filters)}
      columns={(t) => [
        {
          id: 'run',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.payrollRuns}/${String(row.id)}`} label={row.runNumber ?? row.id} />
          ),
        },
        { id: 'gross', header: t('reports.columns.amount' as never), cell: (row) => cell(row.grossTotal) },
        { id: 'net', header: t('reports.columns.paid' as never), cell: (row) => cell(row.netTotal) },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <SourceLink
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                label={row.journalId}
              />
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

function AssetColumns(t: (key: never) => string): DataTableColumn<Record<string, unknown>>[] {
  return [
    {
      id: 'asset',
      header: t('reports.columns.number' as never),
      cell: (row) => (
        <SourceLink to={appConfig.routes.accountingDepreciation} label={row.assetNumber ?? row.id} />
      ),
    },
    { id: 'name', header: t('reports.columns.vehicle' as never), cell: (row) => cell(row.name) },
    { id: 'cost', header: t('reports.columns.amount' as never), cell: (row) => cell(row.cost) },
    { id: 'accum', header: t('reports.columns.depreciation' as never), cell: (row) => cell(row.accumulatedDepreciation) },
    { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
  ]
}

export function AssetRegisterReportPage() {
  return (
    <PagedReport
      titleKey="reports.assets.title"
      descriptionKey="reports.assets.description"
      emptyKey="reports.assets.empty"
      useQuery={(filters) => useGetAssetRegisterReportQuery(filters)}
      columns={AssetColumns}
    />
  )
}

export function DepreciationScheduleReportPage() {
  return (
    <PagedReport
      titleKey="reports.depreciationSchedule.title"
      descriptionKey="reports.depreciationSchedule.description"
      emptyKey="reports.depreciationSchedule.empty"
      useQuery={(filters) => useGetDepreciationScheduleReportQuery(filters)}
      columns={AssetColumns}
    />
  )
}

function ItemsReport({
  titleKey,
  descriptionKey,
  emptyKey,
  useQuery,
  columns,
}: {
  titleKey: string
  descriptionKey: string
  emptyKey: string
  useQuery: (filters: ReturnType<typeof useReportFilters>['filters']) => {
    data?: Record<string, unknown>
    isLoading: boolean
    error: unknown
    refetch: () => void
  }
  columns: DataTableColumn<Record<string, unknown>>[]
}) {
  const { t } = useTranslation()
  useDocumentTitle(t(titleKey as never))
  const filterState = useReportFilters()
  const query = useQuery(filterState.filters)
  const items = Array.isArray(query.data?.items) ? (query.data?.items as Array<Record<string, unknown>>) : []
  return (
    <>
      <PageHeader title={t(titleKey as never)} description={t(descriptionKey as never)} />
      <div className="grid gap-4">
        <ReportFiltersBar
          preset={filterState.preset}
          onPresetChange={filterState.setPreset}
          presets={filterState.presets}
          from={filterState.from}
          to={filterState.to}
          onFromChange={filterState.setFrom}
          onToChange={filterState.setTo}
          branchId={filterState.branchId}
          onBranchChange={filterState.setBranchId}
          legalEntityId={filterState.legalEntityId}
          onLegalEntityChange={filterState.setLegalEntityId}
        />
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={() => items.length === 0}
          emptyTitle={t(emptyKey as never)}
        >
          {() => (
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={items} rowKey={(row) => String(row.id)} />
            </div>
          )}
        </QueryState>
      </div>
    </>
  )
}

export function VehicleProfitabilityReportPage() {
  const { t } = useTranslation()
  const columns = useMemo<DataTableColumn<Record<string, unknown>>[]>(
    () => [
      {
        id: 'vehicle',
        header: t('reports.columns.vehicle'),
        cell: (row) => <SourceLink to={`${appConfig.routes.vehicles}/${String(row.id)}`} label={row.vehiclePlate} />,
      },
      { id: 'invoiced', header: t('reports.summary.salesInvoiced'), cell: (row) => cell(row.salesInvoiced) },
      { id: 'recognized', header: t('reports.summary.revenueRecognized'), cell: (row) => cell(row.revenueRecognized) },
      { id: 'cost', header: t('reports.columns.runningCost'), cell: (row) => cell(row.costs) },
      { id: 'contribution', header: t('reports.columns.contribution'), cell: (row) => cell(row.contribution) },
    ],
    [t],
  )
  return (
    <ItemsReport
      titleKey="reports.vehicleProfitability.title"
      descriptionKey="reports.vehicleProfitability.description"
      emptyKey="reports.vehicleProfitability.empty"
      useQuery={(filters) => useGetVehicleProfitabilityReportQuery(filters)}
      columns={columns}
    />
  )
}

export function VehicleRunningCostReportPage() {
  return (
    <PagedReport
      titleKey="reports.vehicleRunningCost.title"
      descriptionKey="reports.vehicleRunningCost.description"
      emptyKey="reports.vehicleRunningCost.empty"
      useQuery={(filters) => useGetVehicleRunningCostReportQuery(filters)}
      columns={(t) => [
        {
          id: 'expense',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.expenses}/${String(row.id)}`} label={row.expenseNumber ?? row.id} />
          ),
        },
        {
          id: 'vehicle',
          header: t('reports.columns.vehicle' as never),
          cell: (row) =>
            row.vehicleId ? (
              <SourceLink to={`${appConfig.routes.vehicles}/${String(row.vehicleId)}`} label={row.vehiclePlate ?? row.vehicleId} />
            ) : (
              '—'
            ),
        },
        { id: 'amount', header: t('reports.columns.amount' as never), cell: (row) => cell(row.amount) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <SourceLink
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                label={row.journalId}
              />
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function VehicleMaintenanceCostReportPage() {
  return (
    <PagedReport
      titleKey="reports.vehicleMaintenanceCost.title"
      descriptionKey="reports.vehicleMaintenanceCost.description"
      emptyKey="reports.vehicleMaintenanceCost.empty"
      useQuery={(filters) => useGetVehicleMaintenanceCostReportQuery(filters)}
      columns={(t) => [
        {
          id: 'expense',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.expenses}/${String(row.id)}`} label={row.expenseNumber ?? row.id} />
          ),
        },
        { id: 'vendor', header: t('reports.columns.vendor' as never), cell: (row) => cell(row.vendorName) },
        { id: 'amount', header: t('reports.columns.amount' as never), cell: (row) => cell(row.amount) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <SourceLink
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                label={row.journalId}
              />
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function VehicleDepreciationReportPage() {
  const { t } = useTranslation()
  return (
    <ItemsReport
      titleKey="reports.vehicleDepreciation.title"
      descriptionKey="reports.vehicleDepreciation.description"
      emptyKey="reports.vehicleDepreciation.empty"
      useQuery={(filters) => useGetVehicleDepreciationReportQuery(filters)}
      columns={AssetColumns(t as never)}
    />
  )
}

export function VehicleFinancingReportPage() {
  const { t } = useTranslation()
  return (
    <ItemsReport
      titleKey="reports.vehicleFinancing.title"
      descriptionKey="reports.vehicleFinancing.description"
      emptyKey="reports.vehicleFinancing.empty"
      useQuery={(filters) => useGetVehicleFinancingReportQuery(filters)}
      columns={[
        {
          id: 'agreement',
          header: t('reports.columns.number'),
          cell: (row) => (
            <SourceLink to={appConfig.routes.accountingFinancing} label={row.agreementNumber ?? row.id} />
          ),
        },
        { id: 'principal', header: t('reports.columns.amount'), cell: (row) => cell(row.principal) },
        { id: 'remaining', header: t('reports.columns.outstanding'), cell: (row) => cell(row.remainingPrincipal) },
        { id: 'status', header: t('common.status'), cell: (row) => cell(row.status) },
      ]}
    />
  )
}

export function RentalIncomeReportPage() {
  return (
    <PagedReport
      titleKey="reports.rentalIncome.title"
      descriptionKey="reports.rentalIncome.description"
      emptyKey="reports.rentalIncome.empty"
      useQuery={(filters) => useGetRentalIncomeReportQuery(filters)}
      columns={(t) => [
        {
          id: 'invoice',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <SourceLink to={`${appConfig.routes.invoices}/${String(row.id)}`} label={row.documentNumber ?? row.id} />
          ),
        },
        { id: 'customer', header: t('reports.columns.customer' as never), cell: (row) => cell(row.customerName) },
        { id: 'invoiced', header: t('reports.summary.salesInvoiced' as never), cell: (row) => cell(row.salesInvoiced) },
        { id: 'paid', header: t('reports.columns.paid' as never), cell: (row) => cell(row.paidAmount) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <SourceLink
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                label={row.journalId}
              />
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function InvestorVehicleProfitabilityReportPage() {
  const { t } = useTranslation()
  return (
    <ItemsReport
      titleKey="reports.investorProfitability.title"
      descriptionKey="reports.investorProfitability.description"
      emptyKey="reports.investorProfitability.empty"
      useQuery={(filters) => useGetInvestorVehicleProfitabilityReportQuery(filters)}
      columns={[
        { id: 'investor', header: t('reports.columns.customer'), cell: (row) => cell(row.investorName) },
        { id: 'share', header: t('reports.columns.amount'), cell: (row) => cell(row.sharePercent) },
        { id: 'contribution', header: t('reports.columns.contribution'), cell: (row) => cell(row.investorShare) },
      ]}
    />
  )
}

export function CostPerKmReportPage() {
  const { t } = useTranslation()
  return (
    <ItemsReport
      titleKey="reports.costPerKm.title"
      descriptionKey="reports.costPerKm.description"
      emptyKey="reports.costPerKm.empty"
      useQuery={(filters) => useGetCostPerKmReportQuery(filters)}
      columns={[
        {
          id: 'vehicle',
          header: t('reports.columns.vehicle'),
          cell: (row) => <SourceLink to={`${appConfig.routes.vehicles}/${String(row.id)}`} label={row.vehiclePlate} />,
        },
        { id: 'cost', header: t('reports.columns.runningCost'), cell: (row) => cell(row.runningCost) },
        { id: 'km', header: t('reports.columns.kilometres'), cell: (row) => (row.reliable ? cell(row.kilometres) : '—') },
        { id: 'cpk', header: t('reports.columns.costPerKm'), cell: (row) => (row.reliable ? cell(row.costPerKm) : '—') },
      ]}
    />
  )
}
