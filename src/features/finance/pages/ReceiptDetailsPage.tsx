import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { PdfFileIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { useGetReceiptQuery, useLazyGetReceiptPdfContentQuery } from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { formatOperationalCalendarDate, operationalTimeZone } from '@/features/bookings/utils/operationalTime'

export function ReceiptDetailsPage() {
  const { t, tm } = useTranslation()
  const { receiptId = '' } = useParams()
  const options = useFinanceOptions()
  const query = useGetReceiptQuery(receiptId, { skip: !receiptId })
  const branches = useBranchOptions({ organizationId: query.data?.organizationId })
  const zone = operationalTimeZone(undefined, branches.timezoneById.get(query.data?.branchId ?? ''))
  const [downloadPdf, pdfState] = useLazyGetReceiptPdfContentQuery()
  const [pdfError, setPdfError] = useState<string>()
  useDocumentTitle(query.data?.receiptNumber ?? t('finance.receipts.title'))

  async function openReceiptPdf() {
    if (!receiptId) return
    setPdfError(undefined)
    try {
      const blob = await downloadPdf(receiptId).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setPdfError(normalizeApiError(caught).message || t('finance.receipts.pdfLoadFailed'))
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('finance.receipts.notFound')}
    >
      {(receipt) => (
        <div className="space-y-6">
          <PageHeader
            title={receipt.receiptNumber}
            description={receipt.customerName}
            back={{
              to: appConfig.routes.receipts,
              label: t('common.backTo', { name: t('navigation.receipts') }),
            }}
            action={
              <Button type="button" variant="secondary" disabled={pdfState.isLoading} onClick={() => void openReceiptPdf()}>
                <span className="inline-flex items-center gap-2">
                  <PdfFileIcon className="size-5" />
                  {t('finance.receipts.viewPdf')}
                </span>
              </Button>
            }
          />
          {pdfError ? <Alert tone="danger">{tm(pdfError)}</Alert> : null}
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-sm text-muted">{t('common.status')}</p>
              <StatusBadge value={receipt.status} options={options.docStatusOptions} />
            </div>
            <div>
              <p className="text-sm text-muted">{t('finance.fields.amount')}</p>
              <p dir="ltr">
                {receipt.currency} {receipt.amount}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted">{t('finance.fields.method')}</p>
              <p>{options.labelOf(options.methodOptions, receipt.method)}</p>
            </div>
            <div>
              <p className="text-sm text-muted">{t('finance.fields.issuedAt')}</p>
              <p dir="ltr">{formatOperationalCalendarDate(receipt.issuedAt, zone)}</p>
            </div>
            <div>
              <p className="text-sm text-muted">{t('finance.fields.payment')}</p>
              <Link to={`${appConfig.routes.payments}/${receipt.paymentId}`} className="text-brand" dir="ltr">
                {receipt.paymentNumber ?? receipt.paymentId}
              </Link>
            </div>
            <div>
              <p className="text-sm text-muted">{t('finance.fields.customer')}</p>
              <Link to={`${appConfig.routes.customers}/${receipt.customerId}`} className="text-brand">
                {receipt.customerName ?? t('common.notSet')}
              </Link>
            </div>
            {receipt.allocatedAmount ? (
              <div>
                <p className="text-sm text-muted">{t('finance.fields.allocated')}</p>
                <p dir="ltr">
                  {receipt.currency} {receipt.allocatedAmount}
                </p>
              </div>
            ) : null}
            {receipt.unallocatedAmount ? (
              <div>
                <p className="text-sm text-muted">{t('finance.fields.unallocated')}</p>
                <p dir="ltr">
                  {receipt.currency} {receipt.unallocatedAmount}
                </p>
              </div>
            ) : null}
            {receipt.remainingBalance ? (
              <div>
                <p className="text-sm text-muted">{t('finance.columns.remaining')}</p>
                <p dir="ltr">
                  {receipt.currency} {receipt.remainingBalance}
                </p>
              </div>
            ) : null}
            {receipt.externalReference ? (
              <div>
                <p className="text-sm text-muted">{t('finance.fields.reference')}</p>
                <p dir="ltr">{receipt.externalReference}</p>
              </div>
            ) : null}
          </div>
          {receipt.notes ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('finance.fields.notes')}</h2>
              <p className="text-sm">{receipt.notes}</p>
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.allocations')}</h2>
            {receipt.allocations.length === 0 ? (
              <p className="text-muted text-sm">{t('finance.receipts.unallocatedHint')}</p>
            ) : (
              <ul className="space-y-2">
                {receipt.allocations.map((row) => (
                  <li key={row.id} className="border-border flex justify-between gap-3 border-b py-2">
                    <Link to={`${appConfig.routes.invoices}/${row.invoiceId}`} className="text-brand" dir="ltr">
                      {row.invoiceNumber ?? row.invoiceId}
                    </Link>
                    <span dir="ltr">
                      {receipt.currency} {row.amount}
                      {row.remainingBalance ? ` · ${t('finance.columns.remaining')} ${row.remainingBalance}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </QueryState>
  )
}
