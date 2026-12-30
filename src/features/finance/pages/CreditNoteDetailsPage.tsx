import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { PERMISSIONS, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { PdfFileIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCreditNoteActionMutation,
  useGetCreditNoteQuery,
  useLazyGetCreditNotePdfContentQuery,
} from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import { useReconciledFinancialAction } from '@/features/finance/hooks/useReconciledFinancialAction'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function CreditNoteDetailsPage() {
  const { t, tm } = useTranslation()
  const { creditNoteId = '' } = useParams()
  const options = useFinanceOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetCreditNoteQuery(creditNoteId, { skip: !creditNoteId })
  const [action] = useCreditNoteActionMutation()
  const [downloadPdf, pdfState] = useLazyGetCreditNotePdfContentQuery()
  const [pdfError, setPdfError] = useState('')
  const posting = useReconciledFinancialAction({
    operationType: 'credit_note.post',
    sourceId: creditNoteId,
    refetch: () => query.refetch(),
    isPosted: (status) => status === 'posted',
  })
  useDocumentTitle(query.data?.documentNumber ?? t('finance.creditNotes.title'))
  const canPost = can(PERMISSIONS.creditNotePost) || hasAnyRole(roles, financeDirectoryRoles)

  async function openPdf() {
    if (!creditNoteId) return
    setPdfError('')
    try {
      const blob = await downloadPdf(creditNoteId).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setPdfError(normalizeApiError(caught).message || t('finance.creditNotes.pdfLoadFailed'))
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('finance.creditNotes.notFound')}
    >
      {(note) => (
        <div className="space-y-6">
          <PageHeader
            title={note.documentNumber ?? t('finance.draftLabel')}
            description={note.reason}
            back={{
              to: appConfig.routes.creditNotes,
              label: t('common.backTo', { name: t('navigation.creditNotes') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {note.status === 'posted' ? (
                  <Button type="button" variant="secondary" disabled={pdfState.isLoading} onClick={() => void openPdf()}>
                    <span className="inline-flex items-center gap-2">
                      <PdfFileIcon className="size-5" />
                      {t('finance.creditNotes.viewPdf')}
                    </span>
                  </Button>
                ) : null}
                {note.status === 'draft' && canPost ? (
                  <Button
                    disabled={posting.busy}
                    onClick={() =>
                      void posting.run(() => action({ id: note.id, action: 'post' }).unwrap())
                    }
                  >
                    {t('finance.actions.post')}
                  </Button>
                ) : null}
              </div>
            }
          />
          {pdfError ? <Alert tone="danger">{tm(pdfError)}</Alert> : null}
          {posting.message ? <Alert tone={posting.tone}>{tm(posting.message)}</Alert> : null}
          {note.accountingJournalId ? (
            <p className="text-muted text-sm">
              {t('finance.accountingLink.journal')}: <span dir="ltr">{note.accountingJournalId}</span>
            </p>
          ) : null}
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('common.status')}</p>
              <StatusBadge value={note.status} options={options.docStatusOptions} />
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.fields.currency')}</p>
              <p dir="ltr">{note.currency}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.fields.total')}</p>
              <p dir="ltr">
                {note.currency} {note.totalAmount}
              </p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.fields.taxable')}</p>
              <p dir="ltr">
                {note.currency} {note.taxableAmount}
              </p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('finance.fields.tax')}</p>
              <p dir="ltr">
                {note.currency} {note.taxAmount}
              </p>
            </div>
          </div>
          {note.invoiceId ? (
            <Link to={`${appConfig.routes.invoices}/${note.invoiceId}`} className="text-brand text-sm font-medium">
              {t('finance.fields.invoice')}
            </Link>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('finance.sections.lines')}</h2>
            <ul className="space-y-2">
              {note.lines.map((line) => (
                <li key={line.id} className="border-border flex justify-between gap-3 border-b py-2">
                  <span>{line.description}</span>
                  <span dir="ltr">{line.lineTotal}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </QueryState>
  )
}
