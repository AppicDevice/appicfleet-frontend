import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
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
  ExpenseIcon,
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
  useCreateVendorMutation,
  useGetVendorQuery,
  useGetVendorsQuery,
  useUpdateVendorMutation,
} from '@/features/procurement/api/procurementApi'
import { DeleteVendorDialog } from '@/features/procurement/components/DeleteVendorDialog'
import { VendorFormDialog } from '@/features/procurement/components/VendorFormDialog'
import { VendorStatCards } from '@/features/procurement/components/VendorStatCards'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { Vendor, VendorWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'
import { todayDateInput } from '@/utils/dates'

const PAGE_SIZE = 20

type RowMenuState = {
  id: string
  top: number
  right: number
}

function exportCsv(rows: readonly Vendor[], filename: string) {
  const header = ['#', 'Code', 'Name', 'Phone', 'Email', 'TRN', 'VAT', 'Status', 'License expiry']
  const lines = rows.map((row, index) =>
    [
      index + 1,
      row.vendorCode,
      row.name,
      row.phone ?? '',
      row.email ?? '',
      row.taxRegistration ?? '',
      row.isVatRegistered ? 'Yes' : 'No',
      row.status,
      row.licenseExpiresOn?.slice(0, 10) ?? '',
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

export function VendorsPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('procurement.vendors.title'))
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useProcurementOptions()
  const branches = useBranchOptions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const [branchId, setBranchId] = useState('')
  const [creating, setCreating] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Vendor | null>(null)
  const [rowMenu, setRowMenu] = useState<RowMenuState | null>(null)
  const rowMenuRef = useRef<HTMLDivElement | null>(null)
  const [notice, setNotice] = useState<string>()
  const [createVendor] = useCreateVendorMutation()
  const [updateVendor] = useUpdateVendorMutation()

  const canCreate = can(PERMISSIONS.vendorCreate) || hasAnyRole(roles, procurementDirectoryRoles)
  const canUpdate = can(PERMISSIONS.vendorEdit) || hasAnyRole(roles, procurementDirectoryRoles)
  const canDelete =
    can(PERMISSIONS.vendorDelete) ||
    can(PERMISSIONS.vendorDisable) ||
    hasAnyRole(roles, procurementDirectoryRoles)
  const hasFilters = Boolean(search || status || branchId)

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
    status: status || undefined,
    branchId: branchId || undefined,
  }

  const query = useGetVendorsQuery({
    page,
    pageSize: PAGE_SIZE,
    ...listFilters,
    sort: 'createdAt',
    order: 'desc',
  })
  const totalQuery = useGetVendorsQuery({ page: 1, pageSize: 1 })
  const activeQuery = useGetVendorsQuery({ page: 1, pageSize: 1, status: 'active' })
  const inactiveQuery = useGetVendorsQuery({ page: 1, pageSize: 1, status: 'inactive' })
  const editQuery = useGetVendorQuery(editId ?? '', {
    skip: !editId,
    refetchOnMountOrArgChange: true,
  })

  const menuRow = useMemo(
    () => query.data?.items.find((item) => item.id === rowMenu?.id) ?? null,
    [query.data?.items, rowMenu?.id],
  )

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }

  const detailPath = (id: string) => `${appConfig.routes.vendors}/${encodeURIComponent(id)}`

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date())
  }, [locale])

  const columns: DataTableColumn<Vendor>[] = [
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
      id: 'code',
      header: t('common.code'),
      cell: (row) => (
        <Link to={detailPath(row.id)} className="text-brand font-medium" dir="ltr">
          {row.vendorCode}
        </Link>
      ),
    },
    { id: 'name', header: t('common.name'), cell: (row) => row.name },
    {
      id: 'phone',
      header: t('common.phone'),
      cell: (row) =>
        row.phone ? (
          <span dir="ltr">{row.phone}</span>
        ) : (
          t('common.notSetDash')
        ),
    },
    {
      id: 'trn',
      header: t('procurement.fields.trn'),
      cell: (row) =>
        row.taxRegistration ? (
          <span dir="ltr">{row.taxRegistration}</span>
        ) : (
          t('common.notSetDash')
        ),
    },
    {
      id: 'vat',
      header: t('procurement.fields.vatRegisteredShort'),
      cell: (row) => (row.isVatRegistered ? t('common.yes') : t('common.no')),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) => <StatusBadge value={row.status} options={options.vendorStatusOptions} />,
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

  async function save(body: VendorWriteBody, vendorId?: string) {
    if (vendorId) {
      await updateVendor({ id: vendorId, body }).unwrap()
      setNotice(t('procurement.vendors.updated'))
      return
    }
    await createVendor(body).unwrap()
    setNotice(t('procurement.vendors.saved'))
  }

  return (
    <>
      <PageHeader
        title={t('procurement.vendors.title')}
        description={t('procurement.vendors.description')}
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

      <VendorStatCards
        isLoading={totalQuery.isLoading || activeQuery.isLoading || inactiveQuery.isLoading}
        stats={{
          total: totalQuery.data?.total ?? 0,
          active: activeQuery.data?.total ?? 0,
          inactive: inactiveQuery.data?.total ?? 0,
        }}
      />

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('procurement.search.vendors')}
              placeholder={t('procurement.search.vendors')}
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
                  `suppliers-${todayDateInput()}.csv`,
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
                {t('procurement.vendors.create')}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-3">
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[
              { value: '', label: t('procurement.vendors.filters.allStatuses') },
              ...options.vendorStatusOptions,
            ]}
          />
          {branches.allowed ? (
            <FilterDropdown
              aria-label={t('procurement.fields.branch')}
              value={branchId}
              onChange={onFilter(setBranchId)}
              options={[
                { value: '', label: t('procurement.vendors.filters.allBranches') },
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
        emptyTitle={t('procurement.vendors.empty')}
        emptyDescription={
          hasFilters
            ? t('procurement.vendors.emptyFiltered')
            : t('procurement.vendors.emptyDescription')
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
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      <VendorFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (body) => {
          await save(body)
          setCreating(false)
        }}
      />

      {editId && editQuery.data ? (
        <VendorFormDialog
          key={editId}
          open
          vendor={editQuery.data}
          onClose={() => setEditId(null)}
          onSubmit={async (body) => {
            await save(body, editId)
            setEditId(null)
          }}
        />
      ) : null}

      <DeleteVendorDialog
        open={Boolean(deleteTarget)}
        vendorId={deleteTarget?.id ?? ''}
        vendorName={deleteTarget?.name ?? ''}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => setNotice(t('procurement.vendors.deleted'))}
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
              <Link
                to={`${appConfig.routes.expenses}?vendorId=${encodeURIComponent(menuRow.id)}`}
                className="text-ink hover:bg-control flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                onClick={() => setRowMenu(null)}
              >
                <ExpenseIcon className="text-muted size-4 shrink-0" />
                {t('procurement.actions.viewExpenses')}
              </Link>
              {canUpdate ? (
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
