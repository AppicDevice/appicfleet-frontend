import { useState } from 'react'
import { useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetLpoQuery, useLpoActionMutation } from '@/features/procurement/api/procurementApi'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

export function LpoDetailsPage() {
  const { t } = useTranslation()
  const { lpoId = '' } = useParams()
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetLpoQuery(lpoId, { skip: !lpoId })
  const [action, actionState] = useLpoActionMutation()
  const [receivedAt, setReceivedAt] = useState(todayDateInput())
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [condition, setCondition] = useState('good')
  const [overReceiveApproved, setOverReceiveApproved] = useState(false)
  useDocumentTitle(query.data?.documentNumber ?? t('procurement.lpos.title'))
  const roleOk = hasAnyRole(roles, procurementDirectoryRoles)
  const canReceive = ['approved', 'sent', 'partially_received'].includes(query.data?.status ?? '')

  return (
    <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => !d.id} emptyTitle={t('procurement.lpos.notFound')}>
      {(lpo) => (
        <div className="space-y-6">
          <PageHeader
            title={lpo.documentNumber ?? t('procurement.draftLabel')}
            description={lpo.vendorName}
            back={{
              to: appConfig.routes.lpos,
              label: t('common.backTo', { name: t('navigation.purchaseOrders') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {lpo.status === 'draft' && (can(PERMISSIONS.lpoSubmit) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'submit' })}>{t('procurement.actions.submit')}</Button>
                ) : null}
                {lpo.status === 'pending_approval' && (can(PERMISSIONS.lpoApprove) || roleOk) ? (
                  <>
                    <Button disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'approve' })}>{t('procurement.actions.approve')}</Button>
                    <Button variant="ghost" disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'reject', body: { reason: 'Rejected from UI' } })}>{t('procurement.actions.reject')}</Button>
                  </>
                ) : null}
                {lpo.status === 'approved' && (can(PERMISSIONS.lpoEdit) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'send' })}>{t('procurement.actions.send')}</Button>
                ) : null}
                {['approved', 'sent', 'partially_received', 'received'].includes(lpo.status) && (can(PERMISSIONS.lpoApprove) || roleOk) ? (
                  <Button variant="ghost" disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'close' })}>{t('procurement.actions.close')}</Button>
                ) : null}
                {lpo.status !== 'cancelled' && lpo.status !== 'closed' && (can(PERMISSIONS.lpoCancel) || roleOk) ? (
                  <Button variant="ghost" disabled={actionState.isLoading} onClick={() => void action({ id: lpo.id, action: 'cancel', body: { reason: 'Cancelled from UI' } })}>{t('procurement.actions.cancel')}</Button>
                ) : null}
              </div>
            }
          />
          <div className="grid gap-4 md:grid-cols-3">
            <div><p className="text-muted text-sm">{t('common.status')}</p><StatusBadge value={lpo.status} options={options.lpoStatusOptions} /></div>
            <div><p className="text-muted text-sm">{t('procurement.columns.total')}</p><p dir="ltr">{lpo.currency} {lpo.totalAmount}</p></div>
            <div><p className="text-muted text-sm">{t('procurement.fields.approvalLevel')}</p><p>{lpo.approvalLevel ?? t('common.notSet')}</p></div>
          </div>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('procurement.sections.lines')}</h2>
            <ul className="space-y-2">
              {lpo.lines.map((line) => (
                <li key={line.id} className="border-border flex justify-between gap-3 border-b py-2">
                  <span>{line.description} × {line.quantity} ({t('procurement.fields.received')}: {line.receivedQuantity ?? 0})</span>
                  <span dir="ltr">{line.lineTotal}</span>
                </li>
              ))}
            </ul>
          </section>
          {canReceive && (can(PERMISSIONS.lpoEdit) || roleOk) ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">{t('procurement.sections.receiving')}</h2>
              <div className="grid gap-3 md:grid-cols-3">
                <Input label={t('procurement.fields.receivedAt')} type="date" value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)} dir="ltr" />
                <Select
                  label={t('procurement.fields.condition')}
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                  options={[
                    { value: 'good', label: t('procurement.receiptCondition.good') },
                    { value: 'damaged', label: t('procurement.receiptCondition.damaged') },
                    { value: 'rejected', label: t('procurement.receiptCondition.rejected') },
                  ]}
                />
                <Select
                  label={t('procurement.fields.overReceiveApproved')}
                  value={overReceiveApproved ? 'yes' : 'no'}
                  onChange={(event) => setOverReceiveApproved(event.target.value === 'yes')}
                  options={[
                    { value: 'no', label: t('common.no') },
                    { value: 'yes', label: t('common.yes') },
                  ]}
                />
              </div>
              {lpo.lines.map((line) => (
                <Input
                  key={line.id}
                  label={`${line.description} (${t('procurement.fields.remaining')}: ${Math.max(0, line.quantity - (line.receivedQuantity ?? 0))})`}
                  value={quantities[line.id] ?? ''}
                  onChange={(event) => setQuantities((current) => ({ ...current, [line.id]: event.target.value }))}
                  numeric="decimal"
                  dir="ltr"
                />
              ))}
              <Button
                disabled={actionState.isLoading}
                onClick={() =>
                  void action({
                    id: lpo.id,
                    action: 'receive',
                    body: {
                      receivedAt: new Date(`${receivedAt}T00:00:00.000Z`).toISOString(),
                      overReceiveApproved,
                      lines: lpo.lines
                        .map((line) => ({
                          lpoLineId: line.id,
                          quantity: Number(quantities[line.id] || 0),
                          condition,
                        }))
                        .filter((line) => line.quantity > 0),
                    },
                  })
                }
              >
                {t('procurement.actions.receive')}
              </Button>
            </section>
          ) : null}
          {lpo.receipts?.length ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('procurement.sections.receipts')}</h2>
              <ul className="space-y-2">
                {lpo.receipts.map((receipt) => (
                  <li key={receipt.id} className="border-border border-b py-2 text-sm">
                    <span>{receipt.documentNumber}</span>
                    <span className="text-muted ms-2" dir="ltr">{receipt.receivedAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('procurement.sections.timeline')}</h2>
            <ul className="space-y-2">
              {lpo.history.map((event) => (
                <li key={event.id} className="border-border border-b py-2 text-sm">
                  <StatusBadge value={event.toStatus} options={options.lpoStatusOptions} />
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
