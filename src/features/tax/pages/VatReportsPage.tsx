import { useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { useGetTaxCodeMismatchesQuery, useGetTaxPeriodsQuery, useGetVatReportQuery } from '@/features/tax/api/taxApi'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { formatOperationalCalendarDate, operationalTimeZone } from '@/features/bookings/utils/operationalTime'

export function VatReportsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('tax.reports.title'))
  const legalEntities = useLegalEntityOptions()
  const [legalEntityId, setLegalEntityId] = useState('')
  const [taxPeriodId, setTaxPeriodId] = useState('')
  const periodsQuery = useGetTaxPeriodsQuery({ legalEntityId }, { skip: !legalEntityId })
  const query = useGetVatReportQuery({ legalEntityId, taxPeriodId: taxPeriodId || undefined }, { skip: !legalEntityId })
  const mismatchQuery = useGetTaxCodeMismatchesQuery({ legalEntityId }, { skip: !legalEntityId })

  type Row = { taxCode: string; taxTreatment: string; sourceType: string; taxableAmount: string; taxAmount: string; grossAmount: string; count: number }
  const columns: DataTableColumn<Row>[] = [
    { id: 'code', header: t('tax.fields.taxCode'), cell: (row) => <span dir="ltr">{row.taxCode}</span> },
    { id: 'treatment', header: t('tax.fields.treatment'), cell: (row) => row.taxTreatment },
    { id: 'source', header: t('tax.fields.source'), cell: (row) => row.sourceType },
    { id: 'taxable', header: t('tax.fields.taxable'), cell: (row) => <span dir="ltr">{String(row.taxableAmount)}</span> },
    { id: 'vat', header: t('tax.fields.vat'), cell: (row) => <span dir="ltr">{String(row.taxAmount)}</span> },
    { id: 'gross', header: t('tax.fields.gross'), cell: (row) => <span dir="ltr">{String(row.grossAmount)}</span> },
    { id: 'count', header: t('tax.fields.count'), cell: (row) => String(row.count) },
  ]

  type MismatchRow = {
    documentType: string
    documentNumber?: string
    documentDate: string
    invoiceTaxCode: string
    registerTaxCode?: string
    issue: string
  }
  const mismatchColumns: DataTableColumn<MismatchRow>[] = [
    { id: 'doc', header: t('tax.fields.documentNumber'), cell: (row) => <span dir="ltr">{row.documentNumber ?? '—'}</span> },
    { id: 'type', header: t('tax.fields.source'), cell: (row) => row.documentType },
    { id: 'date', header: t('tax.fields.date'), cell: (row) => <span dir="ltr">{formatOperationalCalendarDate(row.documentDate, operationalTimeZone(undefined, legalEntities.timezoneById.get(legalEntityId)))}</span> },
    { id: 'invoiceCode', header: t('tax.reports.invoiceTaxCode'), cell: (row) => <span dir="ltr">{row.invoiceTaxCode}</span> },
    { id: 'registerCode', header: t('tax.reports.registerTaxCode'), cell: (row) => <span dir="ltr">{row.registerTaxCode ?? '—'}</span> },
    { id: 'issue', header: t('tax.reports.issue'), cell: (row) => row.issue },
  ]

  return (
    <>
      <PageHeader title={t('tax.reports.title')} description={t('tax.reports.description')} />
      <div className="grid gap-3 md:grid-cols-2">
        <Select label={t('tax.fields.legalEntity')} value={legalEntityId} onChange={(e) => { setLegalEntityId(e.target.value); setTaxPeriodId('') }} options={[{ value: '', label: t('common.none') }, ...legalEntities.options]} />
        <Select
          label={t('tax.fields.taxPeriod')}
          value={taxPeriodId}
          onChange={(e) => setTaxPeriodId(e.target.value)}
          options={[{ value: '', label: t('common.all') }, ...(periodsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))]}
        />
      </div>
      {legalEntityId ? (
        <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => d.rows.length === 0} emptyTitle={t('tax.reports.empty')}>
          {(data) => (
            <div className="space-y-3">
              <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                <DataTable columns={columns} rows={data.rows as unknown as Row[]} rowKey={(row, i) => `${row.taxCode}-${row.sourceType}-${i}`} />
              </div>
              {data.note ? <p className="text-muted text-sm">{data.note}</p> : null}
            </div>
          )}
        </QueryState>
      ) : (
        <p className="text-muted text-sm">{t('tax.reports.selectEntity')}</p>
      )}
      {legalEntityId ? (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold">{t('tax.reports.mismatchesTitle')}</h2>
          <p className="text-muted text-sm">{t('tax.reports.mismatchesDescription')}</p>
          <QueryState
            data={mismatchQuery.data}
            isLoading={mismatchQuery.isLoading}
            error={mismatchQuery.error}
            onRetry={mismatchQuery.refetch}
            isEmpty={(d) => d.items.length === 0}
            emptyTitle={t('tax.reports.mismatchesEmpty')}
          >
            {(data) => (
              <div className="space-y-3">
                <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                  <DataTable
                    columns={mismatchColumns}
                    rows={data.items}
                    rowKey={(row, i) => `${row.documentType}-${row.documentNumber ?? i}-${i}`}
                  />
                </div>
                {data.note ? <p className="text-muted text-sm">{data.note}</p> : null}
              </div>
            )}
          </QueryState>
        </section>
      ) : null}
    </>
  )
}
