import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PERMISSIONS, contractDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Dropdown } from '@/components/ui/Dropdown'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import {
  DownloadIcon,
  EyeIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
} from '@/components/ui/icons'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { partsInZone } from '@/features/bookings/utils/zonedTime'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import {
  useCreateContractMutation,
  useGetContractQuery,
  useGetContractStatsQuery,
  useGetContractsQuery,
  useUpdateContractMutation,
} from '@/features/contracts/api/contractsApi'
import { ContractAiAssistantDialog } from '@/features/contracts/components/ContractAiAssistantDialog'
import { ContractB2bFormDialog } from '@/features/contracts/components/ContractB2bFormDialog'
import { ContractFormDialog } from '@/features/contracts/components/ContractFormDialog'
import { ContractLpoFormDialog } from '@/features/contracts/components/ContractLpoFormDialog'
import { ContractNrcFormDialog } from '@/features/contracts/components/ContractNrcFormDialog'
import { ContractStatCards } from '@/features/contracts/components/ContractStatCards'
import { DeleteContractDialog } from '@/features/contracts/components/DeleteContractDialog'
import { RestoreContractDialog } from '@/features/contracts/components/RestoreContractDialog'
import { useContractOptions } from '@/features/contracts/hooks/useContractOptions'
import {
  type Contract,
  type ContractStats,
  type ContractWriteBody,
} from '@/features/contracts/schemas/contract.schema'
import {
  isB2bFormContractType,
  isB2cFormContractType,
  isLeaseFormContractType,
  isLpoFormContractType,
  isNrcFormContractType,
  type LeaseFormContractType,
} from '@/features/contracts/utils/contractTypeGuards'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

const PAGE_SIZE = 20

type ListScope = 'active' | 'trash'

