import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PERMISSIONS, financeDirectoryRoles, taxDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { PdfFileIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { formatInZone } from '@/features/bookings/utils/zonedTime'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { formatOperationalCalendarDate, operationalTimeZone } from '@/features/bookings/utils/operationalTime'
import {
  useGetInvoiceQuery,
  useInvoiceActionMutation,
  useLazyGetInvoicePdfContentQuery,
  useLazyGetInvoicePdfHistoryContentQuery,
} from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import { useReconciledFinancialAction } from '@/features/finance/hooks/useReconciledFinancialAction'
import { useGenerateEInvoiceMutation } from '@/features/tax/api/taxApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import type { InvoiceDetail } from '@/features/finance/schemas/finance.schema'

function moneyAmount(value?: string | null): number {
  if (value == null || value === '') return Number.NaN
  return Number(String(value).replace(/,/g, '').trim())
}

function invoiceRemainingBalance(invoice: InvoiceDetail): number {
  const outstanding = moneyAmount(invoice.outstandingAmount)
  if (Number.isFinite(outstanding)) return outstanding
  const total = moneyAmount(invoice.totalAmount)
  const paid = moneyAmount(invoice.paidAmount)
  const credited = moneyAmount(invoice.creditedAmount)
  return (
    (Number.isFinite(total) ? total : 0) -
    (Number.isFinite(paid) ? paid : 0) -
    (Number.isFinite(credited) ? credited : 0)
  )
}

function canPayInvoice(invoice: InvoiceDetail): boolean {
  if (invoice.status.toLowerCase() === 'voided') return false
  if ((invoice.paymentStatus ?? '').toLowerCase() === 'paid') return false
  return invoiceRemainingBalance(invoice) > 0
}

export function InvoiceDetailsPage() {
  const { t, locale, tm } = useTranslation()
  const { invoiceId = '' } = useParams()
  const navigate = useNavigate()
  const options = useFinanceOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetInvoiceQuery(invoiceId, { skip: !invoiceId })
  const [action] = useInvoiceActionMutation()
  const posting = useReconciledFinancialAction({
    operationType: 'invoice.post',
    sourceId: invoiceId,
    refetch: () => query.refetch(),
    isPosted: (status) => status === 'posted',
  })
  const [generateEInvoice, generateState] = useGenerateEInvoiceMutation()
  const [downloadCurrentPdf, currentPdfState] = useLazyGetInvoicePdfContentQuery()
  const [downloadHistoryPdf, historyPdfState] = useLazyGetInvoicePdfHistoryContentQuery()
  const [generateError, setGenerateError] = useState('')
  const [pdfError, setPdfError] = useState<string>()
  const [openingHistoryId, setOpeningHistoryId] = useState<string>()
  const [paying, setPaying] = useState(false)
  useDocumentTitle(query.data?.documentNumber ?? t('finance.invoices.title'))

  const canPost = can(PERMISSIONS.invoicePost) || hasAnyRole(roles, financeDirectoryRoles)
  const canApprove = can(PERMISSIONS.invoiceEdit) || hasAnyRole(roles, financeDirectoryRoles)
  const canVoid = can(PERMISSIONS.invoiceVoid) || hasAnyRole(roles, financeDirectoryRoles)
  const canPay = can(PERMISSIONS.paymentCreate) || hasAnyRole(roles, financeDirectoryRoles)
  const canGenerateEInvoice =
    can(PERMISSIONS.einvoiceGenerate) || hasAnyRole(roles, taxDirectoryRoles) || hasAnyRole(roles, financeDirectoryRoles)
  const branches = useBranchOptions({ organizationId: query.data?.organizationId })
  const zone = operationalTimeZone(undefined, branches.timezoneById.get(query.data?.branchId ?? ''))

  async function openCurrentPdf() {
    if (!invoiceId) return
    setPdfError(undefined)
    try {
      const blob = await downloadCurrentPdf(invoiceId).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setPdfError(normalizeApiError(caught).message || t('finance.pdfHistory.loadFailed'))
    }
  }

  async function openHistoryPdf(historyId: string) {
    if (!invoiceId) return
    setPdfError(undefined)
    setOpeningHistoryId(historyId)
    try {
      const blob = await downloadHistoryPdf({ id: invoiceId, historyId }).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setPdfError(normalizeApiError(caught).message || t('finance.pdfHistory.loadFailed'))
    } finally {
      setOpeningHistoryId(undefined)
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('finance.invoices.notFound')}
    >
      {(invoice) => (
        <div className="space-y-6">
          <PageHeader
            title={invoice.documentNumber ?? t('finance.draftLabel')}
            description={invoice.customerName}
            back={{
              to: appConfig.routes.invoices,
              label: t('common.backTo', { name: t('navigation.invoices') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={currentPdfState.isLoading}
                  onClick={() => void openCurrentPdf()}
                >
                  <span className="inline-flex items-center gap-2">
                    <PdfFileIcon className="size-5" />
                    {t('finance.pdfHistory.viewCurrent')}
                  </span>
                </Button>
                {canPay && canPayInvoice(invoice) ? (
                  <Button
                    type="button"
                    loading={paying}
                    disabled={paying}
                    onClick={() => {
                      setPaying(true)
                      const params = new URLSearchParams({
                        customerId: invoice.customerId,
                        invoiceId: invoice.id,
                      })
                      navigate(`${appConfig.routes.payments}?${params.toString()}`)
                    }}
                  >
                    {t('finance.actions.payNow')}
                  </Button>
                ) : null}
                {invoice.status === 'draft' && canApprove ? (
                  <Button
                    disabled={posting.busy}
                    onClick={() => void action({ id: invoice.id, action: 'approve' }).unwrap()}
                  >
                    {t('finance.actions.approve')}
                  </Button>
                ) : null}
                {invoice.status === 'approved' && canPost ? (
                  <Button
                    disabled={posting.busy}
                    onClick={() =>
                      void posting.run(() => action({ id: invoice.id, action: 'post' }).unwrap())
                    }
                  >
                    {t('finance.actions.issue')}
                  </Button>
                ) : null}
                {canVoid && invoice.status !== 'voided' && Number(invoice.paidAmount) <= 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const reason = window.prompt(t('finance.actions.cancelReason'))
                      if (!reason?.trim()) return
                      void action({ id: invoice.id, action: 'void', body: { reason: reason.trim() } }).unwrap()
                    }}
                  >
                    {t('finance.actions.cancel')}
                  </Button>
                ) : null}
                {invoice.status === 'posted' && canGenerateEInvoice ? (
                  <Button
                    disabled={generateState.isLoading}
                    onClick={() => {
                      setGenerateError('')
                      void generateEInvoice({ invoiceId: invoice.id })
                        .unwrap()
                        .then((doc) => navigate(`${appConfig.routes.taxEinvoices}/${doc.id}`))
                        .catch(() => setGenerateError(t('finance.einvoice.generateFailed')))
                    }}
                  >
                    {generateState.isLoading ? t('common.updating') : t('finance.actions.generateEInvoice')}
                  </Button>
                ) : null}
              </div>
            }
          />
          {generateError ? <p className="text-danger text-sm">{generateError}</p> : null}
          {pdfError ? <Alert tone="danger">{tm(pdfError)}</Alert> : null}
          {posting.message ? <Alert tone={posting.tone}>{tm(posting.message)}</Alert> : null}
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('common.status')}</p>
              <StatusBadge
                value={invoice.collectionStatus ?? invoice.status}
                options={options.collectionStatusOptions}
              />
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.fields.currency')}</p>
              <p dir="ltr">{invoice.currency}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.columns.outstanding')}</p>
              <p dir="ltr">{invoice.outstandingAmount}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.columns.paymentStatus')}</p>
              <p>
                {invoice.paymentStatus?.toLowerCase() === 'paid'
                  ? t('finance.paymentBalance.paid')
                  : invoice.paymentStatus?.toLowerCase() === 'partial'
                    ? t('finance.paymentBalance.partial')
                    : invoice.paymentStatus
                      ? t('finance.paymentBalance.unpaid')
                      : t('common.notSetDash')}
              </p>
            </div>
          </div>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.contract')}</h2>
            <dl className="grid gap-3 md:grid-cols-3">
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.contractId')}</dt>
                <dd>
                  {invoice.contractId ? (
                    <Link
                      to={`${appConfig.routes.contracts}/${invoice.contractId}`}
                      className="text-brand text-sm font-medium"
                      dir="ltr"
                    >
                      {invoice.contractNumber ?? invoice.contractId}
                    </Link>
                  ) : (
                    <span className="text-muted text-sm">{t('common.notSetDash')}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.makeModelYear')}</dt>
                <dd className="text-sm">{invoice.vehicleName ?? t('common.notSetDash')}</dd>
              </div>
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.plateNo')}</dt>
                <dd className="text-sm" dir="ltr">
                  {invoice.vehiclePlate ?? t('common.notSetDash')}
                </dd>
              </div>
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.startDate')}</dt>
                <dd className="text-sm" dir="ltr">
                  {invoice.rentalStartsAt
                    ? formatOperationalCalendarDate(invoice.rentalStartsAt, zone)
                    : t('common.notSetDash')}
                </dd>
              </div>
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.days')}</dt>
                <dd className="text-sm" dir="ltr">
                  {invoice.rentalDays != null ? invoice.rentalDays : t('common.notSetDash')}
                </dd>
              </div>
              <div>
                <dt className="text-muted text-sm">{t('finance.columns.fines')}</dt>
                <dd className="text-sm" dir="ltr">
                  {invoice.finesTotal ?? '0.00'}
                </dd>
              </div>
            </dl>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.accounting')}</h2>
            {invoice.accountingJournalId ? (
              <Link
                to={`${appConfig.routes.accountingJournals}/${invoice.accountingJournalId}`}
                className="text-brand text-sm font-medium"
                dir="ltr"
              >
                {t('finance.accountingLink.openJournal')}
              </Link>
            ) : (
              <p className="text-muted text-sm">
                {invoice.status === 'posted'
                  ? t('finance.accountingLink.postedWithoutJournal')
                  : t('finance.accountingLink.notLinked')}
              </p>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.summary')}</h2>
            <dl className="grid gap-2 md:grid-cols-2" dir="ltr">
              <div>
                <dt>{t('finance.fields.subtotal')}</dt>
                <dd>{invoice.subtotal}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.discount')}</dt>
                <dd>{invoice.discountTotal}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.taxable')}</dt>
                <dd>{invoice.taxableAmount}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.tax')}</dt>
                <dd>{invoice.taxAmount}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.total')}</dt>
                <dd>{invoice.totalAmount}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.paid')}</dt>
                <dd>{invoice.paidAmount}</dd>
              </div>
              <div>
                <dt>{t('finance.fields.credited')}</dt>
                <dd>{invoice.creditedAmount ?? '0.00'}</dd>
              </div>
              <div>
                <dt>{t('finance.columns.outstanding')}</dt>
                <dd>{invoice.outstandingAmount}</dd>
              </div>
            </dl>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.allocations')}</h2>
            {invoice.allocations.length ? (
              <ul className="space-y-2">
                {invoice.allocations.map((row) => (
                  <li key={row.id} className="flex justify-between gap-3 border-b border-border py-2">
                    <Link to={`${appConfig.routes.payments}/${row.paymentId}`} className="text-brand" dir="ltr">
                      {row.paymentId}
                    </Link>
                    <span dir="ltr">{row.amount}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-sm">{t('finance.invoices.noPayments')}</p>
            )}
          </section>
          {(invoice.taxSummary?.length ?? 0) > 0 ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('finance.sections.taxSummary')}</h2>
              <ul className="space-y-2">
                {invoice.taxSummary.map((row) => (
                  <li key={`${row.taxCode}-${row.taxRatePercent}`} className="border-border flex flex-wrap justify-between gap-2 border-b py-2 text-sm">
                    <span dir="ltr">
                      {row.taxCode} ({row.taxRatePercent}%)
                      {row.taxTreatment ? ` · ${row.taxTreatment}` : ''}
                    </span>
                    <span dir="ltr">
                      {t('finance.fields.taxable')}: {row.taxableAmount} · {t('finance.fields.tax')}: {row.taxAmount}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.lines')}</h2>
            <ul className="space-y-2">
              {invoice.lines.map((line) => (
                <li key={line.id} className="border-border border-b py-2">
                  <div className="flex justify-between gap-3">
                    <span>
                      {line.description}
                      {line.taxCode ? (
                        <span className="text-muted ms-2 text-xs" dir="ltr">
                          {line.taxCode} · {line.taxRatePercent}%
                        </span>
                      ) : null}
                    </span>
                    <span dir="ltr">{line.lineTotal}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.pdfHistory')}</h2>
            {invoice.pdfHistory?.length ? (
              <div className="border-line overflow-hidden rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-control/40 text-muted text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">{t('finance.pdfHistory.dateTime')}</th>
                      <th className="px-3 py-2 font-medium">{t('finance.pdfHistory.pdf')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...invoice.pdfHistory].reverse().map((entry) => (
                      <tr key={entry.id} className="border-line border-t">
                        <td className="text-ink px-3 py-2.5" dir="ltr">
                          {formatInZone(entry.createdAt, zone, locale)}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            className="text-brand hover:bg-brand/10 inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium disabled:opacity-60"
                            disabled={historyPdfState.isLoading && openingHistoryId === entry.id}
                            onClick={() => void openHistoryPdf(entry.id)}
                            aria-label={t('finance.pdfHistory.openPdf')}
                          >
                            <PdfFileIcon className="size-5" />
                            <span>{t('finance.pdfHistory.openPdf')}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted text-sm">{t('finance.pdfHistory.empty')}</p>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.timeline')}</h2>
            <ul className="space-y-2">
              {invoice.history.map((event) => (
                <li key={event.id} className="text-sm">
                  <span dir="ltr">{event.createdAt}</span> — {event.fromStatus ? `${event.fromStatus} → ` : ''}
                  {event.toStatus}
                  {event.reason ? ` (${event.reason})` : ''}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </QueryState>
  )
}
