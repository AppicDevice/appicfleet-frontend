import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Pagination } from '@/components/ui/Pagination'
import { appConfig } from '@/config/app.config'
import { env } from '@/config/env'
import { useAppSelector } from '@/app/hooks'
import { PERMISSIONS } from '@/app/router/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useGetBookingReportQuery,
  useGetContractReportQuery,
  useGetCustomerReportQuery,
  useGetEInvoiceReportQuery,
  useGetExpenseReportQuery,
  useGetFinesReportQuery,
  useGetFleetUtilizationReportQuery,
  useGetMaintenanceReportQuery,
  useGetPaymentReportQuery,
  useGetReceivablesReportQuery,
  useGetRefundsReportQuery,
  useGetSalesReportQuery,
  useGetVehicleReportQuery,
} from '@/features/reports/api/reportsApi'
import { KpiCard } from '@/features/reports/components/KpiCard'
import { ReportFiltersBar } from '@/features/reports/components/ReportFiltersBar'
import { useReportFilters } from '@/features/reports/hooks/useReportFilters'
import { RevenueAreaChart } from '@/features/dashboard/components/DashboardCharts'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { formatDateTime } from '@/utils/formatDate'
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

function useExport(kind: string | undefined, filters: Record<string, unknown>) {
  const { can } = usePermissions()
  const accessToken = useAppSelector((state) => state.auth.accessToken)
  const allowed = Boolean(kind && can(PERMISSIONS.reportsExport))
  return {
    allowed,
    exportCsv: async () => {
      if (!kind) return
      const params = new URLSearchParams()
      params.set('kind', kind)
      for (const [key, value] of Object.entries(filters)) {
        if (value != null && value !== '') params.set(key, String(value))
      }
      const response = await fetch(`${env.apiUrl}/reports/export?${params.toString()}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        credentials: 'include',
      })
      if (!response.ok) return
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${kind}-report.csv`
      anchor.click()
      URL.revokeObjectURL(url)
    },
  }
}

function ReportTableBlock({
  data,
  isLoading,
  isFetching,
  error,
  refetch,
  columns,
  emptyTitle,
  page,
  onPageChange,
  variant = 'default',
  tableClassName,
}: {
  data?: Record<string, unknown>
  isLoading: boolean
  isFetching: boolean
  error: unknown
  refetch: () => void
  columns: DataTableColumn<Record<string, unknown>>[]
  emptyTitle: string
  page: number
  onPageChange: (page: number) => void
  variant?: 'default' | 'fleet'
  tableClassName?: string
}) {
  const paged = asPage(data)
  return (
    <QueryState
      data={data}
      isLoading={isLoading}
      isFetching={isFetching && !isLoading}
      error={error}
      onRetry={refetch}
      isEmpty={(row) => !Array.isArray(row.items) || row.items.length === 0}
      emptyTitle={emptyTitle}
    >
      {() => (
        <div className="grid gap-3">
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable
              columns={columns}
              rows={paged?.items ?? []}
              rowKey={(row) => String(row.id)}
              variant={variant}
              tableClassName={tableClassName}
            />
          </div>
          {paged ? (
            <Pagination data={paged} page={page} onPageChange={onPageChange} disabled={isFetching} />
          ) : null}
        </div>
      )}
    </QueryState>
  )
}

export function BookingReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.bookings.title'))
  const filterState = useReportFilters()
  const query = useGetBookingReportQuery(filterState.filters)
  const exporter = useExport('bookings', filterState.filters as Record<string, unknown>)
  const summary = query.data?.summary as { total?: number } | undefined
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    { id: 'number', header: t('reports.columns.number'), cell: (row) => cell(row.bookingNumber) },
    { id: 'customer', header: t('reports.columns.customer'), cell: (row) => cell(row.customerName) },
    { id: 'vehicle', header: t('reports.columns.vehicle'), cell: (row) => cell(row.vehiclePlate) },
    {
      id: 'starts',
      header: t('reports.columns.pickup'),
      cell: (row) => <span dir="ltr">{formatDateTime(String(row.startsAt ?? ''))}</span>,
    },
    {
      id: 'ends',
      header: t('reports.columns.return'),
      cell: (row) => <span dir="ltr">{formatDateTime(String(row.endsAt ?? ''))}</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => cell(row.status) },
    {
      id: 'amount',
      header: t('reports.columns.amount'),
      cell: (row) => (
        <span dir="ltr">
          {row.currency ? `${row.currency} ` : ''}
          {cell(row.estimatedAmount)}
        </span>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('reports.bookings.title')}
        description={t('reports.bookings.description')}
        action={
          exporter.allowed ? (
            <Button type="button" variant="secondary" onClick={() => void exporter.exportCsv()}>
              {t('reports.exportCsv')}
            </Button>
          ) : undefined
        }
      />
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
          status={filterState.status}
          onStatusChange={filterState.setStatus}
          showStatus
        />
        <KpiCard
          label={t('reports.summary.bookings')}
          value={String(summary?.total ?? 0)}
          empty={(summary?.total ?? 0) === 0}
          emptyLabel={t('reports.bookings.empty')}
        />
        <ReportTableBlock
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          error={query.error}
          refetch={query.refetch}
          columns={columns}
          emptyTitle={t('reports.bookings.empty')}
          page={filterState.page}
          onPageChange={filterState.setPage}
        />
      </div>
    </>
  )
}

