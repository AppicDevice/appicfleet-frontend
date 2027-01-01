import { useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useCreateDepositMutation, useGetDepositsQuery } from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import type { Deposit } from '@/features/finance/schemas/finance.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const PAGE_SIZE = 20

export function DepositsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('finance.deposits.title'))
  const { can } = usePermissions()
  const options = useFinanceOptions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const query = useGetDepositsQuery({ page, pageSize: PAGE_SIZE, search: search || undefined })
  const [createDeposit, createState] = useCreateDepositMutation()
  const [customerId, setCustomerId] = useState('')
  const [contractId, setContractId] = useState('')
  const [amount, setAmount] = useState('500.00')
  const [error, setError] = useState<string>()

  const columns: DataTableColumn<Deposit>[] = [
    {
      id: 'number',
      header: t('finance.deposits.reference'),
      cell: (row) => (
        <Link to={`${appConfig.routes.deposits}/${row.id}`} className="text-brand font-medium" dir="ltr">
          {row.depositNumber}
        </Link>
      ),
    },
    { id: 'customer', header: t('finance.columns.customer'), cell: (row) => row.customerName ?? t('common.notSet') },
    {
      id: 'contract',
      header: t('finance.columns.contractId'),
      cell: (row) => <span dir="ltr">{row.contractNumber ?? row.contractId}</span>,
    },
    {
      id: 'received',
      header: t('finance.deposits.amountReceived'),
      cell: (row) => (
        <span dir="ltr">
          {row.currency} {row.amount}
        </span>
      ),
    },
    {
      id: 'heldAt',
      header: t('finance.deposits.dateReceived'),
      cell: (row) => <span dir="ltr">{row.heldAt.slice(0, 10)}</span>,
    },
    {
      id: 'refundable',
      header: t('finance.deposits.refundable'),
      cell: (row) => <span dir="ltr">{row.refundableAmount ?? row.remainingAmount}</span>,
    },
    {
      id: 'deductions',
      header: t('finance.deposits.deductions'),
      cell: (row) => <span dir="ltr">{row.deductions ?? row.appliedAmount}</span>,
    },
    {
      id: 'refund',
      header: t('finance.deposits.refundAmount'),
      cell: (row) => <span dir="ltr">{row.refundAmount ?? row.releasedAmount}</span>,
    },
    {
      id: 'liability',
      header: t('finance.deposits.outstandingLiability'),
      cell: (row) => <span dir="ltr">{row.outstandingLiability ?? row.remainingAmount}</span>,
    },
    {
      id: 'status',
      header: t('common.status'),
      cell: (row) => <StatusBadge value={row.status} options={options.depositStatusOptions} />,
    },
  ]

  async function onCreate() {
    setError(undefined)
    try {
      await createDeposit({ customerId, contractId, amount }).unwrap()
      setCustomerId('')
      setContractId('')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <>
      <PageHeader title={t('finance.deposits.title')} description={t('finance.deposits.description')} />
      {can(PERMISSIONS.depositCreate) ? (
        <div className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-4">
          <Input label={t('finance.fields.customer')} value={customerId} onChange={(e) => setCustomerId(e.target.value)} dir="ltr" />
          <Input label={t('finance.columns.contractId')} value={contractId} onChange={(e) => setContractId(e.target.value)} dir="ltr" />
          <Input label={t('finance.fields.amount')} value={amount} onChange={(e) => setAmount(e.target.value)} dir="ltr" />
          <Button type="button" disabled={createState.isLoading} onClick={() => void onCreate()}>
            {t('finance.deposits.create')}
          </Button>
        </div>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <SearchField
        value={searchInput}
        onChange={setSearchInput}
        label={t('finance.search.deposits')}
        placeholder={t('finance.search.deposits')}
      />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('finance.deposits.empty')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>
    </>
  )
}
