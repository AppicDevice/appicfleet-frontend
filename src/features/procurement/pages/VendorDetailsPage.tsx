import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { ExpenseIcon } from '@/components/ui/icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useGetVendorQuery,
  useUpdateVendorMutation,
} from '@/features/procurement/api/procurementApi'
import { DeleteVendorDialog } from '@/features/procurement/components/DeleteVendorDialog'
import { VendorFormDialog } from '@/features/procurement/components/VendorFormDialog'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { VendorWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

export function VendorDetailsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { vendorId = '' } = useParams()
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetVendorQuery(vendorId, { skip: !vendorId })
  const [updateVendor] = useUpdateVendorMutation()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useDocumentTitle(query.data?.name ?? t('procurement.vendors.title'))
  const roleOk = hasAnyRole(roles, procurementDirectoryRoles)
  const canUpdate = can(PERMISSIONS.vendorEdit) || roleOk
  const canDelete =
    can(PERMISSIONS.vendorDelete) || can(PERMISSIONS.vendorDisable) || roleOk

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('procurement.vendors.notFound')}
    >
      {(vendor) => (
        <div className="space-y-6">
          <PageHeader
            title={vendor.name}
            description={vendor.vendorCode}
            action={
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`${appConfig.routes.expenses}?vendorId=${encodeURIComponent(vendor.id)}`}
                  className="border-line bg-surface text-ink inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium"
                >
                  <ExpenseIcon className="size-4" />
                  {t('procurement.actions.viewExpenses')}
                </Link>
                {canUpdate ? (
                  <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
                    {t('common.edit')}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button type="button" variant="danger" onClick={() => setDeleting(true)}>
                    {t('common.delete')}
                  </Button>
                ) : null}
                <Link
                  to={appConfig.routes.vendors}
                  className="text-brand self-center text-sm font-medium"
                >
                  {t('common.back')}
                </Link>
              </div>
            }
          />

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('common.status')}</p>
              <StatusBadge value={vendor.status} options={options.vendorStatusOptions} />
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.vatRegisteredShort')}</p>
              <p>{vendor.isVatRegistered ? t('common.yes') : t('common.no')}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.trn')}</p>
              <p dir="ltr">{vendor.taxRegistration || t('common.notSetDash')}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('common.phone')}</p>
              <p dir="ltr">{vendor.phone || t('common.notSetDash')}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('common.email')}</p>
              <p dir="ltr">{vendor.email || t('common.notSetDash')}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.licenseExpiry')}</p>
              <p dir="ltr">
                {vendor.licenseExpiresOn?.slice(0, 10) || t('common.notSetDash')}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.fullAddress')}</p>
              <p>{vendor.addressLine1 || t('common.notSetDash')}</p>
            </div>
            <div className="grid gap-2">
              <p className="text-muted text-sm">{t('procurement.fields.vatCertificate')}</p>
              {vendor.vatCertificateDataUrl?.startsWith('data:image') ? (
                <a
                  href={vendor.vatCertificateDataUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="border-line inline-flex w-fit overflow-hidden rounded-xl border"
                >
                  <img
                    src={vendor.vatCertificateDataUrl}
                    alt={vendor.vatCertificateFileName || t('procurement.fields.vatCertificate')}
                    className="max-h-48 max-w-full object-contain"
                  />
                </a>
              ) : vendor.vatCertificateDataUrl ? (
                <a
                  href={vendor.vatCertificateDataUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand text-sm font-medium"
                  dir="ltr"
                >
                  {vendor.vatCertificateFileName || t('procurement.fields.vatCertificate')}
                </a>
              ) : (
                <p dir="ltr">{vendor.vatCertificateFileName || t('common.notSetDash')}</p>
              )}
            </div>
          </div>

          {vendor.financial ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('procurement.sections.financial')}</h2>
              <dl className="grid gap-2 md:grid-cols-2" dir="ltr">
                <div>
                  <dt>{t('procurement.fields.totalBilled')}</dt>
                  <dd>{vendor.financial.totalBilled}</dd>
                </div>
                <div>
                  <dt>{t('procurement.fields.totalPaid')}</dt>
                  <dd>{vendor.financial.totalPaid}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          {editing ? (
            <VendorFormDialog
              open
              vendor={vendor}
              onClose={() => setEditing(false)}
              onSubmit={async (body: VendorWriteBody) => {
                await updateVendor({ id: vendor.id, body }).unwrap()
                setEditing(false)
              }}
            />
          ) : null}

          <DeleteVendorDialog
            open={deleting}
            vendorId={vendor.id}
            vendorName={vendor.name}
            onClose={() => setDeleting(false)}
            onDeleted={() => navigate(appConfig.routes.vendors)}
          />
        </div>
      )}
    </QueryState>
  )
}
