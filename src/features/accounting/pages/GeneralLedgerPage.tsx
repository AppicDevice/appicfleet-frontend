import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingState } from '@/components/feedback/LoadingState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { appConfig } from '@/config/app.config'
import { useGetAccountTreeQuery, useGetLedgerQuery } from '@/features/accounting/api/accountingApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 50

function startOfDay(value: string) {
  return value ? `${value}T00:00:00.000Z` : undefined
}

function endOfDay(value: string) {
  return value ? `${value}T23:59:59.999Z` : undefined
}

export function GeneralLedgerPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.ledger.title'))
  const accountsQuery = useGetAccountTreeQuery()
  const { page, setPage } = useSearchPagination()
  const [searchParams] = useSearchParams()
  const [accountId, setAccountId] = useState(searchParams.get('accountId') ?? '')
  const [from, setFrom] = useState(searchParams.get('from') ?? '')
  const [to, setTo] = useState(searchParams.get('to') ?? '')
  useEffect(() => {
    const next = searchParams.get('accountId')
    if (next) setAccountId(next)
    const nextFrom = searchParams.get('from')
    const nextTo = searchParams.get('to')
    if (nextFrom) setFrom(nextFrom)
    if (nextTo) setTo(nextTo)
  }, [searchParams])
  const [customerId, setCustomerId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [sourceType, setSourceType] = useState('')
  const query = useGetLedgerQuery(
    {
      accountId,
      page,
      pageSize: PAGE_SIZE,
      from: startOfDay(from),
      to: endOfDay(to),
      customerId: customerId.trim() || undefined,
      branchId: branchId.trim() || undefined,
      sourceType: sourceType || undefined,
    },
    { skip: !accountId },
  )

  type Row = NonNullable<typeof query.data>['items'][number]
  const columns: DataTableColumn<Row>[] = [
    { id: 'date', header: t('accounting.fields.accountingDate'), cell: (row) => <span dir="ltr">{row.accountingDate ?? '—'}</span> },
    {
      id: 'journal',
      header: t('accounting.fields.journalNumber'),
      cell: (row) =>
        row.journalId ? (
          <Link to={`${appConfig.routes.accountingJournals}/${row.journalId}`} className="text-brand" dir="ltr">
            {row.journalNumber ?? row.journalId}
          </Link>
        ) : (
          <span dir="ltr">{row.journalNumber ?? '—'}</span>
        ),
    },
    { id: 'reference', header: t('accounting.fields.reference'), cell: (row) => <span dir="ltr">{row.reference ?? '—'}</span> },
    { id: 'description', header: t('accounting.fields.description'), cell: (row) => row.description ?? '—' },
    { id: 'debit', header: t('accounting.fields.debit'), cell: (row) => <span dir="ltr">{row.debit}</span> },
    { id: 'credit', header: t('accounting.fields.credit'), cell: (row) => <span dir="ltr">{row.credit}</span> },
    { id: 'balance', header: t('accounting.fields.runningBalance'), cell: (row) => <span dir="ltr">{row.runningBalance}</span> },
  ]

  return (
    <>
      <PageHeader
        title={t('accounting.ledger.title')}
        description={t('accounting.ledger.description')}
      />
      {accountsQuery.isLoading && !accountsQuery.data ? (
        <LoadingState />
      ) : accountsQuery.error && !accountsQuery.data ? (
        <ErrorState error={accountsQuery.error} onRetry={accountsQuery.refetch} />
      ) : (
        <div className="mb-4 grid min-w-0 gap-3 md:grid-cols-3">
          <Select
            label={t('accounting.fields.account')}
            value={accountId}
            onChange={(e) => { setAccountId(e.target.value); setPage(1) }}
            options={[
              { value: '', label: t('common.none') },
              ...(accountsQuery.data ?? []).map((row) => ({ value: row.id, label: `${row.code} — ${row.name}` })),
            ]}
          />
          <Input label={t('accounting.fields.from')} type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} />
          <Input label={t('accounting.fields.to')} type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} />
          <Input label={t('accounting.fields.customerId')} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setPage(1) }} />
          <Input label={t('accounting.fields.branchId')} value={branchId} onChange={(e) => { setBranchId(e.target.value); setPage(1) }} />
          <Select
            label={t('accounting.fields.sourceType')}
            value={sourceType}
            onChange={(e) => { setSourceType(e.target.value); setPage(1) }}
            options={[
              { value: '', label: t('common.all') },
              { value: 'INVOICE', label: t('accounting.sourceTypes.invoice') },
              { value: 'PAYMENT', label: t('accounting.sourceTypes.payment') },
              { value: 'REVERSAL', label: t('accounting.sourceTypes.reversal') },
            ]}
          />
        </div>
      )}
      {!accountId && accountsQuery.data ? <p className="text-muted text-sm">{t('accounting.ledger.selectAccount')}</p> : null}
      {accountsQuery.data && accountsQuery.data.length === 0 ? (
        <p className="text-muted text-sm">{t('accounting.accounts.empty')}</p>
      ) : null}
      {accountId ? (
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(d) => !Array.isArray(d.items) || d.items.length === 0}
          emptyTitle={t('accounting.ledger.empty')}
        >
          {(data) => (
            <div className="grid min-w-0 gap-3">
              <p className="text-sm" dir="ltr">{data.account.code} — {data.account.name}</p>
              <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
              </div>
              <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
            </div>
          )}
        </QueryState>
      ) : null}
    </>
  )
}
