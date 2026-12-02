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
                <Link to={appConfig.routes.expenses} className="text-brand self-center text-sm font-medium">
                  {t('common.back')}
                </Link>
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