function exportCsv(
  rows: readonly Contract[],
  filename: string,
  branchNameOf: (branchId: string) => string,
  labelOfType: (type: string) => string,
  labelOfStatus: (status: string) => string,
) {
  const header = ['Contract', 'Customer', 'Type', 'Vehicle', 'Plate', 'Start', 'End', 'Status', 'Branch']
  const lines = rows.map((row) =>
    [
      row.contractNumber,
      row.customerName ?? '',
      labelOfType(row.type),
      row.vehicleName || '',
      row.currentPlate || '',
      row.startsAt,
      row.endsAt,
      labelOfStatus(row.status),
      branchNameOf(row.branchId),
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

export function ContractsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useDocumentTitle(t('contracts.title'))
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useContractOptions()
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [branchId, setBranchId] = useState('')
  const [plateInput, setPlateInput] = useState('')
  const plate = useDebouncedValue(plateInput, 300).trim()
  const [listScope, setListScope] = useState<ListScope>('active')
  const [creating, setCreating] = useState<LeaseFormContractType | 'lpo' | 'non_revenue' | null>(null)
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string
    number: string
    status: string
  } | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<{ id: string; number: string } | null>(null)
  const createTypeOptions = options.typeOptions.filter(
    (option) =>
      isLeaseFormContractType(option.value) ||
      isLpoFormContractType(option.value) ||
      isNrcFormContractType(option.value),
  )
  const [notice, setNotice] = useState<string>()
  const [createContract] = useCreateContractMutation()
  const [updateContract] = useUpdateContractMutation()
  const staff = hasAnyRole(roles, contractDirectoryRoles)
  const canUpdate = can(PERMISSIONS.contractUpdate) || staff
  const canActivate = can(PERMISSIONS.contractActivate)
  // Staff fallback matches update/create — sessions may predate contract.delete.
  const canDelete = can(PERMISSIONS.contractDelete) || staff
  const canCreate =
    (can(PERMISSIONS.contractCreate) || staff) && canActivate && listScope === 'active'
  const inTrash = listScope === 'trash'

  useEffect(() => {
    setPage(1)
  }, [plate, listScope, setPage])

  useEffect(() => {
    if (!menuId) return
    const close = () => setMenuId(null)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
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
  }, [menuId])

  const query = useGetContractsQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      status: status || undefined,
      type: type || undefined,
      branchId: branchId || undefined,
      plate: plate || undefined,
      deletedScope: listScope,
      organizationId: organizationScope.organizationId,
      sort: 'createdAt',
      order: 'desc',
    },
    { skip: organizationScope.needsOrganization },
  )
  const statsQuery = useGetContractStatsQuery(
    {
      search: search || undefined,
      type: type || undefined,
      branchId: branchId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization || inTrash },
  )
  const editQuery = useGetContractQuery(editId ?? '', {
    skip: !editId,
    refetchOnMountOrArgChange: true,
  })

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const onFilter = (apply: (value: string) => void) => (value: string) => {
    apply(value)
    setPage(1)
  }
  const detailPath = (id: string) => `${appConfig.routes.contracts}/${encodeURIComponent(id)}`
  const customerPath = (id: string) => `${appConfig.routes.customers}/${encodeURIComponent(id)}`
  const vehiclePath = (id: string) => `${appConfig.routes.vehicles}/${encodeURIComponent(id)}`
  const zoneFor = (id: string) => branches.items.find((branch) => branch.id === id)?.timezone || 'UTC'
  const hasFilters = Boolean(search || status || type || branchId || plate)

  const cellLink =
    'text-brand hover:text-brand-strong inline-block max-w-[8.5rem] truncate text-[11px] font-medium sm:max-w-[12rem] sm:text-xs md:max-w-[14rem] md:text-sm'
  const cellText =
    'inline-block max-w-[8.5rem] truncate text-[11px] sm:max-w-[12rem] sm:text-xs md:max-w-[14rem] md:text-sm'

  const dateTimeCell = (iso: string, zone: string) => {
    const parts = partsInZone(iso, zone)
    return (
      <span className="grid whitespace-nowrap leading-tight" dir="ltr">
        <span className="text-[11px] sm:text-xs md:text-sm">{parts.date || '—'}</span>
        <span className="text-muted text-[10px] sm:text-[11px]">{parts.time || ''}</span>
      </span>
    )
  }

  const columns: DataTableColumn<Contract>[] = [
    {
      id: 'number',
      header: t('contracts.columns.number'),
      className: 'whitespace-nowrap',
      cell: (row) => (
        <Link
          to={detailPath(row.id)}
          className={cellLink}
          dir="ltr"
          title={row.contractNumber}
        >
          {row.contractNumber}
        </Link>
      ),
    },
    {
      id: 'customer',
      header: t('contracts.columns.customer'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const name = row.customerName ?? t('common.notSet')
        return row.customerId ? (
          <Link to={customerPath(row.customerId)} className={cellLink} title={name}>
            {name}
          </Link>
        ) : (
          <span className={cellText} title={name}>
            {name}
          </span>
        )
      },
    },
    {
      id: 'type',
      header: t('contracts.columns.type'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const label = options.labelOf(options.typeOptions, row.type)
        return (
          <span className={cellText} title={label}>
            {label}
          </span>
        )
      },
    },
    {
      id: 'vehicle',
      header: t('contracts.columns.vehicle'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const label = row.vehicleName || t('contracts.form.openVehicle')
        return row.currentVehicleId ? (
          <Link to={vehiclePath(row.currentVehicleId)} className={cellLink} title={label}>
            {label}
          </Link>
        ) : (
          <span className={cellText} title={t('common.notSet')}>
            {t('common.notSet')}
          </span>
        )
      },
    },
    {
      id: 'plate',
      header: t('contracts.columns.plate'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const plateNumber = row.currentPlate || t('common.notSet')
        return row.currentVehicleId ? (
          <Link
            to={vehiclePath(row.currentVehicleId)}
            className={cellLink}
            dir="ltr"
            title={plateNumber}
          >
            {plateNumber}
          </Link>
        ) : (
          <span className={cellText} dir="ltr" title={plateNumber}>
            {plateNumber}
          </span>
        )
      },
    },
    {
      id: 'start',
      header: t('contracts.columns.start'),
      className: 'whitespace-nowrap',
      cell: (row) => dateTimeCell(row.startsAt, zoneFor(row.branchId)),
    },
    {
      id: 'end',
      header: t('contracts.columns.end'),
      className: 'whitespace-nowrap',
      cell: (row) => dateTimeCell(row.endsAt, zoneFor(row.branchId)),
    },
    {
      id: 'status',
      header: t('common.status'),
      className: 'whitespace-nowrap',
      cell: (row) => <StatusBadge value={row.status} options={options.statusOptions} />,
    },
    {
      id: 'branch',
      header: t('contracts.columns.branch'),
      className: 'whitespace-nowrap',
      cell: (row) => {
        const name = branches.nameById.get(row.branchId) ?? row.branchId
        return (
          <span className={cellText} title={name}>
            {name}
          </span>
        )
      },
    },
    {
      id: 'actions',
      header: t('common.actions'),
      className: 'w-28 text-end whitespace-nowrap',
      cell: (row) => {
        const canEditRow =
          !inTrash &&
          (isLeaseFormContractType(row.type) ||
            isLpoFormContractType(row.type) ||
            isNrcFormContractType(row.type)) &&
          ((row.status === 'draft' && canUpdate && canActivate) ||
            (row.status === 'active' && canUpdate))
        const canTrashRow = !inTrash && canDelete
        const canRestoreRow = inTrash && canDelete
        const showMenu = canEditRow || canTrashRow || canRestoreRow
        return (
          <div
            className="relative inline-flex items-center justify-end gap-1"
            ref={menuId === row.id ? menuRef : undefined}
          >
            <Link
              to={detailPath(row.id)}
              className="text-muted hover:bg-control hover:text-brand inline-flex size-8 items-center justify-center rounded-lg"
              aria-label={t('contracts.actions.view')}
              title={t('contracts.actions.view')}
            >
              <EyeIcon className="size-4" />
            </Link>
            {showMenu ? (
              <>
                <button
                  type="button"
                  className="text-muted hover:bg-control hover:text-ink inline-flex size-8 cursor-pointer items-center justify-center rounded-lg"
                  aria-label={t('contracts.actions.more')}
                  aria-expanded={menuId === row.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    setMenuId((current) => (current === row.id ? null : row.id))
                  }}
                >
                  <MoreHorizontalIcon className="size-4" />
                </button>
                {menuId === row.id ? (
                  <div
                    className="border-line bg-surface absolute end-0 top-full z-20 mt-1 min-w-44 overflow-hidden rounded-xl border py-1.5 shadow-md"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {canEditRow ? (
                      <button
                        type="button"
                        className="text-ink hover:bg-control flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                        onClick={() => {
                          setMenuId(null)
                          setEditId(row.id)
                        }}
                      >
                        <PencilIcon className="text-muted size-4 shrink-0" />
                        {t('contracts.actions.edit')}
                      </button>
                    ) : null}
                    {canTrashRow ? (
                      <button
                        type="button"
                        className="text-danger hover:bg-danger-soft flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                        onClick={() => {
                          setMenuId(null)
                          setDeleteTarget({
                            id: row.id,
                            number: row.contractNumber,
                            status: row.status,
                          })
                        }}
                      >
                        <TrashIcon className="size-4 shrink-0" />
                        {t('contracts.actions.delete')}
                      </button>
                    ) : null}
                    {canRestoreRow ? (
                      <button
                        type="button"
                        className="text-ink hover:bg-control flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-sm"
                        onClick={() => {
                          setMenuId(null)
                          setRestoreTarget({ id: row.id, number: row.contractNumber })
                        }}
                      >
                        {t('contracts.actions.restore')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        )
      },
    },
  ]

  async function save(body: ContractWriteBody, contractId?: string) {
    const saved = contractId
      ? await updateContract({ id: contractId, body }).unwrap()
      : await createContract(body).unwrap()
    setNotice(t('contracts.form.saved'))
    return saved
  }

  function switchScope(next: ListScope) {
    if (next === listScope) return
    setListScope(next)
    setMenuId(null)
    setEditId(null)
  }

  const listScopeToggle = (
    <div
      className="border-line bg-control inline-flex rounded-xl border p-1"
      role="tablist"
      aria-label={t('contracts.listScope.label')}
    >
      {(
        [
          ['active', t('contracts.listScope.active')],
          ['trash', t('contracts.listScope.trash')],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={listScope === id}
          className={buttonClassName({
            variant: listScope === id ? 'primary' : 'ghost',
            size: 'sm',
            className: listScope === id ? undefined : 'text-muted',
          })}
          onClick={() => switchScope(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <PageHeader
        title={t('contracts.title')}
        description={t('contracts.description')}
        action={listScopeToggle}
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {!inTrash ? (
        <QueryState
          data={statsQuery.data}
          isLoading={statsQuery.isLoading}
          isFetching={statsQuery.isFetching && !statsQuery.isLoading}
          error={statsQuery.error}
          onRetry={statsQuery.refetch}
          isEmpty={() => false}
          emptyTitle=""
        >
          {(stats: ContractStats) => <ContractStatCards stats={stats} />}
        </QueryState>
      ) : null}

      <div className="border-line bg-surface shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 w-full sm:max-w-sm sm:flex-1">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('contracts.searchLabel')}
              placeholder={t('contracts.searchPlaceholder')}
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
                  `contracts-${inTrash ? 'trash-' : ''}${new Date().toISOString().slice(0, 10)}.csv`,
                  (id) => branches.nameById.get(id) ?? id,
                  (value) => options.labelOf(options.typeOptions, value),
                  (value) => options.labelOf(options.statusOptions, value),
                )
              }
              disabled={!query.data?.items.length}
            >
              <DownloadIcon className="size-4" />
              {t('contracts.actions.export')}
            </Button>
            {canCreate ? (
              <>
                <Button type="button" variant="outline" onClick={() => setAiAssistantOpen(true)}>
                  <SparklesIcon className="size-4" />
                  {t('contracts.aiAssistant.open')}
                </Button>
                <Dropdown
                  showChevron={false}
                  options={createTypeOptions.map((option) => ({
                    label: option.label,
                    value: option.value,
                  }))}
                  onSelect={(value) => {
                    if (
                      isLeaseFormContractType(value) ||
                      isLpoFormContractType(value) ||
                      isNrcFormContractType(value)
                    ) {
                      setCreating(value)
                    }
                  }}
                >
                  <Button type="button">
                    <PlusIcon className="size-4" />
                    {t('contracts.add')}
                  </Button>
                </Dropdown>
              </>
            ) : null}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
          <FilterDropdown
            aria-label={t('contracts.columns.type')}
            value={type}
            onChange={onFilter(setType)}
            options={[{ value: '', label: t('contracts.filters.allTypes') }, ...options.typeOptions]}
          />
          <FilterDropdown
            aria-label={t('common.status')}
            value={status}
            onChange={onFilter(setStatus)}
            options={[{ value: '', label: t('contracts.filters.allStatuses') }, ...options.statusOptions]}
          />
          {branches.allowed ? (
            <FilterDropdown
              aria-label={t('contracts.columns.branch')}
              value={branchId}
              onChange={onFilter(setBranchId)}
              options={[
                { value: '', label: t('contracts.filters.allBranches') },
                ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          ) : null}
          <input
            value={plateInput}
            onChange={(event) => setPlateInput(event.target.value)}
            placeholder={t('contracts.filters.platePlaceholder')}
            aria-label={t('contracts.filters.plate')}
            dir="ltr"
            className="border-line bg-surface text-ink placeholder:text-muted focus-visible:border-brand focus-visible:ring-brand/25 h-10 w-full min-w-0 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
          />
        </div>
      </div>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={inTrash ? t('contracts.trash.emptyTitle') : t('contracts.emptyTitle')}
        emptyDescription={
          hasFilters
            ? t('contracts.emptyFiltered')
            : inTrash
              ? t('contracts.trash.emptyDescription')
              : t('contracts.emptyDescription')
        }
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div
              className={cn('border-line bg-surface shadow-card min-w-0 overflow-x-auto rounded-2xl border')}
            >
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      <ContractAiAssistantDialog
        open={aiAssistantOpen}
        onClose={() => setAiAssistantOpen(false)}
        onCreated={(contractId) => {
          setNotice(t('contracts.aiAssistant.created'))
          navigate(`${appConfig.routes.contracts}/${encodeURIComponent(contractId)}`)
        }}
      />

      {creating && isB2cFormContractType(creating) ? (
        <ContractFormDialog
          open
          initialType={creating}
          onClose={() => setCreating(null)}
          onSubmit={save}
        />
      ) : null}
      {creating && isB2bFormContractType(creating) ? (
        <ContractB2bFormDialog
          open
          initialType={creating}
          onClose={() => setCreating(null)}
          onSubmit={save}
        />
      ) : null}
      {creating && isLpoFormContractType(creating) ? (
        <ContractLpoFormDialog open onClose={() => setCreating(null)} onSubmit={save} />
      ) : null}
      {creating && isNrcFormContractType(creating) ? (
        <ContractNrcFormDialog open onClose={() => setCreating(null)} onSubmit={save} />
      ) : null}
      {editId ? (
        <div className="grid gap-3">
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={() => setEditId(null)}>
              {t('common.cancel')}
            </Button>
          </div>
          <QueryState
            data={editQuery.data}
            isLoading={editQuery.isLoading}
            isFetching={editQuery.isFetching && !editQuery.isLoading}
            error={editQuery.error}
            onRetry={editQuery.refetch}
            isEmpty={() => false}
            emptyTitle=""
          >
            {(contract) =>
              isB2cFormContractType(contract.type) ? (
                <ContractFormDialog
                  key={contract.id}
                  open
                  contract={contract}
                  onClose={() => setEditId(null)}
                  onSubmit={(body) => save(body, contract.id)}
                />
              ) : isB2bFormContractType(contract.type) ? (
                <ContractB2bFormDialog
                  key={contract.id}
                  open
                  contract={contract}
                  onClose={() => setEditId(null)}
                  onSubmit={(body) => save(body, contract.id)}
                />
              ) : isLpoFormContractType(contract.type) ? (
                <ContractLpoFormDialog
                  key={contract.id}
                  open
                  contract={contract}
                  onClose={() => setEditId(null)}
                  onSubmit={(body) => save(body, contract.id)}
                />
              ) : isNrcFormContractType(contract.type) ? (
                <ContractNrcFormDialog
                  key={contract.id}
                  open
                  contract={contract}
                  onClose={() => setEditId(null)}
                  onSubmit={(body) => save(body, contract.id)}
                />
              ) : (
                <Alert tone="info">{t('contracts.form.leaseOnlyModal')}</Alert>
              )
            }
          </QueryState>
        </div>
      ) : null}

      {deleteTarget ? (
        <DeleteContractDialog
          open
          contractId={deleteTarget.id}
          contractNumber={deleteTarget.number}
          status={deleteTarget.status}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => setNotice(t('contracts.delete.success'))}
        />
      ) : null}

      {restoreTarget ? (
        <RestoreContractDialog
          open
          contractId={restoreTarget.id}
          contractNumber={restoreTarget.number}
          onClose={() => setRestoreTarget(null)}
          onRestored={() => setNotice(t('contracts.restore.success'))}
        />
      ) : null}
    </>
  )
}
