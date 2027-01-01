import { useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { useGetAccountingReconciliationQuery } from '@/features/accounting/api/accountingApi'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

export function AccountingReconciliationPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.reconciliation.title'))
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const query = useGetAccountingReconciliationQuery(
    { legalEntityId, organizationId: organizationScope.organizationId },
    { skip: !legalEntityId },
  )

  type Row = NonNullable<typeof query.data>['checks'][number]
  const columns: DataTableColumn<Row>[] = [
    { id: 'title', header: t('accounting.reconciliation.check'), cell: (row) => row.title },
    {
      id: 'register',
      header: t('accounting.reconciliation.register'),
      cell: (row) => <span dir="ltr">{row.registerBalance}</span>,
    },
    {
      id: 'ledger',
      header: t('accounting.reconciliation.ledger'),
      cell: (row) => <span dir="ltr">{row.ledgerBalance}</span>,
    },
    {
      id: 'difference',
      header: t('accounting.fields.difference'),
      cell: (row) => <span dir="ltr">{row.difference}</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
  ]

  return (
    <>
      <PageHeader
        title={t('accounting.reconciliation.title')}
        description={t('accounting.reconciliation.description')}
      />
      <Select
        label={t('accounting.fields.legalEntity')}
        value={legalEntityId}
        onChange={(event) => setLegalEntityId(event.target.value)}
        options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
      />
      {legalEntityId ? (
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(data) => data.checks.length === 0}
          emptyTitle={t('accounting.reconciliation.empty')}
        >
          {(data) => (
            <div className="grid gap-4">
              <p className="text-muted text-sm">
                {t('accounting.reconciliation.summary', {
                  matched: data.matchedCount,
                  variance: data.varianceCount,
                })}
              </p>
              <DataTable columns={columns} rows={data.checks} rowKey={(row) => row.code} />
            </div>
          )}
        </QueryState>
      ) : null}
    </>
  )
}
