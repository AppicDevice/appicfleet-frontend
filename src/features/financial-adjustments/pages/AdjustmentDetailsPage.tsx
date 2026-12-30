import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Input'
import { PdfFileIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { PERMISSIONS } from '@/app/router/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useAdjustmentActionMutation,
  useGetAdjustmentQuery,
  useGetEligibleInvoicesQuery,
  useLazyGetAdjustmentPdfQuery,
} from '@/features/financial-adjustments/api/adjustmentsApi'
import { useAdjustmentLabels } from '@/features/financial-adjustments/hooks/useAdjustmentLabels'
import { useAdjustmentStatusOptions } from '@/features/financial-adjustments/hooks/useAdjustmentStatusOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { useReconciledFinancialAction } from '@/features/finance/hooks/useReconciledFinancialAction'

export function AdjustmentDetailsPage() {
  const { t, tm } = useTranslation()
  const { adjustmentId = '' } = useParams()
  const { can } = usePermissions()
  const statusOptions = useAdjustmentStatusOptions()
  const { typeLabel, approvalLabel, postingLabel } = useAdjustmentLabels()
  const query = useGetAdjustmentQuery(adjustmentId, { skip: !adjustmentId })
  const eligibleInvoices = useGetEligibleInvoicesQuery(
    { customerId: query.data?.customerId },
    { skip: !query.data?.customerId },
  )
  const [action, actionState] = useAdjustmentActionMutation()
  const posting = useReconciledFinancialAction({
    operationType: 'financial_adjustment.post',
    sourceId: adjustmentId,
    refetch: () => query.refetch(),
    isPosted: (status) =>
      status === 'posted' || status === 'partially_allocated' || status === 'fully_allocated',
  })
  const [downloadPdf] = useLazyGetAdjustmentPdfQuery()
  const [reason, setReason] = useState('')
  const [allocateInvoiceId, setAllocateInvoiceId] = useState('')
  const [allocateAmount, setAllocateAmount] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [supplierDocument, setSupplierDocument] = useState('')
  const [actionError, setActionError] = useState('')
  useDocumentTitle(query.data?.adjustmentNumber ?? t('financialAdjustments.detailTitle'))

  async function runAction(id: string, nextAction: string, body?: unknown) {
    setActionError('')
    if (nextAction === 'post') {
      await posting.run(() => action({ id, action: nextAction, body }).unwrap())
      return
    }
    try {
      await action({ id, action: nextAction, body }).unwrap()
    } catch (caught) {
      setActionError(normalizeApiError(caught).message)
    }
  }

  async function openPdf(id: string) {
    setActionError('')
    try {
      const blob = await downloadPdf(id).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setActionError(normalizeApiError(caught).message)
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('financialAdjustments.notFound')}
    >
      {(row) => {
        const issued = ['issued', 'posted', 'partially_allocated', 'fully_allocated'].includes(row.status)
        const posted = ['posted', 'partially_allocated', 'fully_allocated'].includes(row.status)
        const isCredit = row.adjustmentType === 'customer_credit_note' || row.issuedDocumentType === 'credit_note'
        const leftoverCredit =
          isCredit && Number(row.remainingAmount) > 0 && Number(row.customerCredit?.availableAmount ?? '0') > 0
        const issuedPath =
          row.issuedDocumentType === 'credit_note' && row.issuedDocumentId
            ? `${appConfig.routes.creditNotes}/${row.issuedDocumentId}`
            : row.issuedDocumentType === 'debit_note' && row.issuedDocumentId
              ? `${appConfig.routes.debitNotes}/${row.issuedDocumentId}`
              : row.issuedDocumentType === 'invoice' && row.issuedDocumentId
                ? `${appConfig.routes.invoices}/${row.issuedDocumentId}`
                : undefined
        return (
          <div className="space-y-6">
            <PageHeader
              title={row.adjustmentNumber ?? t('finance.draftLabel')}
              description={row.description}
              back={{
                to: appConfig.routes.financialAdjustments,
                label: t('common.backTo', { name: t('navigation.financialAdjustments') }),
              }}
              status={<StatusBadge value={row.status} options={statusOptions} />}
              action={
                <div className="flex flex-wrap gap-2">
                  {row.status === 'draft' && can(PERMISSIONS.financialAdjustmentSubmit) ? (
                    <Button disabled={actionState.isLoading} onClick={() => void runAction(row.id, 'submit')}>
                      {t('financialAdjustments.actions.submit')}
                    </Button>
                  ) : null}
                  {row.status === 'pending_approval' && can(PERMISSIONS.financialAdjustmentApprove) ? (
                    <Button disabled={actionState.isLoading} onClick={() => void runAction(row.id, 'approve', {})}>
                      {t('financialAdjustments.actions.approve')}
                    </Button>
                  ) : null}
                  {row.status === 'approved' && can(PERMISSIONS.financialAdjustmentIssue) ? (
                    <Button disabled={actionState.isLoading} onClick={() => void runAction(row.id, 'issue')}>
                      {t('financialAdjustments.actions.issue')}
                    </Button>
                  ) : null}
                  {row.status === 'issued' && can(PERMISSIONS.financialAdjustmentPost) ? (
                    <Button disabled={actionState.isLoading || posting.busy} onClick={() => void runAction(row.id, 'post')}>
                      {t('financialAdjustments.actions.post')}
                    </Button>
                  ) : null}
                  {posted && isCredit ? (
                    <Button type="button" variant="secondary" onClick={() => void openPdf(row.id)}>
                      <span className="inline-flex items-center gap-2">
                        <PdfFileIcon className="size-5" />
                        {t('financialAdjustments.actions.viewPdf')}
                      </span>
                    </Button>
                  ) : null}
                </div>
              }
            />
            {actionError ? <Alert tone="danger">{tm(actionError)}</Alert> : null}
            {posting.message ? <Alert tone={posting.tone}>{tm(posting.message)}</Alert> : null}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <p className="text-muted text-sm">{t('financialAdjustments.columns.type')}</p>
                <p>{typeLabel(row.adjustmentType)}</p>
              </div>
              <div>
                <p className="text-muted text-sm">{t('finance.fields.currency')}</p>
                <p dir="ltr">
                  {row.currency} {row.totalAmount}
                </p>
              </div>
              <div>
                <p className="text-muted text-sm">{t('financialAdjustments.columns.party')}</p>
                <p>{row.customerName ?? row.supplierName ?? '—'}</p>
              </div>
              <div>
                <p className="text-muted text-sm">{t('financialAdjustments.columns.approval')}</p>
                <p>{approvalLabel(row.approvalStatus)}</p>
              </div>
              <div>
                <p className="text-muted text-sm">{t('financialAdjustments.columns.posting')}</p>
                <p>{postingLabel(row.postingStatus)}</p>
              </div>
              <div>
                <p className="text-muted text-sm">{t('financialAdjustments.columns.original')}</p>
                <p>{row.originalDocumentNumber ?? '—'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              {row.originalDocumentId && row.customerId ? (
                <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.invoices}/${row.originalDocumentId}`}>
                  {t('finance.fields.invoice')}
                </Link>
              ) : null}
              {row.contractId ? (
                <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.contracts}/${row.contractId}`}>
                  {t('navigation.contracts')}
                </Link>
              ) : null}
              {issuedPath ? (
                <Link className="text-brand text-sm font-medium" to={issuedPath}>
                  {t('financialAdjustments.issuedDocument')}
                  {row.issuedDocumentNumber ? ` · ${row.issuedDocumentNumber}` : ''}
                </Link>
              ) : null}
              {row.accountingJournalId ? (
                <Link
                  className="text-brand text-sm font-medium"
                  to={`${appConfig.routes.accountingJournals}/${row.accountingJournalId}`}
                >
                  {t('finance.accountingLink.openJournal')}
                </Link>
              ) : null}
              {row.refundId ? (
                <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.refunds}/${row.refundId}`}>
                  {t('navigation.refunds')}
                </Link>
              ) : null}
            </div>
            {isCredit && row.customerCredit ? (
              <p dir="ltr">
                {t('financialAdjustments.customerCredit')}: {row.customerCredit.availableAmount}
              </p>
            ) : null}
            {posted && isCredit ? (
              <p dir="ltr">
                {t('financialAdjustments.remainingCredit')}: {row.remainingAmount}
              </p>
            ) : null}
            <Card title={t('financialAdjustments.lines')}>
              <ul className="grid gap-3">
                {row.lines.map((line) => (
                  <li key={line.id} className="border-line grid gap-1 rounded-xl border p-3">
                    <div className="flex justify-between gap-3">
                      <span>{line.description}</span>
                      <span dir="ltr">{line.totalAmount}</span>
                    </div>
                    <div className="text-muted grid gap-1 text-sm sm:grid-cols-3">
                      {line.originalLineAmount ? (
                        <span dir="ltr">
                          {t('financialAdjustments.fields.originalInvoiceAmount')}: {line.originalLineAmount}
                        </span>
                      ) : null}
                      <span dir="ltr">
                        {t('financialAdjustments.fields.previouslyCredited')}: {line.previouslyCreditedAmount ?? '0.00'}
                      </span>
                      <span dir="ltr">
                        {t('financialAdjustments.fields.requestedCredit')}: {line.currentCreditAmount ?? line.totalAmount}
                      </span>
                      <span dir="ltr">
                        {t('financialAdjustments.fields.taxable')}: {line.taxableAmount}
                      </span>
                      <span dir="ltr">
                        {t('financialAdjustments.fields.vat')}: {line.vatAmount}
                      </span>
                      <span dir="ltr">
                        {t('financialAdjustments.fields.totalCredit')}: {line.totalAmount}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title={t('financialAdjustments.approvals')}>
              {row.approvals.length === 0 ? (
                <p className="text-muted text-sm">{t('common.notSetDash')}</p>
              ) : (
                <ul className="grid gap-2">
                  {row.approvals.map((item) => (
                    <li key={item.id}>
                      L{item.approvalLevel} · {approvalLabel(item.approvalStatus)} {item.comments ? `· ${item.comments}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title={t('financialAdjustments.allocations')}>
              {row.allocations.length === 0 ? (
                <p className="text-muted text-sm">{t('common.notSetDash')}</p>
              ) : (
                <ul className="grid gap-2">
                  {row.allocations.map((item) => (
                    <li key={item.id} className="flex flex-wrap justify-between gap-3">
                      {item.targetDocumentType === 'invoice' ? (
                        <Link className="text-brand" to={`${appConfig.routes.invoices}/${item.targetDocumentId}`} dir="ltr">
                          {item.targetDocumentNumber ??
                            (item.targetDocumentId === row.originalDocumentId
                              ? (row.originalDocumentNumber ?? item.targetDocumentId)
                              : item.targetDocumentId)}
                        </Link>
                      ) : (
                        <span dir="ltr">
                          {item.targetDocumentType} · {item.targetDocumentId}
                        </span>
                      )}
                      <span dir="ltr">{item.allocatedAmount}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            {row.status === 'pending_approval' && can(PERMISSIONS.financialAdjustmentReject) ? (
              <Card>
                <div className="grid gap-3">
                <Input
                  label={t('financialAdjustments.rejectReason')}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <div>
                  <Button
                    disabled={reason.trim().length < 3 || actionState.isLoading}
                    onClick={() => void runAction(row.id, 'reject', { reason })}
                  >
                    {t('financialAdjustments.actions.reject')}
                  </Button>
                </div>
                </div>
              </Card>
            ) : null}
            {posted && leftoverCredit && can(PERMISSIONS.financialAdjustmentAllocate) ? (
              <Card title={t('financialAdjustments.actions.allocate')}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Select
                    label={t('financialAdjustments.fields.allocateInvoice')}
                    value={allocateInvoiceId}
                    onChange={(event) => setAllocateInvoiceId(event.target.value)}
                    options={[
                      { value: '', label: t('common.notSet') },
                      ...(eligibleInvoices.data?.items ?? [])
                        .filter((invoice) => invoice.id !== row.originalDocumentId)
                        .map((invoice) => ({
                          value: invoice.id,
                          label: `${invoice.documentNumber ?? invoice.id} · ${invoice.outstandingAmount ?? invoice.remainingCreditable}`,
                        })),
                    ]}
                  />
                  <Input
                    label={t('financialAdjustments.fields.allocateAmount')}
                    value={allocateAmount}
                    onChange={(event) => setAllocateAmount(event.target.value)}
                    numeric="decimal"
                  />
                  <div className="flex items-end">
                    <Button
                      disabled={!allocateInvoiceId || !allocateAmount || actionState.isLoading}
                      onClick={() =>
                        void runAction(row.id, 'allocate', {
                          targetDocumentType: 'invoice',
                          targetDocumentId: allocateInvoiceId,
                          amount: allocateAmount,
                        })
                      }
                    >
                      {t('financialAdjustments.actions.allocate')}
                    </Button>
                  </div>
                </div>
              </Card>
            ) : null}
            {posted && leftoverCredit && can(PERMISSIONS.financialAdjustmentRefund) ? (
              <Card title={t('financialAdjustments.actions.refund')}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label={t('financialAdjustments.fields.refundAmount')}
                    value={refundAmount}
                    onChange={(event) => setRefundAmount(event.target.value)}
                    numeric="decimal"
                  />
                  <Input
                    label={t('financialAdjustments.fields.refundReason')}
                    value={refundReason}
                    onChange={(event) => setRefundReason(event.target.value)}
                  />
                  <div className="flex items-end">
                    <Button
                      disabled={refundAmount.trim() === '' || refundReason.trim().length < 3 || actionState.isLoading}
                      onClick={() =>
                        void runAction(row.id, 'refund-request', {
                          amount: refundAmount,
                          reason: refundReason,
                          idempotencyKey: `refund:${row.id}:${refundAmount}`,
                        })
                      }
                    >
                      {t('financialAdjustments.actions.refund')}
                    </Button>
                  </div>
                </div>
              </Card>
            ) : null}
            {row.supplierId && can(PERMISSIONS.financialAdjustmentIssue) ? (
              <Card title={t('financialAdjustments.actions.recordSupplierCredit')}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label={t('financialAdjustments.fields.supplierDocument')}
                    value={supplierDocument}
                    onChange={(event) => setSupplierDocument(event.target.value)}
                  />
                  <div className="flex items-end">
                    <Button
                      disabled={supplierDocument.trim() === '' || actionState.isLoading}
                      onClick={() =>
                        void runAction(row.id, 'record-supplier-credit-note', {
                          supplierDocumentNumber: supplierDocument,
                        })
                      }
                    >
                      {t('financialAdjustments.actions.recordSupplierCredit')}
                    </Button>
                  </div>
                </div>
              </Card>
            ) : null}
            {issued ? <p className="text-muted text-sm">{t('financialAdjustments.immutable')}</p> : null}
          </div>
        )
      }}
    </QueryState>
  )
}