function SimpleListReport({
  titleKey,
  descriptionKey,
  emptyKey,
  exportKind,
  showStatus,
  columns,
  useQuery,
}: {
  titleKey: string
  descriptionKey: string
  emptyKey: string
  exportKind?: string
  showStatus?: boolean
  columns: (t: (key: never) => string) => DataTableColumn<Record<string, unknown>>[]
  useQuery: typeof useGetVehicleReportQuery
}) {
  const { t } = useTranslation()
  useDocumentTitle(t(titleKey as never))
  const filterState = useReportFilters()
  const query = useQuery(filterState.filters)
  const exporter = useExport(exportKind, filterState.filters as Record<string, unknown>)

  return (
    <>
      <PageHeader
        title={t(titleKey as never)}
        description={t(descriptionKey as never)}
        action={
          exporter.allowed ? (
            <Button type="button" variant="secondary" onClick={() => void exporter.exportCsv()}>
              {t('reports.exportCsv')}
            </Button>
          ) : undefined
        }
      />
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
          status={filterState.status}
          onStatusChange={filterState.setStatus}
          showStatus={showStatus}
        />
        <ReportTableBlock
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          error={query.error}
          refetch={query.refetch}
          columns={columns(t as never)}
          emptyTitle={t(emptyKey as never)}
          page={filterState.page}
          onPageChange={filterState.setPage}
        />
      </div>
    </>
  )
}

export function VehicleReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.vehicles.title"
      descriptionKey="reports.vehicles.description"
      emptyKey="reports.vehicles.empty"
      exportKind="vehicles"
      showStatus
      useQuery={useGetVehicleReportQuery}
      columns={(t) => [
        { id: 'plate', header: t('reports.columns.vehicle' as never), cell: (row) => cell(row.plateNumber) },
        {
          id: 'model',
          header: t('reports.columns.model' as never),
          cell: (row) => `${cell(row.make)} ${cell(row.model)}`,
        },
        { id: 'category', header: t('reports.columns.category' as never), cell: (row) => cell(row.category) },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
        {
          id: 'contract',
          header: t('reports.columns.contract' as never),
          cell: (row) => cell(row.currentContractNumber),
        },
        {
          id: 'customer',
          header: t('reports.columns.customer' as never),
          cell: (row) => cell(row.currentCustomerName),
        },
      ]}
    />
  )
}

