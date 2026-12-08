import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { PERMISSIONS, crmDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useAcceptCrmQuoteMutation,
  useCompleteFollowupMutation,
  useCreateCrmQuoteMutation,
  useCreateFollowupMutation,
  useGetLeadQuery,
  useMoveLeadStageMutation,
  useRejectCrmQuoteMutation,
  useSendCrmQuoteMutation,
} from '@/features/crm/api/crmApi'
import { useCrmOptions } from '@/features/crm/hooks/useCrmOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function LeadDetailsPage() {
  const { leadId = '' } = useParams()
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useCrmOptions()
  const query = useGetLeadQuery(leadId, { skip: !leadId })
  const [moveStage, stageState] = useMoveLeadStageMutation()
  const [createQuote, quoteState] = useCreateCrmQuoteMutation()
  const [sendQuote, sendState] = useSendCrmQuoteMutation()
  const [acceptQuote, acceptState] = useAcceptCrmQuoteMutation()
  const [rejectQuote, rejectState] = useRejectCrmQuoteMutation()
  const [createFollowup, followupState] = useCreateFollowupMutation()
  const [completeFollowup, completeState] = useCompleteFollowupMutation()
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [followupOpen, setFollowupOpen] = useState(false)
  const [lineDescription, setLineDescription] = useState('Daily rental')
  const [lineQuantity, setLineQuantity] = useState('1')
  const [lineAmount, setLineAmount] = useState('100.00')
  const [followupNotes, setFollowupNotes] = useState('')
  const [followupDue, setFollowupDue] = useState(new Date().toISOString().slice(0, 16))
  const [nextStage, setNextStage] = useState('')
  const [lostReason, setLostReason] = useState('')
  const staff = hasAnyRole(roles, crmDirectoryRoles)
  const lead = query.data
  useDocumentTitle(lead?.leadNumber ?? t('crm.leads.title'))

  async function run(action: () => Promise<unknown>, successMessage?: string) {
    setError(undefined)
    setNotice(undefined)
    try {
      await action()
      if (successMessage) setNotice(successMessage)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('crm.leads.notFound')}
    >
      {(row) => (
        <section className="grid gap-6">
          <PageHeader
            title={row.leadNumber}
            description={row.contactName}
            action={
              <div className="flex flex-wrap gap-2">
                <Link to={appConfig.routes.crmLeads} className="text-brand self-center text-sm font-medium">
                  {t('common.back')}
                </Link>
                {(can(PERMISSIONS.crmQuoteCreate) || staff) && (
                  <Button type="button" onClick={() => setQuoteOpen(true)}>
                    {t('crm.actions.createQuote')}
                  </Button>
                )}
                {(can(PERMISSIONS.crmFollowupManage) || staff) && (
                  <Button type="button" variant="secondary" onClick={() => setFollowupOpen(true)}>
                    {t('crm.actions.addFollowup')}
                  </Button>
                )}
              </div>
            }
          />
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}

          <section className="border-line bg-surface shadow-card grid gap-4 rounded-2xl border p-5 sm:p-6">
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Item label={t('common.status')}>
                <StatusBadge value={row.stage} options={options.stageOptions} />
              </Item>
              <Item label={t('crm.fields.source')}>
                {options.sourceOptions.find((item) => item.value === row.source)?.label ?? row.source}
              </Item>
              <Item label={t('crm.fields.company')}>{row.companyName || t('common.notSet')}</Item>
              <Item label={t('crm.fields.expectedValue')}>
                {row.expectedValue ? (
                  <span dir="ltr">
                    {row.currency} {row.expectedValue}
                  </span>
                ) : (
                  t('common.notSet')
                )}
              </Item>
              <Item label={t('crm.fields.email')}>{row.email || t('common.notSet')}</Item>
              <Item label={t('crm.fields.phone')}>{row.phone || t('common.notSet')}</Item>
              <Item label={t('crm.fields.websiteReady')}>
                {row.websiteReady ? t('common.yes') : t('common.no')}
              </Item>
            </dl>
            {row.notes ? <p className="text-sm whitespace-pre-wrap">{row.notes}</p> : null}
            {(can(PERMISSIONS.crmLeadUpdate) || staff) && (
              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <Select
                  label={t('crm.actions.moveStage')}
                  value={nextStage}
                  onChange={(event) => setNextStage(event.target.value)}
                  options={[{ value: '', label: t('common.optional') }, ...options.stageOptions]}
                />
                {nextStage === 'lost' ? (
                  <Input
                    label={t('crm.fields.lostReason')}
                    value={lostReason}
                    onChange={(event) => setLostReason(event.target.value)}
                  />
                ) : null}
                <Button
                  type="button"
                  loading={stageState.isLoading}
                  disabled={!nextStage}
                  onClick={() =>
                    void run(
                      () =>
                        moveStage({
                          id: row.id,
                          stage: nextStage,
                          lostReason: nextStage === 'lost' ? lostReason : undefined,
                        }).unwrap(),
                      t('crm.notices.stageUpdated'),
                    )
                  }
                >
                  {t('crm.actions.moveStage')}
                </Button>
              </div>
            )}
          </section>

          <Section title={t('crm.sections.quotes')}>
            <Alert tone="info">{t('crm.quoteAcceptHint')}</Alert>
            <ul className="mt-3 grid gap-3">
              {row.quotes.length === 0 ? (
                <li className="text-muted text-sm">{t('crm.quotes.empty')}</li>
              ) : null}
              {row.quotes.map((quote) => (
                <li key={quote.id} className="border-line rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium" dir="ltr">
                        {quote.quoteNumber} · {quote.currency} {quote.totalAmount}
                      </p>
                      <StatusBadge value={quote.status} options={options.quoteStatusOptions} />
                      <p className="text-muted mt-1 text-xs">{t('crm.notTaxInvoice')}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {quote.status === 'draft' && (can(PERMISSIONS.crmQuoteSend) || staff) ? (
                        <Button
                          type="button"
                          variant="secondary"
                          loading={sendState.isLoading}
                          onClick={() =>
                            void run(() => sendQuote(quote.id).unwrap(), t('crm.notices.quoteSent'))
                          }
                        >
                          {t('crm.actions.sendQuote')}
                        </Button>
                      ) : null}
                      {quote.status === 'sent' && (can(PERMISSIONS.crmQuoteAccept) || staff) ? (
                        <Button
                          type="button"
                          loading={acceptState.isLoading}
                          onClick={() =>
                            void run(
                              () => acceptQuote(quote.id).unwrap(),
                              t('crm.notices.quoteAcceptedNoJournal'),
                            )
                          }
                        >
                          {t('crm.actions.acceptQuote')}
                        </Button>
                      ) : null}
                      {quote.status === 'sent' && (can(PERMISSIONS.crmQuoteUpdate) || staff) ? (
                        <Button
                          type="button"
                          variant="danger"
                          loading={rejectState.isLoading}
                          onClick={() =>
                            void run(
                              () =>
                                rejectQuote({
                                  id: quote.id,
                                  reason: t('crm.defaultRejectReason'),
                                }).unwrap(),
                              t('crm.notices.quoteRejected'),
                            )
                          }
                        >
                          {t('crm.actions.rejectQuote')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-2 grid gap-1 text-sm">
                    {quote.lines.map((line, index) => (
                      <li key={`${quote.id}-${index}`} dir="ltr">
                        {line.description} · {line.quantity} × {line.unitAmount} = {line.totalAmount}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('crm.sections.followups')}>
            <ul className="grid gap-2">
              {row.followups.length === 0 ? (
                <li className="text-muted text-sm">{t('crm.followups.empty')}</li>
              ) : null}
              {row.followups.map((item) => (
                <li key={item.id} className="border-line flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <div>
                    <StatusBadge value={item.status} options={options.followupStatusOptions} />
                    <span className="ms-2" dir="ltr">
                      {item.dueAt}
                    </span>
                    <p className="mt-1">{item.notes}</p>
                  </div>
                  {item.status === 'open' && (can(PERMISSIONS.crmFollowupManage) || staff) ? (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={completeState.isLoading}
                      onClick={() =>
                        void run(
                          () => completeFollowup(item.id).unwrap().then(() => query.refetch()),
                          t('crm.notices.followupDone'),
                        )
                      }
                    >
                      {t('crm.actions.completeFollowup')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('crm.sections.commissions')}>
            <p className="text-muted text-sm">{t('crm.commissionHint')}</p>
            <ul className="mt-2 grid gap-2">
              {row.commissions.length === 0 ? (
                <li className="text-muted text-sm">{t('crm.commissions.empty')}</li>
              ) : null}
              {row.commissions.map((item) => (
                <li key={item.id} className="text-sm" dir="ltr">
                  {item.currency} {item.amount} · {item.status}
                  {item.isJournalEntry ? null : ` · ${t('crm.notJournal')}`}
                </li>
              ))}
            </ul>
          </Section>

          <Modal open={quoteOpen} onClose={() => setQuoteOpen(false)} title={t('crm.actions.createQuote')}>
            <div className="grid gap-3">
              <Input
                label={t('crm.fields.lineDescription')}
                value={lineDescription}
                onChange={(event) => setLineDescription(event.target.value)}
              />
              <Input
                label={t('crm.fields.quantity')}
                value={lineQuantity}
                onChange={(event) => setLineQuantity(event.target.value)}
                numeric="integer"
              />
              <Input
                label={t('crm.fields.unitAmount')}
                value={lineAmount}
                onChange={(event) => setLineAmount(event.target.value)}
                numeric="decimal"
              />
            </div>
            <ModalActions>
              <Button type="button" variant="secondary" onClick={() => setQuoteOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                loading={quoteState.isLoading}
                onClick={() =>
                  void run(async () => {
                    await createQuote({
                      leadId: row.id,
                      body: {
                        lines: [
                          {
                            description: lineDescription,
                            quantity: Number(lineQuantity),
                            unitAmount: lineAmount,
                          },
                        ],
                      },
                    }).unwrap()
                    setQuoteOpen(false)
                  }, t('crm.notices.quoteCreated'))
                }
              >
                {t('common.save')}
              </Button>
            </ModalActions>
          </Modal>

          <Modal open={followupOpen} onClose={() => setFollowupOpen(false)} title={t('crm.actions.addFollowup')}>
            <div className="grid gap-3">
              <Input
                label={t('crm.fields.dueAt')}
                type="datetime-local"
                value={followupDue}
                onChange={(event) => setFollowupDue(event.target.value)}
              />
              <Textarea
                label={t('crm.fields.notes')}
                value={followupNotes}
                onChange={(event) => setFollowupNotes(event.target.value)}
              />
            </div>
            <ModalActions>
              <Button type="button" variant="secondary" onClick={() => setFollowupOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                loading={followupState.isLoading}
                onClick={() =>
                  void run(async () => {
                    await createFollowup({
                      leadId: row.id,
                      body: {
                        dueAt: new Date(followupDue).toISOString(),
                        notes: followupNotes,
                      },
                    }).unwrap()
                    setFollowupOpen(false)
                  }, t('crm.notices.followupCreated'))
                }
              >
                {t('common.save')}
              </Button>
            </ModalActions>
          </Modal>
        </section>
      )}
    </QueryState>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <dt className="text-muted text-xs font-medium">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium">{children}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-line bg-surface shadow-card grid gap-3 rounded-2xl border p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}
