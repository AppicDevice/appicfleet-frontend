import { useMemo, useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Pagination } from '@/components/ui/Pagination'
import { IngestHint } from '@/features/integrations/components/IngestHint'
import { useGetSalikSnapshotsQuery } from '@/features/integrations/api/integrationsApi'
import type { SalikSnapshot } from '@/features/integrations/schemas/integrations.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 20

function cell(row: Record<string, unknown>, key: string) {
  const value = row[key]
  return value === undefined || value === null || value === '' ? '—' : String(value)
}

export function SalikPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('integrations.salik.title'))
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const query = useGetSalikSnapshotsQuery({ page, pageSize: PAGE_SIZE })
  const selected = useMemo(() => {
    const items = query.data?.items ?? []
    return items.find((item) => item.id === selectedId) ?? items[0]
  }, [query.data, selectedId])

  const historyColumns: DataTableColumn<SalikSnapshot>[] = [
    { id: 'account', header: t('integrations.salik.accountName'), cell: (row) => row.account_name },
    { id: 'organization', header: t('integrations.organizationId'), cell: (row) => <span dir="ltr">{row.organizationId}</span> },
    { id: 'balance', header: t('integrations.salik.balance'), cell: (row) => <span dir="ltr">{row.available_balance}</span> },
    { id: 'updated', header: t('integrations.salik.lastUpdated'), cell: (row) => <span dir="ltr">{row.last_updated}</span> },
    { id: 'saved', header: t('integrations.savedAt'), cell: (row) => <span dir="ltr">{row.created_at}</span> },
  ]

  return (
    <>
      <PageHeader title={t('integrations.salik.title')} description={t('integrations.salik.description')} />
      <IngestHint path="/salik" />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('integrations.salik.empty')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-4">
            {selected ? (
              <section className="grid gap-3">
                <div className="grid gap-3 md:grid-cols-4">
                  <Summary label={t('integrations.salik.accountName')} value={selected.account_name} />
                  <Summary label={t('integrations.organizationId')} value={selected.organizationId} />
                  <Summary label={t('integrations.salik.balance')} value={selected.available_balance} />
                  <Summary label={t('integrations.salik.pendingParking')} value={selected.parking_pending_amount} />
                </div>
                <p className="text-muted text-sm">
                  {t('integrations.salik.lastUpdated')}: <span dir="ltr">{selected.last_updated}</span>
                </p>
                <h2 className="text-ink text-base font-semibold">{t('integrations.salik.tollTrips')}</h2>
                <RecordTable
                  rows={selected.toll_trips}
                  columns={['Trip Date', 'Trip Time', 'Plate', 'Toll Gate', 'Direction', 'Amount (AED)']}
                />
                <h2 className="text-ink text-base font-semibold">{t('integrations.salik.parking')}</h2>
                <RecordTable
                  rows={selected.parking}
                  columns={[
                    'Date',
                    'Duration',
                    'Plate',
                    'Location',
                    'Parking Zone',
                    'Amount (AED)',
                    'Tag Number',
                    'Pending Amount (AED)',
                  ]}
                />
              </section>
            ) : null}
            <h2 className="text-ink text-base font-semibold">{t('integrations.history')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable
                columns={historyColumns}
                rows={data.items}
                rowKey={(row) => row.id}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {data.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="text-brand text-sm"
                  onClick={() => setSelectedId(item.id)}
                >
                  {item.account_name} · {item.created_at}
                </button>
              ))}
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>
    </>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line bg-surface rounded-lg border p-3">
      <p className="text-muted text-xs">{label}</p>
      <p className="text-ink mt-1 font-medium" dir="ltr">
        {value}
      </p>
    </div>
  )
}

function RecordTable({ rows, columns }: { rows: Record<string, unknown>[]; columns: string[] }) {
  if (rows.length === 0) return <p className="text-muted text-sm">—</p>
  return (
    <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
      <table className="min-w-full text-sm">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} className="text-muted px-3 py-2 text-start font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-line border-t">
              {columns.map((column) => (
                <td key={column} className="px-3 py-2" dir="ltr">
                  {cell(row, column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
