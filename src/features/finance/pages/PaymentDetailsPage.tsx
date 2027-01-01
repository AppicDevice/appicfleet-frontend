import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { PERMISSIONS, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetInvoicesQuery, useGetPaymentQuery, usePaymentActionMutation } from '@/features/finance/api/financeApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import { useReconciledFinancialAction } from '@/features/finance/hooks/useReconciledFinancialAction'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function PaymentDetailsPage() {
  const { t, tm } = useTranslation()
  const { paymentId = '' } = useParams()
  const options = useFinanceOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetPaymentQuery(paymentId, { skip: !paymentId })
  const organizationScope = useOrganizationScope()
  const invoices = useGetInvoicesQuery(
    {
      customerId: query.data?.customerId,
      status: 'posted',
      page: 1,
      pageSize: 50,
      organizationId: organizationScope.organizationId,
    },
    { skip: !query.data?.customerId || organizationScope.needsOrganization },
  )
  const [action, actionState] = usePaymentActionMutation()
  const posting = useReconciledFinancialAction({
    operationType: 'payment.complete',
    sourceId: paymentId,
    refetch: () => query.refetch(),
    isPosted: (status, document) => status === 'completed' && Boolean(document?.accountingJournalId),
  })
  const [invoiceId, setInvoiceId] = useState('')
  const [amount, setAmount] = useState('')
  const [allocateError, setAllocateError] = useState('')
  const [reverseReason, setReverseReason] = useState('')
  const [reverseError, setReverseError] = useState('')
  useDocumentTitle(query.data?.paymentNumber || t('finance.payments.title'))
  const canComplete = can(PERMISSIONS.paymentComplete) || hasAnyRole(roles, financeDirectoryRoles)
  const canReverse = can(PERMISSIONS.paymentReverse) || hasAnyRole(roles, financeDirectoryRoles)

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('finance.payments.notFound')}
    >
      {(payment) => {
        const canAllocate =
          canComplete &&
          (payment.status === 'completed' || payment.status === 'pending') &&
          Number(payment.unallocatedAmount) > 0
        return (
          <div className="space-y-6">
            <PageHeader
              title={payment.paymentNumber || t('finance.draftLabel')}
              description={payment.customerName ?? undefined}
              back={{
                to: appConfig.routes.payments,
                label: t('common.backTo', { name: t('navigation.payments') }),
              }}
              action={
                <div className="flex flex-wrap gap-2">
                  {(payment.status === 'pending' ||
                    (payment.status === 'completed' && !payment.accountingJournalId)) &&
                  canComplete ? (
                    <Button
                      loading={posting.busy || actionState.isLoading}
                      disabled={posting.busy || actionState.isLoading}
                      onClick={() =>
                        void posting.run(() => action({ id: payment.id, action: 'complete' }).unwrap())
                      }
                    >
                      {t('finance.actions.complete')}
                    </Button>
                  ) : null}
                  {payment.status === 'completed' && canReverse ? (
                    <Button
                      variant="outline"
                      disabled={actionState.isLoading || reverseReason.trim().length < 3}
                      onClick={() => {
                        setReverseError('')
                        void action({
                          id: payment.id,
                          action: 'reverse',
                          body: { reason: reverseReason.trim() },
                        })
                          .unwrap()
                          .then(() => setReverseReason(''))
                          .catch((caught: unknown) => {
                            setReverseError(
                              normalizeApiError(caught).message || t('finance.payments.reverseFailed'),
                            )
                          })
                      }}
                    >
                      {t('finance.payments.reverse')}
                    </Button>
                  ) : null}
                </div>
              }
            />
            {posting.message ? <Alert tone={posting.tone}>{tm(posting.message)}</Alert> : null}
            {payment.status === 'completed' && canReverse ? (
              <Input
                label={t('finance.payments.reverseReason')}
                value={reverseReason}
                onChange={(event) => setReverseReason(event.target.value)}
              />
            ) : null}
            {reverseError ? <Alert tone="danger">{tm(reverseError)}</Alert> : null}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <p className="text-sm text-muted">{t('common.status')}</p>
                <StatusBadge value={payment.status} options={options.paymentStatusOptions} />
              </div>
              <div>
                <p className="text-sm text-muted">{t('finance.fields.amount')}</p>
                <p dir="ltr">
                  {payment.currency} {payment.amount}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted">{t('finance.fields.unallocated')}</p>
                <p dir="ltr">{payment.unallocatedAmount}</p>
              </div>
            </div>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('finance.sections.accounting')}</h2>
              {payment.accountingJournalId ? (
                <Link
                  to={`${appConfig.routes.accountingJournals}/${payment.accountingJournalId}`}
                  className="text-brand text-sm font-medium"
                  dir="ltr"
                >
                  {t('finance.accountingLink.openJournal')}
                </Link>
              ) : (
                <p className="text-muted text-sm">
                  {payment.status === 'completed'
                    ? t('finance.accountingLink.completedWithoutJournal')
                    : t('finance.accountingLink.notLinked')}
                </p>
              )}
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('finance.sections.allocations')}</h2>
              <ul className="space-y-2">
                {payment.allocations.map((row) => (
                  <li key={row.id} className="flex justify-between gap-3 border-b border-border py-2">
                    <Link to={`${appConfig.routes.invoices}/${row.invoiceId}`} className="text-brand" dir="ltr">
                      {row.invoiceNumber ?? row.invoiceId}
                    </Link>
                    <span dir="ltr">{row.amount}</span>
                  </li>
                ))}
              </ul>
            </section>
            {canAllocate ? (
              <section className="grid gap-3 sm:grid-cols-3">
                <Select
                  label={t('finance.payments.allocateInvoice')}
                  value={invoiceId}
                  onChange={(event) => setInvoiceId(event.target.value)}
                  options={[
                    { value: '', label: t('common.notSet') },
                    ...(invoices.data?.items ?? [])
                      .filter((invoice) => Number(invoice.outstandingAmount) > 0)
                      .map((invoice) => ({
                        value: invoice.id,
                        label: `${invoice.documentNumber ?? invoice.id} · ${invoice.outstandingAmount}`,
                      })),
                  ]}
                />
                <Input
                  label={t('finance.payments.allocateAmount')}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  numeric="decimal"
                />
                <div className="flex items-end">
                  <Button
                    disabled={!invoiceId || amount.trim() === '' || actionState.isLoading}
                    onClick={() => {
                      setAllocateError('')
                      void action({
                        id: payment.id,
                        action: 'allocate',
                        body: { allocations: [{ invoiceId, amount }] },
                      })
                        .unwrap()
                        .then(() => {
                          setInvoiceId('')
                          setAmount('')
                        })
                        .catch((caught: unknown) => {
                          setAllocateError(normalizeApiError(caught).message || t('finance.payments.allocateFailed'))
                        })
                    }}
                  >
                    {t('finance.payments.allocate')}
                  </Button>
                </div>
                {allocateError ? <Alert tone="danger">{tm(allocateError)}</Alert> : null}
              </section>
            ) : null}
            {payment.receipt ? (
              <section>
                <h2 className="text-lg font-semibold">{t('finance.sections.receipt')}</h2>
                <Link to={`${appConfig.routes.receipts}/${payment.receipt.id}`} className="text-brand" dir="ltr">
                  {payment.receipt.receiptNumber}
                </Link>
              </section>
            ) : null}
          </div>
        )
      }}
    </QueryState>
  )
}