export function FleetUtilizationReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.utilization.title'))
  const filterState = useReportFilters()
  const query = useGetFleetUtilizationReportQuery(filterState.filters)
  const summary = query.data?.summary as {
    utilizationPercent?: number | null
    rented?: number
    eligible?: number
  }
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    { id: 'plate', header: t('reports.columns.vehicle'), cell: (row) => cell(row.plateNumber) },
    { id: 'available', header: t('reports.columns.availableDays'), cell: (row) => cell(row.availableDays) },
    { id: 'rented', header: t('reports.columns.rentedDays'), cell: (row) => cell(row.rentedDays) },
    {
      id: 'util',
      header: t('reports.columns.utilization'),
      cell: (row) => (row.utilizationPercent == null ? '—' : `${row.utilizationPercent}%`),
    },
    {
      id: 'revenue',
      header: t('reports.columns.revenue'),
      cell: (row) => <span dir="ltr">{cell(row.revenue)}</span>,
    },
  ]
  return (
    <>
      <PageHeader title={t('reports.utilization.title')} description={t('reports.utilization.description')} />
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
        <KpiCard
          label={t('reports.summary.utilization')}
          value={summary?.utilizationPercent == null ? '—' : `${summary.utilizationPercent}%`}
          hint={`${summary?.rented ?? 0} / ${summary?.eligible ?? 0}`}
        />
        <ReportTableBlock
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          error={query.error}
          refetch={query.refetch}
          columns={columns}
          emptyTitle={t('reports.utilization.empty')}
          page={filterState.page}
          onPageChange={filterState.setPage}
        />
      </div>
    </>
  )
}

export function CustomerReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.customers.title"
      descriptionKey="reports.customers.description"
      emptyKey="reports.customers.empty"
      exportKind="customers"
      useQuery={useGetCustomerReportQuery}
      columns={(t) => [
        { id: 'name', header: t('reports.columns.customer' as never), cell: (row) => cell(row.displayName) },
        { id: 'type', header: t('reports.columns.type' as never), cell: (row) => cell(row.type) },
        {
          id: 'contracts',
          header: t('reports.columns.activeContracts' as never),
          cell: (row) => cell(row.activeContracts),
        },
        {
          id: 'bookings',
          header: t('reports.columns.bookings' as never),
          cell: (row) => cell(row.totalBookings),
        },
        {
          id: 'invoiced',
          header: t('reports.columns.invoiced' as never),
          cell: (row) => <span dir="ltr">{cell(row.totalInvoiced)}</span>,
        },
        {
          id: 'paid',
          header: t('reports.columns.paid' as never),
          cell: (row) => <span dir="ltr">{cell(row.totalPaid)}</span>,
        },
        {
          id: 'outstanding',
          header: t('reports.columns.outstanding' as never),
          cell: (row) => <span dir="ltr">{cell(row.outstandingBalance)}</span>,
        },
      ]}
    />
  )
}

export function ContractReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.contracts.title'))
  const filterState = useReportFilters()
  const query = useGetContractReportQuery(filterState.filters)
  const exporter = useExport('contracts', filterState.filters as Record<string, unknown>)
  const summary = query.data?.summary as { active?: number; overdue?: number }
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    { id: 'number', header: t('reports.columns.number'), cell: (row) => cell(row.contractNumber) },
    { id: 'customer', header: t('reports.columns.customer'), cell: (row) => cell(row.customerName) },
    { id: 'vehicle', header: t('reports.columns.vehicle'), cell: (row) => cell(row.vehiclePlate) },
    {
      id: 'starts',
      header: t('reports.columns.start'),
      cell: (row) => <span dir="ltr">{formatDateTime(String(row.startsAt ?? ''))}</span>,
    },
    {
      id: 'ends',
      header: t('reports.columns.end'),
      cell: (row) => <span dir="ltr">{formatDateTime(String(row.endsAt ?? ''))}</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => cell(row.status) },
    {
      id: 'outstanding',
      header: t('reports.columns.outstanding'),
      cell: (row) => <span dir="ltr">{cell(row.outstandingBalance)}</span>,
    },
  ]
  return (
    <>
      <PageHeader
        title={t('reports.contracts.title')}
        description={t('reports.contracts.description')}
        action={
          exporter.allowed ? (
            <Button type="button" variant="secondary" onClick={() => void exporter.exportCsv()}>
              {t('reports.exportCsv')}
            </Button>
          ) : undefined
        }
      />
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
          status={filterState.status}
          onStatusChange={filterState.setStatus}
          showStatus
        />
        <section className="grid gap-3 sm:grid-cols-2">
          <KpiCard label={t('reports.summary.activeContracts')} value={String(summary?.active ?? 0)} />
          <KpiCard label={t('reports.summary.overdueContracts')} value={String(summary?.overdue ?? 0)} />
        </section>
        <ReportTableBlock
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          error={query.error}
          refetch={query.refetch}
          columns={columns}
          emptyTitle={t('reports.contracts.empty')}
          page={filterState.page}
          onPageChange={filterState.setPage}
        />
      </div>
    </>
  )
}

