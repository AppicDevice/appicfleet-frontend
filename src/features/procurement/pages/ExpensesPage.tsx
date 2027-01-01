import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import {
  CalendarDaysIcon,
  DownloadIcon,
  EyeIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from '@/components/ui/icons'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import {
  useCreateExpenseMutation,
  useGetExpenseCategoriesQuery,
  useGetExpenseQuery,
  useGetExpensesQuery,
  useGetVendorsQuery,
  useUpdateExpenseMutation,
} from '@/features/procurement/api/procurementApi'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { DeleteExpenseDialog } from '@/features/procurement/components/DeleteExpenseDialog'
import { ExpenseFormDialog } from '@/features/procurement/components/ExpenseFormDialog'
import { ExpenseStatCards } from '@/features/procurement/components/ExpenseStatCards'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { Expense, ExpenseWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'
import { todayDateInput } from '@/utils/dates'

type RowMenuState = {
  id: string
  top: number
  right: number
}

const PAGE_SIZE = 20

function exportCsv(rows: readonly Expense[], filename: string) {
  const header = [
    '#',
    'Receipt',
    'Type',
    'Vehicle',
    'Supplier',
    'Amount',
    'VAT',
    'Total',
    'Status',
    'Payment',
    'Date',
  ]
  const lines = rows.map((row, index) =>
    [
      index + 1,
      row.receiptNumber ?? row.documentNumber ?? '',
      row.categoryName ?? row.categoryCode,
      row.vehiclePlate ?? '',
      row.vendorName ?? '',
      row.amount,
      row.taxAmount,
      row.totalAmount,
      row.status ?? '',
      row.paymentStatus ?? '',
      row.expenseDate.slice(0, 10),
    ]
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(','),
  )
  const blob = new Blob([[header.join(','), ...lines].join('\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = window.document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function ExpensesPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('procurement.expenses.title'))
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useProcurementOptions()
  const branches = useBranchOptions()
  const [searchParams, setSearchParams] = useSearchParams()
  const categoriesQuery = useGetExpenseCategoriesQuery()
  const vendorsQuery = useGetVendorsQuery({ page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' })
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [categoryCode, setCategoryCode] = useState('')
  const [branchId, setBranchId] = useState('')
  const [vendorId, setVendorId] = useState(() => searchParams.get('vendorId') ?? '')
  const [creating, setCreating] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null)
  const [rowMenu, setRowMenu] = useState<RowMenuState | null>(null)
  const rowMenuRef = useRef<HTMLDivElement | null>(null)
  const [notice, setNotice] = useState<string>()
  const [createExpense] = useCreateExpenseMutation()
  const [updateExpense] = useUpdateExpenseMutation()

  const canCreate = can(PERMISSIONS.expenseCreate) || hasAnyRole(roles, procurementDirectoryRoles)
  const canUpdate = can(PERMISSIONS.expenseEdit) || hasAnyRole(roles, procurementDirectoryRoles)
  const canDelete = can(PERMISSIONS.expenseDelete) || hasAnyRole(roles, procurementDirectoryRoles)
  const hasFilters = Boolean(search || categoryCode || branchId || vendorId)

  useEffect(() => {
    const next = searchParams.get('vendorId') ?? ''
    setVendorId((current) => (current === next ? current : next))
  }, [searchParams])

  useEffect(() => {
    if (!rowMenu) return
    const close = () => setRowMenu(null)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const onPointerDown = (event: MouseEvent) => {
      if (rowMenuRef.current?.contains(event.target as Node)) return
      close()
    }
    // Defer so the opening click does not immediately close the menu.
    const timer = window.setTimeout(() => {
      document.addEventListener('mousedown', onPointerDown)
    }, 0)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [rowMenu])

  const listFilters = {
    search: search || undefined,
    categoryCode: categoryCode || undefined,
    branchId: branchId || undefined,
    vendorId: vendorId || undefined,
  }

  const vendorFilterOptions = [
    { value: '', label: t('procurement.expenses.filters.allSuppliers') },
    ...(vendorsQuery.data?.items ?? []).map((item) => ({
      value: item.id,
      label: `${item.name}${item.vendorCode ? ` (${item.vendorCode})` : ''}`,
    })),
  ]

  const query = useGetExpensesQuery({
    page,
    pageSize: PAGE_SIZE,
    ...listFilters,
    sort: 'createdAt',
    order: 'desc',
  })
  const totalQuery = useGetExpensesQuery({ page: 1, pageSize: 1 })
  const editQuery = useGetExpenseQuery(editId ?? '', {
    skip: !editId,
    refetchOnMountOrArgChange: true,
  })

  const menuRow = useMemo(
    () => query.data?.items.find((item) => item.id === rowMenu?.id) ?? null,
    [query.data?.items, rowMenu?.id],
  )

  const paidCount = useMemo(
    () => (query.data?.items ?? []).filter((item) => item.paymentStatus === 'paid').length,
    [query.data?.items],
  )
  const pendingCount = useMemo(
    () =>
      (query.data?.items ?? []).filter(
        (item) => item.paymentStatus === 'unpaid' || item.paymentStatus === 'pending' || item.paymentStatus === 'partial',
      ).length,
    [query.data?.items],
  )

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }

  const onVendorFilter = (value: string) => {
    setVendorId(value)
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (value) next.set('vendorId', value)
    else next.delete('vendorId')
    setSearchParams(next, { replace: true })
  }

  const detailPath = (id: string) => `${appConfig.routes.expenses}/${encodeURIComponent(id)}`

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date())
  }, [locale])

  const categoryOptions = [
    { value: '', label: t('procurement.expenses.filters.allTypes') },
    ...(categoriesQuery.data ?? []).map((item) => ({
      value: item.code.toLowerCase(),
      label: item.name || item.code,
    })),
  ]

  const columns: DataTableColumn<Expense>[] = [
    {
      id: 'index',
      header: '#',
      className: 'w-12 text-muted whitespace-nowrap',
      cell: (row) => {
        const index = (query.data?.items.findIndex((item) => item.id === row.id) ?? 0) + 1
        return <span dir="ltr">{(page - 1) * PAGE_SIZE + index}</span>
      },
    },
    {
      id: 'number',
      header: t('procurement.columns.number'),
      cell: (row) => (
        <Link to={detailPath(row.id)} className="text-brand font-medium" dir="ltr">
          {row.receiptNumber || row.documentNumber || t('common.notSetDash')}
        </Link>
      ),
    },
    {
      id: 'type',
      header: t('procurement.fields.expenseType'),
      cell: (row) => row.categoryName || row.categoryCode,
    },
    {
      id: 'vehicle',
      header: t('procurement.fields.vehicle'),
      cell: (row) => row.vehiclePlate || t('common.notSetDash'),
    },
    {
      id: 'supplier',
      header: t('procurement.fields.supplier'),
      cell: (row) => row.vendorName || t('common.notSetDash'),
    },
    {
      id: 'total',
      header: t('procurement.columns.total'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <span dir="ltr">
          {row.currency} {row.totalAmount}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) =>
        row.status ? (
          <StatusBadge value={row.status} options={options.expenseStatusOptions} />
        ) : (
          t('common.notSetDash')
        ),
    },
    {
      id: 'payment',
      header: t('procurement.fields.paymentStatus'),
      className: 'whitespace-nowrap',
      cell: (row) =>
        row.paymentStatus ? (
          <StatusBadge value={row.paymentStatus} options={options.expensePaymentStatusOptions} />
        ) : (
          t('common.notSetDash')
        ),
    },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'text-end',
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Link
            to={detailPath(row.id)}
            className="text-muted hover:bg-control hover:text-brand inline-flex size-8 items-center justify-center rounded-lg"
            aria-label={t('procurement.actions.view')}
            title={t('procurement.actions.view')}
          >
            <EyeIcon className="size-4" />
          </Link>
          <button
            type="button"
            className="text-muted hover:bg-control hover:text-ink inline-flex size-8 cursor-pointer items-center justify-center rounded-lg"
            aria-label={t('procurement.actions.more')}
            aria-expanded={rowMenu?.id === row.id}
            aria-haspopup="menu"
            onClick={(event) => {
              event.stopPropagation()
              if (rowMenu?.id === row.id) {
                setRowMenu(null)
                return
              }
              const rect = event.currentTarget.getBoundingClientRect()
              setRowMenu({
                id: row.id,
                top: rect.bottom + 4,
                right: window.innerWidth - rect.right,
              })
            }}
          >
            <MoreHorizontalIcon className="size-4" />
          </button>
        </div>
      ),
    },
  ]

  async function save(body: ExpenseWriteBody, expenseId?: string) {
    if (expenseId) {
      await updateExpense({ id: expenseId, body }).unwrap()
      setNotice(t('procurement.expenses.updated'))
      return
    }
    await createExpense(body).unwrap()
    setNotice(t('procurement.expenses.saved'))
  }

  return (
    <>
      <PageHeader
        title={t('procurement.expenses.title')}
        description={t('procurement.expenses.description')}
        action={
          <button
            type="button"
            className="border-line bg-surface text-ink inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium"
          >
            <CalendarDaysIcon className="text-brand size-4" />
            {monthLabel}
          </button>
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <ExpenseStatCards
        isLoading={totalQuery.isLoading}
        stats={{
          total: totalQuery.data?.total ?? 0,
          paid: paidCount,
          pending: pendingCount,
        }}
      />

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('procurement.search.expenses')}
              placeholder={t('procurement.search.expenses')}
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
                  `expenses-${todayDateInput()}.csv`,
                )
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('procurement.actions.export')}
            </Button>
            {canCreate ? (
              <Button type="button" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" />
                {t('procurement.expenses.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('procurement.fields.expenseType')}
            value={categoryCode}
            onChange={onFilter(setCategoryCode)}
            options={categoryOptions}
          />
          <FilterDropdown
            aria-label={t('procurement.fields.supplier')}
            value={vendorId}
            onChange={onVendorFilter}
            options={vendorFilterOptions}
          />
          {branches.allowed ? (
            <FilterDropdown
              aria-label={t('procurement.fields.branch')}
              value={branchId}
              onChange={onFilter(setBranchId)}
              options={[
                { value: '', label: t('procurement.expenses.filters.allBranches') },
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
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('procurement.expenses.empty')}
        emptyDescription={
          hasFilters
            ? t('procurement.expenses.emptyFiltered')
            : t('procurement.expenses.emptyDescription')
        }
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div
              className={cn(
                'border-line bg-surface shadow-card h-[min(28rem,55svh)] min-w-0 overflow-auto rounded-2xl border',
              )}
              onClick={() => rowMenu && setRowMenu(null)}
            >
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination
              data={data}
              page={page}
              onPageChange={setPage}
              disabled={query.isFetching}
            />
          </div>
        )}
      </QueryState>

      <ExpenseFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (body) => {
          await save(body)
          setCreating(false)
        }}
      />

      {editId && editQuery.data ? (
        <ExpenseFormDialog
          key={editId}
          open
          expense={editQuery.data}
          onClose={() => setEditId(null)}
          onSubmit={async (body) => {
            await save(body, editId)
            setEditId(null)
          }}
        />
      ) : null}

      <DeleteExpenseDialog
        open={Boolean(deleteTarget)}
        expenseId={deleteTarget?.id ?? ''}
        expenseLabel={
          deleteTarget?.documentNumber ??
          deleteTarget?.receiptNumber ??
          deleteTarget?.description ??
          ''
        }
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => setNotice(t('procurement.expenses.deleted'))}
      />

      {rowMenu && menuRow
        ? createPortal(
            <div
              ref={rowMenuRef}
              className="border-line bg-surface fixed z-[var(--z-dropdown)] min-w-44 overflow-hidden rounded-xl border py-1.5 shadow-md"
              style={{ top: rowMenu.top, right: rowMenu.right }}
              role="menu"
              onClick={(event) => event.stopPropagation()}
            >
              <Link
                to={detailPath(menuRow.id)}
                className="text-ink hover:bg-control flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                onClick={() => setRowMenu(null)}
              >
                <EyeIcon className="text-muted size-4 shrink-0" />
                {t('procurement.actions.view')}
              </Link>
              {canUpdate && (menuRow.status === 'draft' || menuRow.status === 'rejected' || !menuRow.status) ? (
                <button
                  type="button"
                  className="text-ink hover:bg-control flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                  onClick={() => {
                    setRowMenu(null)
                    setEditId(menuRow.id)
                  }}
                >
                  <PencilIcon className="text-muted size-4 shrink-0" />
                  {t('common.edit')}
                </button>
              ) : null}
              {canDelete ? (
                <button
                  type="button"
                  className="text-danger hover:bg-control flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                  onClick={() => {
                    setRowMenu(null)
                    setDeleteTarget(menuRow)
                  }}
                >
                  <TrashIcon className="size-4 shrink-0" />
                  {t('common.delete')}
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
