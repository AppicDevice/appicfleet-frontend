import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useDepositActionMutation, useGetDepositQuery } from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function DepositDetailsPage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const { depositId = '' } = useParams()
  const options = useFinanceOptions()
  const query = useGetDepositQuery(depositId, { skip: !depositId })
  const [runAction, actionState] = useDepositActionMutation()
  const [applyAmount, setApplyAmount] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  const [releaseAmount, setReleaseAmount] = useState('')
  const [error, setError] = useState<string>()
  useDocumentTitle(query.data?.depositNumber ?? t('finance.deposits.title'))

  async function apply() {
    setError(undefined)
    try {
      await runAction({ id: depositId, action: 'apply', body: { amount: applyAmount, invoiceId } }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function release() {
    setError(undefined)
    try {
      await runAction({ id: depositId, action: 'release', body: { amount: releaseAmount } }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('finance.deposits.notFound')}
    >
      {(deposit) => (
        <div className="space-y-6">
          <PageHeader
            title={deposit.depositNumber}
            description={deposit.customerName}
            back={{
              to: appConfig.routes.deposits,
              label: t('common.backTo', { name: t('navigation.deposits') }),
            }}
          />
          <StatusBadge value={deposit.status} options={options.depositStatusOptions} />
          {deposit.liabilityKind === 'waiver' ? (
            <Alert tone="warning">{t('finance.deposits.waiverNotRefundable')}</Alert>
          ) : (
            <Alert tone="info">{t('finance.deposits.refundCapHint')}</Alert>
          )}
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <dl className="grid gap-2 md:grid-cols-3" dir="ltr">
            <div>
              <dt>{t('finance.columns.customer')}</dt>
              <dd>{deposit.customerName}</dd>
            </div>
            <div>
              <dt>{t('finance.columns.contractId')}</dt>
              <dd>{deposit.contractNumber ?? deposit.contractId}</dd>
            </div>
            <div>
              <dt>{t('finance.deposits.amountReceived')}</dt>
              <dd>
                {deposit.currency} {deposit.amount}
              </dd>
            </div>
            <div>
              <dt>{t('finance.deposits.dateReceived')}</dt>
              <dd>{deposit.heldAt.slice(0, 10)}</dd>
            </div>
            <div>
              <dt>{t('finance.deposits.deductions')}</dt>
              <dd>{deposit.deductions ?? deposit.appliedAmount}</dd>
            </div>
            <div>
              <dt>{t('finance.deposits.refundAmount')}</dt>
              <dd>{deposit.refundAmount ?? deposit.releasedAmount}</dd>
            </div>
            <div>
              <dt>{t('finance.deposits.outstandingLiability')}</dt>
              <dd>{deposit.outstandingLiability ?? deposit.remainingAmount}</dd>
            </div>
            <div>
              <dt>{t('finance.deposits.liabilityKind')}</dt>
              <dd>
                {deposit.liabilityKind === 'waiver'
                  ? t('finance.deposits.liabilityWaiver')
                  : t('finance.deposits.liabilitySecurity')}
              </dd>
            </div>
          </dl>
          {can(PERMISSIONS.depositApply) ? (
            <div className="grid gap-3 md:grid-cols-3">
              <Input label={t('finance.deposits.deductions')} value={applyAmount} onChange={(e) => setApplyAmount(e.target.value)} dir="ltr" />
              <Input label={t('finance.fields.invoice')} value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} dir="ltr" />
              <Button type="button" disabled={actionState.isLoading} onClick={() => void apply()}>
                {t('finance.deposits.apply')}
              </Button>
            </div>
          ) : null}
          {can(PERMISSIONS.depositRelease) ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Input label={t('finance.deposits.refundAmount')} value={releaseAmount} onChange={(e) => setReleaseAmount(e.target.value)} dir="ltr" />
              <Button type="button" disabled={actionState.isLoading} onClick={() => void release()}>
                {t('finance.deposits.release')}
              </Button>
            </div>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.accounting')}</h2>
            {deposit.accountingJournalId ? (
              <Link
                to={`${appConfig.routes.accountingJournals}/${deposit.accountingJournalId}`}
                className="text-brand text-sm font-medium"
                dir="ltr"
              >
                {t('finance.accountingLink.openJournal')}
              </Link>
            ) : (
              <p className="text-muted text-sm">{t('finance.accountingLink.notLinked')}</p>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.timeline')}</h2>
            <ul className="space-y-2">
              {deposit.events.map((event) => (
                <li key={event.id} className="text-sm">
                  <span dir="ltr">{event.createdAt}</span> — {event.kind} ({event.amount})
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </QueryState>
  )
}