function salesDateCell(value: unknown, locale: string) {
  const raw = String(value ?? '')
  const date = new Date(raw)
  if (!raw || Number.isNaN(date.getTime())) {
    return <span className="text-muted whitespace-nowrap">—</span>
  }
  const day = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
  return (
    <span className="inline-flex flex-col whitespace-nowrap" dir="ltr">
      <span className="text-ink text-sm font-medium leading-tight">{day}</span>
      <span className="text-muted text-[11px] leading-tight">{time}</span>
    </span>
  )
}

export function SalesReportPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('reports.sales.title'))
  const filterState = useReportFilters()
  const query = useGetSalesReportQuery(filterState.filters)
  const exporter = useExport('sales', filterState.filters as Record<string, unknown>)
  const summary = query.data?.summary as {
    totalWithVat?: string
    totalWithoutVat?: string
    currency?: string | null
    contractCount?: number
    salesInvoiced?: string
    revenueRecognized?: string
    cashCollected?: string
  }
  const trend = Array.isArray(query.data?.trend)
    ? (query.data?.trend as Array<{ period: string; amount: string }>).map((row) => ({
        period: row.period,
        amount: row.amount,
        count: 0,
      }))
    : []
  const currency = summary?.currency ?? 'AED'
  const nowrap = 'whitespace-nowrap'
  const money = (value: unknown) => {
    if (value == null || value === '') {
      return <span className="text-muted whitespace-nowrap">—</span>
    }
    return (
      <span className="text-ink whitespace-nowrap font-medium tabular-nums" dir="ltr">
        {`${cell(value)} ${currency}`}
      </span>
    )
  }
  const textCell = (value: unknown) => (
    <span className="text-ink inline-block max-w-[14rem] truncate whitespace-nowrap text-sm" title={cell(value)}>
      {cell(value)}
    </span>
  )
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    {
      id: 'number',
      header: t('reports.sales.columns.contract'),
      className: nowrap,
      cell: (row) => (
        <Link
          to={`${appConfig.routes.contracts}/${encodeURIComponent(String(row.id))}`}
          className="text-brand hover:text-brand-strong inline-block max-w-[12rem] truncate whitespace-nowrap text-sm font-semibold"
          dir="ltr"
          title={cell(row.contractNumber)}
        >
          {cell(row.contractNumber)}
        </Link>
      ),
    },
    {
      id: 'created',
      header: t('reports.sales.columns.created'),
      className: nowrap,
      cell: (row) => salesDateCell(row.createdAt, locale),
    },
    {
      id: 'source',
      header: t('reports.sales.columns.source'),
      className: nowrap,
      cell: (row) => textCell(row.source),
    },
    {
      id: 'customer',
      header: t('reports.columns.customer'),
      className: nowrap,
      cell: (row) => textCell(row.customerName),
    },
    {
      id: 'vehicle',
      header: t('reports.sales.columns.vehicle'),
      className: nowrap,
      cell: (row) => textCell(row.vehicleLabel),
    },
    {
      id: 'start',
      header: t('reports.columns.start'),
      className: nowrap,
      cell: (row) => salesDateCell(row.startsAt, locale),
    },
    {
      id: 'end',
      header: t('reports.columns.end'),
      className: nowrap,
      cell: (row) => salesDateCell(row.endsAt, locale),
    },
    {
      id: 'days',
      header: t('reports.sales.columns.days'),
      className: nowrap,
      cell: (row) => (
        <span className="text-ink whitespace-nowrap tabular-nums" dir="ltr">
          {cell(row.days)}
        </span>
      ),
    },
    { id: 'rent', header: t('reports.sales.columns.rent'), className: nowrap, cell: (row) => money(row.rent) },
    {
      id: 'type',
      header: t('reports.sales.columns.rentalType'),
      className: nowrap,
      cell: (row) => textCell(row.rentalType),
    },
    {
      id: 'delivery',
      header: t('reports.sales.columns.delivery'),
      className: nowrap,
      cell: (row) => money(row.deliveryCharge),
    },
    {
      id: 'collection',
      header: t('reports.sales.columns.collection'),
      className: nowrap,
      cell: (row) => money(row.collectionCharge),
    },
    {
      id: 'babySeat',
      header: t('reports.sales.columns.babySeat'),
      className: nowrap,
      cell: (row) => money(row.babySeatCharge),
    },
    {
      id: 'insurance',
      header: t('reports.sales.columns.insurance'),
      className: nowrap,
      cell: (row) => money(row.insurance),
    },
    {
      id: 'protection',
      header: t('reports.sales.columns.protection'),
      className: nowrap,
      cell: (row) => money(row.protection),
    },
    {
      id: 'fuel',
      header: t('reports.sales.columns.fuel'),
      className: nowrap,
      cell: (row) => money(row.fuelCharge),
    },
    {
      id: 'salik',
      header: t('reports.sales.columns.salik'),
      className: nowrap,
      cell: (row) => money(row.salik),
    },
    {
      id: 'parking',
      header: t('reports.sales.columns.parking'),
      className: nowrap,
      cell: (row) => money(row.parkingFee),
    },
    {
      id: 'darb',
      header: t('reports.sales.columns.darb'),
      className: nowrap,
      cell: (row) => money(row.darb),
    },
    {
      id: 'fine',
      header: t('reports.sales.columns.fine'),
      className: nowrap,
      cell: (row) => money(row.trafficFine),
    },
    {
      id: 'fineAdmin',
      header: t('reports.sales.columns.fineAdmin'),
      className: nowrap,
      cell: (row) => money(row.trafficFineAdmin),
    },
    {
      id: 'damage',
      header: t('reports.sales.columns.damage'),
      className: nowrap,
      cell: (row) => money(row.damageCharge),
    },
    {
      id: 'extraKm',
      header: t('reports.sales.columns.extraKm'),
      className: nowrap,
      cell: (row) => money(row.extraKm),
    },
    {
      id: 'other',
      header: t('reports.sales.columns.other'),
      className: nowrap,
      cell: (row) => money(row.otherCharges),
    },
    {
      id: 'withoutVat',
      header: t('reports.sales.columns.withoutVat'),
      className: nowrap,
      cell: (row) => money(row.amountWithoutVat),
    },
    {
      id: 'withVat',
      header: t('reports.sales.columns.withVat'),
      className: nowrap,
      cell: (row) => money(row.amountWithVat),
    },
    {
      id: 'invoice',
      header: t('reports.sales.columns.invoice'),
      className: nowrap,
      cell: (row) => money(row.invoiceAmount),
    },
    {
      id: 'paid',
      header: t('reports.columns.paid'),
      className: nowrap,
      cell: (row) => money(row.paidAmount),
    },
    {
      id: 'credit',
      header: t('reports.sales.columns.credit'),
      className: nowrap,
      cell: (row) => money(row.creditAmount),
    },
    {
      id: 'agent',
      header: t('reports.sales.columns.salesAgent'),
      className: nowrap,
      cell: (row) => textCell(row.salesAgent),
    },
    {
      id: 'driver',
      header: t('reports.sales.columns.staffDriver'),
      className: nowrap,
      cell: (row) => textCell(row.staffDriver),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: nowrap,
      cell: (row) => (
        <span className="text-ink whitespace-nowrap text-sm capitalize">{cell(row.status)}</span>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('reports.sales.title')}
        description={t('reports.sales.description')}
        action={
          exporter.allowed ? (
            <Button type="button" variant="secondary" onClick={() => void exporter.exportCsv()}>
              {t('reports.exportCsv')}
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-4">
        <RevenueAreaChart
          title={t('reports.sales.chartTitle')}
          data={trend}
          currency={currency}
          locale={locale}
          emptyLabel={t('reports.sales.chartEmpty')}
        />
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
          status={filterState.status}
          onStatusChange={filterState.setStatus}
          showStatus
        />
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard
            label={t('reports.sales.totalWithVat')}
            value={`${summary?.totalWithVat ?? '0.00'} ${currency}`}
          />
          <KpiCard
            label={t('reports.sales.totalWithoutVat')}
            value={`${summary?.totalWithoutVat ?? '0.00'} ${currency}`}
          />
          <KpiCard
            label={t('reports.sales.contractCount')}
            value={String(summary?.contractCount ?? 0)}
          />
          <KpiCard label={t('reports.summary.salesInvoiced')} value={`${summary?.salesInvoiced ?? '0.00'} ${currency}`} />
          <KpiCard
            label={t('reports.summary.revenueRecognized')}
            value={`${summary?.revenueRecognized ?? '0.00'} ${currency}`}
          />
          <KpiCard label={t('reports.summary.cashCollected')} value={`${summary?.cashCollected ?? '0.00'} ${currency}`} />
        </section>
        <ReportTableBlock
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching}
          error={query.error}
          refetch={query.refetch}
          columns={columns}
          emptyTitle={t('reports.sales.empty')}
          page={filterState.page}
          onPageChange={filterState.setPage}
          variant="fleet"
          tableClassName="min-w-[110rem]"
        />
      </div>
    </>
  )
}

