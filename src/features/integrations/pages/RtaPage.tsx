import { useMemo, useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Pagination } from '@/components/ui/Pagination'
import { IngestHint } from '@/features/integrations/components/IngestHint'
import { useGetRtaSnapshotsQuery } from '@/features/integrations/api/integrationsApi'
import type { RtaSnapshot } from '@/features/integrations/schemas/integrations.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 20

function cell(row: Record<string, unknown>, key: string) {
  const value = row[key]
  return value === undefined || value === null || value === '' ? '—' : String(value)
}

export function RtaPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('integrations.rta.title'))
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const query = useGetRtaSnapshotsQuery({ page, pageSize: PAGE_SIZE })
  const selected = useMemo(() => {
    const items = query.data?.items ?? []
    return items.find((item) => item.id === selectedId) ?? items[0]
  }, [query.data, selectedId])

  const historyColumns: DataTableColumn<RtaSnapshot>[] = [
    { id: 'organization', header: t('integrations.organizationId'), cell: (row) => <span dir="ltr">{row.organizationId}</span> },
    { id: 'file', header: t('integrations.rta.trafficFile'), cell: (row) => <span dir="ltr">{row.traffic_file_no}</span> },
    { id: 'tickets', header: t('integrations.rta.totalTickets'), cell: (row) => String(row.total_tickets) },
    { id: 'amount', header: t('integrations.rta.totalAmount'), cell: (row) => <span dir="ltr">{row.total_amount}</span> },
    { id: 'saved', header: t('integrations.savedAt'), cell: (row) => <span dir="ltr">{row.created_at}</span> },
  ]

  const fineColumns = [
    'plate_number',
    'plate_category',
    'plate_code',
    'license_number',
    'license_from',
    'ticket_number',
    'ticket_date',
    'ticket_time',
    'fines_source',
    'ticket_fee',
    'ticket_status',
  ]

  return (
    <>
      <PageHeader title={t('integrations.rta.title')} description={t('integrations.rta.description')} />
      <IngestHint path="/rta" />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('integrations.rta.empty')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-4">
            {selected ? (
              <section className="grid gap-3">
                <div className="grid gap-3 md:grid-cols-4">
                  <Summary label={t('integrations.organizationId')} value={selected.organizationId} />
                  <Summary label={t('integrations.rta.trafficFile')} value={selected.traffic_file_no} />
                  <Summary label={t('integrations.rta.totalTickets')} value={String(selected.total_tickets)} />
                  <Summary label={t('integrations.rta.totalAmount')} value={selected.total_amount} />
                </div>
                <h2 className="text-ink text-base font-semibold">{t('integrations.rta.fines')}</h2>
                {selected.fines.length === 0 ? (
                  <p className="text-muted text-sm">—</p>
                ) : (
                  <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr>
                          {fineColumns.map((column) => (
                            <th key={column} className="text-muted px-3 py-2 text-start font-medium">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selected.fines.map((row, index) => (
                          <tr key={index} className="border-line border-t">
                            {fineColumns.map((column) => (
                              <td key={column} className="px-3 py-2" dir="ltr">
                                {cell(row, column)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ) : null}
            <h2 className="text-ink text-base font-semibold">{t('integrations.history')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={historyColumns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <div className="flex flex-wrap gap-2">
              {data.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="text-brand text-sm"
                  onClick={() => setSelectedId(item.id)}
                >
                  {item.traffic_file_no} · {item.created_at}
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
