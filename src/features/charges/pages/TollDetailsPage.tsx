import { useState } from 'react'
import { useParams } from 'react-router'
import { PERMISSIONS, chargesDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetTollQuery, useTollActionMutation } from '@/features/charges/api/chargesApi'
import { useChargesOptions } from '@/features/charges/hooks/useChargesOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { formatInZone } from '@/features/bookings/utils/zonedTime'
import { operationalTimeZone } from '@/features/bookings/utils/operationalTime'

export function TollDetailsPage() {
  const { t, locale } = useTranslation()
  const { tollId = '' } = useParams()
  const options = useChargesOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetTollQuery(tollId, { skip: !tollId })
  const branches = useBranchOptions({ organizationId: query.data?.organizationId })
  const [action, actionState] = useTollActionMutation()
  const [reviewOpen, setReviewOpen] = useState(false)
  const [contractId, setContractId] = useState('')
  const [customerId, setCustomerId] = useState('')
  useDocumentTitle(query.data?.documentNumber ?? t('charges.tolls.title'))
  const roleOk = hasAnyRole(roles, chargesDirectoryRoles)

  return (
    <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => !d.id} emptyTitle={t('charges.tolls.notFound')}>
      {(toll) => (
        <div className="space-y-6">
          <PageHeader
            title={toll.documentNumber ?? toll.externalReference}
            description={toll.description}
            back={{
              to: appConfig.routes.tolls,
              label: t('common.backTo', { name: t('navigation.tolls') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {['imported', 'pending_review'].includes(toll.status) &&
                (can(PERMISSIONS.tollReview) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => setReviewOpen(true)}>
                    {t('charges.actions.review')}
                  </Button>
                ) : null}
                {toll.status === 'assigned' && (can(PERMISSIONS.tollApprove) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: toll.id, action: 'approve' })}>{t('charges.actions.approve')}</Button>
                ) : null}
                {toll.status === 'approved' && (can(PERMISSIONS.tollRecover) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => void action({ id: toll.id, action: 'recover', body: { policy: 'exact' } })}>{t('charges.actions.recover')}</Button>
                ) : null}
              </div>
            }
          />
          <div className="grid gap-4 md:grid-cols-3">
            <div><p className="text-muted text-sm">{t('common.status')}</p><StatusBadge value={toll.status} options={options.tollStatusOptions} /></div>
            <div><p className="text-muted text-sm">{t('charges.fields.amount')}</p><p dir="ltr">{toll.currency} {toll.amount}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.provider')}</p><p>{toll.provider}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.vehicle')}</p><p dir="ltr">{toll.vehiclePlate ?? '—'}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.customer')}</p><p>{toll.customerName ?? '—'}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.eventAt')}</p><p dir="ltr">{formatInZone(toll.eventAt, operationalTimeZone(undefined, branches.timezoneById.get(toll.branchId)), locale)}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.externalReference')}</p><p dir="ltr">{toll.externalReference}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.gate')}</p><p>{toll.gate ?? '—'}</p></div>
            <div><p className="text-muted text-sm">{t('charges.fields.assignmentResolution')}</p><p>{toll.assignmentResolution}</p></div>
          </div>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('charges.sections.timeline')}</h2>
            <ul className="space-y-2">
              {(toll.history ?? []).map((event) => (
                <li key={event.id} className="border-border border-b py-2 text-sm">
                  <StatusBadge value={event.toStatus} options={options.tollStatusOptions} />
                  <span className="text-muted ms-2" dir="ltr">{event.createdAt}</span>
                </li>
              ))}
            </ul>
          </section>
          <Modal open={reviewOpen} onClose={() => setReviewOpen(false)} title={t('charges.actions.review')}>
            <div className="grid gap-3">
              <p className="text-muted text-sm">{t('charges.review.custodyHint')}</p>
              <Input label={t('charges.fields.contractId')} value={contractId} onChange={(e) => setContractId(e.target.value)} dir="ltr" />
              <Input label={t('charges.fields.customerId')} value={customerId} onChange={(e) => setCustomerId(e.target.value)} dir="ltr" />
            </div>
            <ModalActions>
              <Button variant="ghost" onClick={() => setReviewOpen(false)}>{t('common.cancel')}</Button>
              <Button
                disabled={actionState.isLoading}
                onClick={() => {
                  const body: { contractId?: string; customerId?: string } = {}
                  if (contractId.trim()) body.contractId = contractId.trim()
                  if (customerId.trim()) body.customerId = customerId.trim()
                  void action({ id: toll.id, action: 'review', body }).then(() => setReviewOpen(false))
                }}
              >
                {t('charges.actions.review')}
              </Button>
            </ModalActions>
          </Modal>
        </div>
      )}
    </QueryState>
  )
}
