import { useState } from 'react'
import { useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCreateApPaymentMutation,
  useGetVendorBillQuery,
  useVendorBillActionMutation,
} from '@/features/procurement/api/procurementApi'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

export function VendorBillDetailsPage() {
  const { t } = useTranslation()
  const { billId = '' } = useParams()
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetVendorBillQuery(billId, { skip: !billId })
  const [action, actionState] = useVendorBillActionMutation()
  const [pay, payState] = useCreateApPaymentMutation()
  const [creditAmount, setCreditAmount] = useState('')
  const [creditReason, setCreditReason] = useState('')
  useDocumentTitle(query.data?.documentNumber ?? t('procurement.vendorBills.title'))
  const roleOk = hasAnyRole(roles, procurementDirectoryRoles)

  return (
    <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => !d.id} emptyTitle={t('procurement.vendorBills.notFound')}>
      {(bill) => (
        <div className="space-y-6">
          <PageHeader
            title={bill.documentNumber ?? t('procurement.draftLabel')}
            description={bill.vendorName}
            back={{
              to: appConfig.routes.vendorBills,
              label: t('common.backTo', { name: t('navigation.vendorBills') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {bill.status === 'draft' && (can(PERMISSIONS.vendorBillEdit) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: bill.id, action: 'submit' })}>{t('procurement.actions.submit')}</Button>
                ) : null}
                {bill.status === 'pending_review' && (can(PERMISSIONS.vendorBillApprove) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: bill.id, action: 'approve' })}>{t('procurement.actions.approve')}</Button>
                ) : null}
                {bill.status === 'approved' && (can(PERMISSIONS.vendorBillPost) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: bill.id, action: 'post' })}>{t('procurement.actions.post')}</Button>
                ) : null}
                {bill.status === 'posted' && Number(bill.outstandingAmount) > 0 && (can(PERMISSIONS.apPaymentCreate) || roleOk) ? (
                  <Button
                    disabled={payState.isLoading}
                    onClick={() =>
                      void pay({
                        vendorId: bill.vendorId,
                        amount: bill.outstandingAmount,
                        paymentDate: new Date(`${todayDateInput()}T00:00:00.000Z`).toISOString(),
                        method: 'bank_transfer',
                        allocations: [{ vendorBillId: bill.id, amount: bill.outstandingAmount }],
                      }).then(() => query.refetch())
                    }
                  >
                    {t('procurement.actions.pay')}
                  </Button>
                ) : null}
              </div>
            }
          />
          <div className="grid gap-4 md:grid-cols-4">
            <div><p className="text-muted text-sm">{t('common.status')}</p><StatusBadge value={bill.status} options={options.billStatusOptions} /></div>
            <div><p className="text-muted text-sm">{t('procurement.columns.outstanding')}</p><p dir="ltr">{bill.outstandingAmount}</p></div>
            <div><p className="text-muted text-sm">{t('procurement.fields.paymentStatus')}</p><StatusBadge value={bill.paymentStatus} options={options.paymentStatusOptions} /></div>
            <div><p className="text-muted text-sm">{t('procurement.fields.matchResult')}</p><p>{bill.matchResult ?? t('common.notSet')}</p></div>
          </div>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('procurement.sections.lines')}</h2>
            <ul className="space-y-2">
              {bill.lines.map((line) => (
                <li key={line.id} className="border-border flex justify-between gap-3 border-b py-2">
                  <span>{line.description}</span>
                  <span dir="ltr">{line.lineTotal}</span>
                </li>
              ))}
            </ul>
          </section>
          {bill.status === 'posted' && (can(PERMISSIONS.vendorBillEdit) || roleOk) ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">{t('procurement.sections.creditNote')}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <Input label={t('procurement.fields.amount')} value={creditAmount} onChange={(event) => setCreditAmount(event.target.value)} numeric="decimal" dir="ltr" />
                <Input label={t('procurement.fields.reason')} value={creditReason} onChange={(event) => setCreditReason(event.target.value)} />
              </div>
              <Button
                variant="secondary"
                disabled={actionState.isLoading}
                onClick={() =>
                  void action({
                    id: bill.id,
                    action: 'credit-note',
                    body: { amount: creditAmount, reason: creditReason || 'Supplier credit note' },
                  })
                }
              >
                {t('procurement.actions.creditNote')}
              </Button>
              {bill.creditNotes?.length ? (
                <ul className="space-y-2">
                  {bill.creditNotes.map((note) => (
                    <li key={note.id} className="border-border border-b py-2 text-sm">
                      {note.documentNumber} · {note.amount} · {note.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('procurement.sections.timeline')}</h2>
            <ul className="space-y-2">
              {bill.history.map((event) => (
                <li key={event.id} className="border-border border-b py-2 text-sm">
                  <StatusBadge value={event.toStatus} options={options.billStatusOptions} />
                  <span className="text-muted ms-2" dir="ltr">{event.createdAt}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </QueryState>
  )
}
