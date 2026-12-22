import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useGetExpenseQuery,
  useUpdateExpenseMutation,
} from '@/features/procurement/api/procurementApi'
import { DeleteExpenseDialog } from '@/features/procurement/components/DeleteExpenseDialog'
import { ExpenseFormDialog } from '@/features/procurement/components/ExpenseFormDialog'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { ExpenseWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

export function ExpenseDetailsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { expenseId = '' } = useParams()
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetExpenseQuery(expenseId, { skip: !expenseId })
  const [updateExpense] = useUpdateExpenseMutation()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useDocumentTitle(query.data?.documentNumber ?? t('procurement.expenses.title'))
  const roleOk = hasAnyRole(roles, procurementDirectoryRoles)
  const canUpdate = can(PERMISSIONS.expenseEdit) || roleOk
  const canDelete = can(PERMISSIONS.expenseDelete) || roleOk

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(d) => !d.id}
      emptyTitle={t('procurement.expenses.notFound')}
    >
      {(expense) => (
        <div className="space-y-6">
          <PageHeader
            title={expense.documentNumber ?? expense.receiptNumber ?? t('procurement.expenses.title')}
            description={expense.description}
            back={{
              to: appConfig.routes.expenses,
              label: t('common.backTo', { name: t('navigation.expenses') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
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
              </div>
            }
          />
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.paymentStatus')}</p>
              {expense.paymentStatus ? (
                <StatusBadge value={expense.paymentStatus} options={options.expensePaymentStatusOptions} />
              ) : (
                <p>{t('common.notSetDash')}</p>
              )}
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.category')}</p>
              <p>{expense.categoryName || expense.categoryCode}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.columns.total')}</p>
              <p dir="ltr">
                {expense.currency} {expense.totalAmount}
              </p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.vehicle')}</p>
              <p dir="ltr">{expense.vehiclePlate || t('common.notSetDash')}</p>
              {expense.vehicleOwnershipType ? (
                <p className="text-muted mt-1 text-xs">
                  {t(`vehicles.ownershipType.${expense.vehicleOwnershipType}`)}
                </p>
              ) : null}
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.supplier')}</p>
              <p>{expense.vendorName || t('common.notSetDash')}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.expenseDate')}</p>
              <p dir="ltr">{expense.expenseDate.slice(0, 10)}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2">
              <p className="text-muted text-sm">{t('procurement.fields.attachment')}</p>
              {expense.attachmentDataUrl?.startsWith('data:image') ? (
                <a
                  href={expense.attachmentDataUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="border-line inline-flex w-fit overflow-hidden rounded-xl border"
                >
                  <img
                    src={expense.attachmentDataUrl}
                    alt={expense.attachmentKey || t('procurement.fields.attachment')}
                    className="max-h-48 max-w-full object-contain"
                  />
                </a>
              ) : expense.attachmentDataUrl ? (
                <a
                  href={expense.attachmentDataUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand text-sm font-medium"
                  dir="ltr"
                >
                  {expense.attachmentKey || t('procurement.fields.attachment')}
                </a>
              ) : (
                <p dir="ltr">{expense.attachmentKey || t('common.notSetDash')}</p>
              )}
            </div>
            <div className="grid gap-2">
              <p className="text-muted text-sm">{t('procurement.fields.additionalImages')}</p>
              {(expense.additionalAttachmentDataUrls ?? []).some((url) => url.startsWith('data:image')) ? (
                <ul className="flex flex-wrap gap-2">
                  {(expense.additionalAttachmentDataUrls ?? []).map((url, index) =>
                    url.startsWith('data:image') ? (
                      <li key={`${url.slice(0, 32)}-${index}`}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="border-line inline-flex overflow-hidden rounded-xl border"
                        >
                          <img
                            src={url}
                            alt={
                              expense.additionalAttachmentKeys?.[index] ||
                              t('procurement.fields.additionalImages')
                            }
                            className="size-24 object-cover"
                          />
                        </a>
                      </li>
                    ) : null,
                  )}
                </ul>
              ) : (expense.additionalAttachmentKeys ?? []).length > 0 ? (
                <ul className="text-sm" dir="ltr">
                  {(expense.additionalAttachmentKeys ?? []).map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              ) : (
                <p>{t('common.notSetDash')}</p>
              )}
            </div>
          </div>

          {editing ? (
            <ExpenseFormDialog
              open
              expense={expense}
              onClose={() => setEditing(false)}
              onSubmit={async (body: ExpenseWriteBody) => {
                await updateExpense({ id: expense.id, body }).unwrap()
                setEditing(false)
              }}
            />
          ) : null}

          <DeleteExpenseDialog
            open={deleting}
            expenseId={expense.id}
            expenseLabel={expense.documentNumber ?? expense.receiptNumber ?? expense.description}
            onClose={() => setDeleting(false)}
            onDeleted={() => navigate(appConfig.routes.expenses)}
          />
        </div>
      )}
    </QueryState>
  )
}
