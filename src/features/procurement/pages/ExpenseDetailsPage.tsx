import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PERMISSIONS, procurementDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useExpenseActionMutation,
  useGetExpenseQuery,
  useUpdateExpenseMutation,
} from '@/features/procurement/api/procurementApi'
import { DeleteExpenseDialog } from '@/features/procurement/components/DeleteExpenseDialog'
import { ExpenseFormDialog } from '@/features/procurement/components/ExpenseFormDialog'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { ExpenseWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function ExpenseDetailsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { expenseId = '' } = useParams()
  const options = useProcurementOptions()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const query = useGetExpenseQuery(expenseId, { skip: !expenseId })
  const [updateExpense] = useUpdateExpenseMutation()
  const [action, actionState] = useExpenseActionMutation()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payType, setPayType] = useState('cash')
  const [error, setError] = useState('')
  useDocumentTitle(query.data?.documentNumber ?? t('procurement.expenses.title'))
  const roleOk = hasAnyRole(roles, procurementDirectoryRoles)
  const canUpdate = can(PERMISSIONS.expenseEdit) || roleOk
  const canDelete = can(PERMISSIONS.expenseDelete) || roleOk
  const canSubmit = can(PERMISSIONS.expenseSubmit) || canUpdate
  const canApprove = can(PERMISSIONS.expenseApprove) || roleOk
  const canPost = can(PERMISSIONS.expensePost) || roleOk

  const run = async (name: string, body?: unknown) => {
    setError('')
    try {
      await action({ id: expenseId, action: name, body }).unwrap()
    } catch (caught) {
      setError(normalizeApiError(caught).message || t('procurement.form.saveFailed'))
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(d) => !d.id}
      emptyTitle={t('procurement.expenses.notFound')}
    >
      {(expense) => {
        const status = expense.status ?? 'posted'
        const editable = status === 'draft' || status === 'rejected'
        return (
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
                {(status === 'draft' || status === 'rejected') && canSubmit ? (
                  <Button disabled={actionState.isLoading} onClick={() => void run('submit')}>
                    {t('procurement.actions.submit')}
                  </Button>
                ) : null}
                {status === 'submitted' && canApprove ? (
                  <Button disabled={actionState.isLoading} onClick={() => void run('approve')}>
                    {t('procurement.actions.approve')}
                  </Button>
                ) : null}
                {status === 'approved' && canPost ? (
                  <Button disabled={actionState.isLoading} onClick={() => void run('post')}>
                    {t('procurement.actions.post')}
                  </Button>
                ) : null}
                {canUpdate && editable ? (
                  <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
                    {t('common.edit')}
                  </Button>
                ) : null}
                {canDelete && status !== 'posted' ? (
                  <Button type="button" variant="danger" onClick={() => setDeleting(true)}>
                    {t('common.delete')}
                  </Button>
                ) : null}
              </div>
            }
          />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {expense.rejectionReason ? (
            <Alert tone="danger">
              {t('procurement.expenses.rejectionReason')}: {expense.rejectionReason}
            </Alert>
          ) : null}
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <p className="text-muted text-sm">{t('common.status')}</p>
              <StatusBadge value={status} options={options.expenseStatusOptions} />
            </div>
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
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.amountExVat')}</p>
              <p dir="ltr">{expense.taxableAmount ?? expense.amount}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.vat')}</p>
              <p dir="ltr">{expense.taxAmount}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.fields.taxCode')}</p>
              <p>{expense.taxCode || t('common.notSetDash')}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('procurement.columns.outstanding')}</p>
              <p dir="ltr">{expense.outstandingAmount ?? expense.totalAmount}</p>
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

          {status === 'submitted' && canApprove ? (
            <div className="grid gap-2 md:max-w-lg">
              <Textarea
                label={t('procurement.expenses.rejectionReason')}
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
              />
              <Button
                type="button"
                variant="danger"
                disabled={!rejectReason.trim() || actionState.isLoading}
                onClick={() => void run('reject', { reason: rejectReason.trim() })}
              >
                {t('procurement.actions.reject')}
              </Button>
            </div>
          ) : null}

          {status === 'posted' && expense.paymentStatus !== 'paid' && canPost ? (
            <div className="grid gap-2 md:max-w-lg">
              <Input
                label={t('procurement.expenses.payAmount')}
                value={payAmount || expense.outstandingAmount || ''}
                onChange={(event) => setPayAmount(event.target.value)}
                numeric="decimal"
                dir="ltr"
              />
              <Select
                label={t('procurement.fields.paymentType')}
                value={payType}
                onChange={(event) => setPayType(event.target.value)}
                options={options.expensePaymentTypeOptions}
              />
              <Button
                type="button"
                disabled={actionState.isLoading}
                onClick={() =>
                  void run('pay', {
                    amount: payAmount || expense.outstandingAmount,
                    paymentType: payType,
                  })
                }
              >
                {t('procurement.expenses.recordPayment')}
              </Button>
            </div>
          ) : null}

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

          {(expense.history ?? []).length > 0 ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">{t('procurement.sections.timeline')}</h2>
              <ul className="space-y-2">
                {(expense.history ?? []).map((event) => (
                  <li key={event.id} className="border-border border-b py-2 text-sm">
                    <StatusBadge value={event.toStatus} options={options.expenseStatusOptions} />
                    {event.reason ? <span className="text-muted ms-2">{event.reason}</span> : null}
                    <span className="text-muted ms-2" dir="ltr">{event.createdAt}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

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
        )
      }}
    </QueryState>
  )
}