export function PaymentReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.payments.title"
      descriptionKey="reports.payments.description"
      emptyKey="reports.payments.empty"
      exportKind="payments"
      showStatus
      useQuery={useGetPaymentReportQuery}
      columns={(t) => [
        {
          id: 'number',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.payments}/${String(row.id)}`}>
              {cell(row.paymentNumber)}
            </Link>
          ),
        },
        { id: 'customer', header: t('reports.columns.customer' as never), cell: (row) => cell(row.customerName) },
        {
          id: 'amount',
          header: t('reports.columns.amount' as never),
          cell: (row) => (
            <span dir="ltr">
              {cell(row.currency)} {cell(row.amount)}
            </span>
          ),
        },
        { id: 'method', header: t('reports.columns.method' as never), cell: (row) => cell(row.method) },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
        {
          id: 'date',
          header: t('reports.columns.date' as never),
          cell: (row) => <span dir="ltr">{formatDateTime(String(row.paymentDate ?? ''))}</span>,
        },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <Link
                className="text-brand text-sm font-medium"
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
              >
                {cell(row.journalId)}
              </Link>
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function ReceivablesReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.receivables.title'))
  const filterState = useReportFilters()
  const query = useGetReceivablesReportQuery(filterState.filters)
  const customers = Array.isArray(query.data?.customers)
    ? (query.data?.customers as Array<Record<string, unknown>>)
    : []
  const summary = query.data?.summary as { amount?: string; currency?: string | null; count?: number }
  const columns: DataTableColumn<Record<string, unknown>>[] = [
    {
      id: 'customer',
      header: t('reports.columns.customer'),
      cell: (row) => (
        <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.customers}/${String(row.customerId)}`}>
          {cell(row.customerName)}
        </Link>
      ),
    },
    {
      id: 'outstanding',
      header: t('reports.columns.outstanding'),
      cell: (row) => <span dir="ltr">{cell(row.outstanding)}</span>,
    },
    {
      id: 'current',
      header: t('reports.columns.current'),
      cell: (row) => <span dir="ltr">{cell(row.current)}</span>,
    },
    {
      id: 'overdue',
      header: t('reports.columns.overdue'),
      cell: (row) => <span dir="ltr">{cell(row.overdue)}</span>,
    },
  ]
  return (
    <>
      <PageHeader title={t('reports.receivables.title')} description={t('reports.receivables.description')} />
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
          isEmpty={() => customers.length === 0}
          emptyTitle={t('reports.receivables.empty')}
        >
          {() => (
            <div className="grid gap-4">
              <KpiCard
                label={t('reports.summary.receivables')}
                value={
                  summary?.currency
                    ? `${summary.currency} ${summary.amount ?? '0.00'}`
                    : String(summary?.amount ?? '0.00')
                }
                empty={(summary?.count ?? 0) === 0}
                emptyLabel={t('reports.receivables.empty')}
              />
              <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                <DataTable columns={columns} rows={customers} rowKey={(row) => String(row.customerId)} />
              </div>
              <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                <DataTable
                  columns={[
                    {
                      id: 'invoice',
                      header: t('reports.columns.number'),
                      cell: (row) => (
                        <Link
                          className="text-brand text-sm font-medium"
                          to={`${appConfig.routes.invoices}/${String(row.invoiceId)}`}
                        >
                          {cell(row.documentNumber)}
                        </Link>
                      ),
                    },
                    { id: 'customer', header: t('reports.columns.customer'), cell: (row) => cell(row.customerName) },
                    { id: 'outstanding', header: t('reports.columns.outstanding'), cell: (row) => cell(row.outstandingAmount) },
                    {
                      id: 'journal',
                      header: t('reports.columns.journal'),
                      cell: (row) =>
                        row.journalId ? (
                          <Link
                            className="text-brand text-sm font-medium"
                            to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
                          >
                            {cell(row.journalId)}
                          </Link>
                        ) : (
                          '—'
                        ),
                    },
                  ]}
                  rows={Array.isArray(query.data?.aging) ? (query.data?.aging as Array<Record<string, unknown>>) : []}
                  rowKey={(row) => String(row.invoiceId)}
                />
              </div>
            </div>
          )}
        </QueryState>
      </div>
    </>
  )
}

