import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { KpiCard } from '@/features/reports/components/KpiCard'
import { useGetInvestorFinancialQuery } from '@/features/investor-portal/api/investorPortalApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

export function InvestorFinancialPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('investorPortal.financial.title'))
  const query = useGetInvestorFinancialQuery({ preset: 'this_month' })

  return (
    <>
      <PageHeader
        title={t('investorPortal.financial.title')}
        description={t('investorPortal.financial.description')}
      />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={() => false}
        emptyTitle={t('investorPortal.emptyTitle')}
        emptyDescription={t('investorPortal.emptyDescription')}
      >
        {(data) => (
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <KpiCard
                label={t('investorPortal.kpis.revenue')}
                value={data.revenue ?? '—'}
                hint={data.currency ?? undefined}
              />
              <KpiCard
                label={t('investorPortal.financial.payments')}
                value={data.payments ?? '—'}
              />
              <KpiCard
                label={t('investorPortal.financial.receivables')}
                value={data.outstandingReceivables ?? '—'}
              />
            </div>
            {data.statement ? (
              <div className="grid gap-3">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <KpiCard label={t('investorPortal.financial.rentalIncome')} value={data.statement.totals.rentalIncome} />
                  <KpiCard
                    label={t('investorPortal.financial.eligibleExpenses')}
                    value={data.statement.totals.eligibleExpenses}
                  />
                  <KpiCard
                    label={t('investorPortal.financial.agreedDeductions')}
                    value={data.statement.totals.agreedDeductions}
                  />
                  <KpiCard label={t('investorPortal.financial.profitShare')} value={data.statement.totals.profitShare} />
                  <KpiCard
                    label={t('investorPortal.financial.previousSettlements')}
                    value={data.statement.totals.previousSettlements}
                  />
                  <KpiCard
                    label={t('investorPortal.financial.currentPayable')}
                    value={data.statement.totals.currentPayable}
                  />
                </div>
                <p className="text-sm">
                  {t('investorPortal.financial.paymentStatus')}: {data.statement.totals.paymentStatus}
                </p>
                <ul className="border-line bg-surface divide-line divide-y rounded-lg border">
                  {data.statement.settlements.map((row) => (
                    <li key={row.id} className="px-4 py-3 text-sm">
                      {row.settlementNumber} · {t('investorPortal.financial.profitShare')}: {row.profitShare} ·{' '}
                      {t('investorPortal.financial.currentPayable')}: {row.currentPayable} · {row.paymentStatus}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {data.note ? <p className="text-muted text-sm">{data.note}</p> : null}
          </div>
        )}
      </QueryState>
    </>
  )
}
