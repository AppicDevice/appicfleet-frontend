import { useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles, vehicleDirectoryRoles } from '@/app/router/access'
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
import { useGetWorkOrderQuery, useWorkOrderActionMutation } from '@/features/procurement/api/procurementApi'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

export function WorkOrderDetailsPage() {
  const { t } = useTranslation()
  const { workOrderId = '' } = useParams()
  const location = useLocation()
  const fromFleet = location.pathname.startsWith(appConfig.routes.vehicleService)
  const listPath = fromFleet ? appConfig.routes.vehicleService : appConfig.routes.service
  const listLabel = fromFleet ? t('navigation.vehicleService') : t('navigation.service')
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetWorkOrderQuery(workOrderId, { skip: !workOrderId })
  const [action, actionState] = useWorkOrderActionMutation()
  const [scheduling, setScheduling] = useState(false)
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  useDocumentTitle(
    query.data?.documentNumber ??
      (fromFleet ? t('vehicles.service.title') : t('procurement.service.title')),
  )
  const roleOk =
    hasAnyRole(roles, procurementDirectoryRoles) || hasAnyRole(roles, vehicleDirectoryRoles)

  return (
    <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => !d.id} emptyTitle={t('procurement.service.notFound')}>
      {(order) => (
        <div className="space-y-6">
          <PageHeader
            title={order.documentNumber ?? t('procurement.draftLabel')}
            description={order.vehiclePlate}
            back={{
              to: listPath,
              label: t('common.backTo', { name: listLabel }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {(order.status === 'draft' ||
                  order.status === 'requested' ||
                  order.status === 'approved') &&
                (can(PERMISSIONS.serviceSchedule) || roleOk) ? (
                  <Button disabled={actionState.isLoading} onClick={() => setScheduling(true)}>
                    {t('procurement.actions.schedule')}
                  </Button>
                ) : null}
                {order.status === 'scheduled' && (can(PERMISSIONS.serviceEdit) || roleOk) ? (
                  <Button
                    disabled={actionState.isLoading}
                    onClick={() => void action({ id: order.id, action: 'start' })}
                  >
                    {t('procurement.actions.start')}
                  </Button>
                ) : null}
                {(order.status === 'in_progress' || order.status === 'waiting_for_parts') &&
                (can(PERMISSIONS.serviceComplete) || roleOk) ? (
                  <Button
                    disabled={actionState.isLoading}
                    onClick={() => void action({ id: order.id, action: 'complete', body: {} })}
                  >
                    {t('procurement.actions.complete')}
                  </Button>
                ) : null}
              </div>
            }
          />
          <div className="grid gap-4 md:grid-cols-3">
            <div><p className="text-muted text-sm">{t('common.status')}</p><StatusBadge value={order.status} options={options.workOrderStatusOptions} /></div>
            <div><p className="text-muted text-sm">{t('procurement.fields.priority')}</p><StatusBadge value={order.priority} options={options.priorityOptions} /></div>
            <div><p className="text-muted text-sm">{t('procurement.fields.estimatedCost')}</p><p dir="ltr">{order.currency} {order.estimatedCost}</p></div>
          </div>
          {order.description ? (
            <section className="space-y-1">
              <h2 className="text-lg font-semibold">{t('procurement.fields.description')}</h2>
              <p className="text-sm whitespace-pre-wrap">{order.description}</p>
            </section>
          ) : null}
          {(order.attachments?.length ?? 0) > 0 ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('procurement.fields.attachments')}</h2>
              <ul className="flex flex-wrap gap-3">
                {order.attachments.map((file, index) => {
                  const isImage = Boolean(
                    file.dataUrl?.startsWith('data:image') ||
                      file.mimeType?.startsWith('image/'),
                  )
                  return (
                    <li
                      key={`${file.fileName}-${index}`}
                      className="border-line flex max-w-full items-center gap-2 rounded-lg border p-2 text-sm"
                    >
                      {isImage && file.dataUrl ? (
                        <a href={file.dataUrl} target="_blank" rel="noreferrer" className="shrink-0">
                          <img
                            src={file.dataUrl}
                            alt={file.fileName}
                            className="size-16 rounded object-cover"
                          />
                        </a>
                      ) : file.dataUrl ? (
                        <a
                          href={file.dataUrl}
                          target="_blank"
                          rel="noreferrer"
                          download={file.fileName}
                          className="text-brand font-medium"
                          dir="ltr"
                        >
                          {file.fileName}
                        </a>
                      ) : (
                        <span dir="ltr">{file.fileName}</span>
                      )}
                      {isImage ? (
                        <span className="text-muted min-w-0 max-w-40 truncate" dir="ltr">
                          {file.fileName}
                        </span>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('procurement.sections.timeline')}</h2>
            <ul className="space-y-2">
              {order.history.map((event) => (
                <li key={event.id} className="border-border border-b py-2 text-sm">
                  <StatusBadge value={event.toStatus} options={options.workOrderStatusOptions} />
                  <span className="text-muted ms-2" dir="ltr">{event.createdAt}</span>
                </li>
              ))}
            </ul>
          </section>
          <Modal open={scheduling} onClose={() => setScheduling(false)} title={t('procurement.actions.schedule')}>
            <div className="grid gap-3 md:grid-cols-2">
              <Input label={t('procurement.fields.downtimeStartsAt')} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} dir="ltr" />
              <Input label={t('procurement.fields.downtimeEndsAt')} type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} dir="ltr" />
            </div>
            <ModalActions>
              <Button variant="ghost" onClick={() => setScheduling(false)}>{t('common.cancel')}</Button>
              <Button
                disabled={!startsAt || !endsAt || actionState.isLoading}
                onClick={() => {
                  const start = new Date(startsAt).toISOString()
                  const end = new Date(endsAt).toISOString()
                  void action({
                    id: order.id,
                    action: 'schedule',
                    body: { scheduledAt: start, downtimeStartsAt: start, downtimeEndsAt: end },
                  }).then(() => setScheduling(false))
                }}
              >
                {t('common.save')}
              </Button>
            </ModalActions>
          </Modal>
        </div>
      )}
    </QueryState>
  )
}