export function ExpenseReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.expenses.title"
      descriptionKey="reports.expenses.description"
      emptyKey="reports.expenses.empty"
      exportKind="expenses"
      showStatus
      useQuery={useGetExpenseReportQuery}
      columns={(t) => [
        {
          id: 'number',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.expenses}/${String(row.id)}`}>
              {cell(row.expenseNumber)}
            </Link>
          ),
        },
        { id: 'vendor', header: t('reports.columns.vendor' as never), cell: (row) => cell(row.vendorName) },
        { id: 'category', header: t('reports.columns.category' as never), cell: (row) => cell(row.category) },
        {
          id: 'amount',
          header: t('reports.columns.amount' as never),
          cell: (row) => (
            <span dir="ltr">
              {cell(row.currency)} {cell(row.amount)}
            </span>
          ),
        },
        {
          id: 'date',
          header: t('reports.columns.date' as never),
          cell: (row) => <span dir="ltr">{formatDateTime(String(row.expenseDate ?? ''))}</span>,
        },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
        {
          id: 'journal',
          header: t('reports.columns.journal' as never),
          cell: (row) =>
            row.journalId ? (
              <Link
                className="text-brand text-sm font-medium"
                to={`${appConfig.routes.accountingJournals}/${String(row.journalId)}`}
              >
                {cell(row.journalId)}
              </Link>
            ) : (
              '—'
            ),
        },
      ]}
    />
  )
}

export function MaintenanceReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.maintenance.title"
      descriptionKey="reports.maintenance.description"
      emptyKey="reports.maintenance.empty"
      exportKind="maintenance"
      useQuery={useGetMaintenanceReportQuery}
      columns={(t) => [
        {
          id: 'number',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.service}/${String(row.id)}`}>
              {cell(row.workOrderNumber)}
            </Link>
          ),
        },
        { id: 'vehicle', header: t('reports.columns.vehicle' as never), cell: (row) => cell(row.vehiclePlate) },
        { id: 'vendor', header: t('reports.columns.vendor' as never), cell: (row) => cell(row.vendorName) },
        { id: 'type', header: t('reports.columns.type' as never), cell: (row) => cell(row.maintenanceType) },
        {
          id: 'cost',
          header: t('reports.columns.amount' as never),
          cell: (row) => (
            <span dir="ltr">
              {cell(row.currency)} {cell(row.cost)}
            </span>
          ),
        },
        {
          id: 'downtime',
          header: t('reports.columns.downtime' as never),
          cell: (row) => cell(row.downtimeHours),
        },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
      ]}
    />
  )
}

export function FinesReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.fines.title"
      descriptionKey="reports.fines.description"
      emptyKey="reports.fines.empty"
      exportKind="fines"
      useQuery={useGetFinesReportQuery}
      columns={(t) => [
        { id: 'kind', header: t('reports.columns.type' as never), cell: (row) => cell(row.kind) },
        {
          id: 'number',
          header: t('reports.columns.number' as never),
          cell: (row) => (
            <Link
              className="text-brand text-sm font-medium"
              to={`${String(row.kind) === 'toll' ? appConfig.routes.tolls : appConfig.routes.fines}/${String(row.id)}`}
            >
              {cell(row.number)}
            </Link>
          ),
        },
        { id: 'vehicle', header: t('reports.columns.vehicle' as never), cell: (row) => cell(row.vehiclePlate) },
        {
          id: 'event',
          header: t('reports.columns.date' as never),
          cell: (row) => <span dir="ltr">{formatDateTime(String(row.eventAt ?? ''))}</span>,
        },
        {
          id: 'amount',
          header: t('reports.columns.amount' as never),
          cell: (row) => (
            <span dir="ltr">
              {cell(row.currency)} {cell(row.amount)}
            </span>
          ),
        },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.recoveryStatus) },
      ]}
    />
  )
}

export function RefundsReportPage() {
  return (
    <SimpleListReport
      titleKey="reports.refunds.title"
      descriptionKey="reports.refunds.description"
      emptyKey="reports.refunds.empty"
      exportKind="refunds"
      showStatus
      useQuery={useGetRefundsReportQuery}
      columns={(t) => [
        { id: 'number', header: t('reports.columns.number' as never), cell: (row) => cell(row.refundNumber) },
        { id: 'customer', header: t('reports.columns.customer' as never), cell: (row) => cell(row.customerName) },
        { id: 'source', header: t('reports.columns.source' as never), cell: (row) => cell(row.source) },
        {
          id: 'amount',
          header: t('reports.columns.amount' as never),
          cell: (row) => (
            <span dir="ltr">
              {cell(row.currency)} {cell(row.amount)}
            </span>
          ),
        },
        { id: 'status', header: t('common.status' as never), cell: (row) => cell(row.status) },
        {
          id: 'date',
          header: t('reports.columns.date' as never),
          cell: (row) => <span dir="ltr">{formatDateTime(String(row.createdAt ?? ''))}</span>,
        },
      ]}
    />
  )
}

export function AccountingReportsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.accounting.title'))
  return (
    <>
      <PageHeader title={t('reports.accounting.title')} description={t('reports.accounting.description')} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.accountingTrialBalance}>
          {t('navigation.trialBalance')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.accountingLedger}>
          {t('navigation.generalLedger')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsProfitAndLoss}>
          {t('reports.statements.profitAndLoss')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsBalanceSheet}>
          {t('reports.statements.balanceSheet')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsCashFlow}>
          {t('reports.statements.cashFlow')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsJournalRegister}>
          {t('reports.journalRegister.title')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsPayables}>
          {t('reports.payables.title')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.reportsBankReconciliation}>
          {t('reports.bankRecon.title')}
        </Link>
        <Link className="border-line bg-surface rounded-lg border p-4" to={appConfig.routes.accounting}>
          {t('navigation.accountingOverview')}
        </Link>
      </div>
    </>
  )
}

export function VatReportsLinkPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.vat.title'))
  return (
    <>
      <PageHeader title={t('reports.vat.title')} description={t('reports.vat.description')} />
      <p className="text-muted text-sm">{t('reports.vat.redirect')}</p>
      <Link className="text-brand mt-3 inline-flex text-sm font-medium" to={appConfig.routes.taxReports}>
        {t('navigation.vatReports')}
      </Link>
    </>
  )
}

export function EInvoiceReportPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('reports.eInvoices.title'))
  const filterState = useReportFilters()
  const query = useGetEInvoiceReportQuery(filterState.filters)
  const statuses = Array.isArray(query.data?.statuses)
    ? (query.data?.statuses as Array<Record<string, unknown>>)
    : []
  return (
    <>
      <PageHeader title={t('reports.eInvoices.title')} description={t('reports.eInvoices.description')} />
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
          isEmpty={() => statuses.length === 0}
          emptyTitle={t('reports.eInvoices.empty')}
        >
          {() => (
            <div className="grid gap-4">
              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {statuses.map((row) => (
                  <KpiCard
                    key={String(row.status)}
                    label={String(row.status)}
                    value={`${cell(row.count)} · ${cell(row.amount)}`}
                  />
                ))}
              </section>
              <Link className="text-brand text-sm font-medium" to={appConfig.routes.taxEinvoices}>
                {t('navigation.eInvoicing')}
              </Link>
            </div>
          )}
        </QueryState>
      </div>
    </>
  )
}
