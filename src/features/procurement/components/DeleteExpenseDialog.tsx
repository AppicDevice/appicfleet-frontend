import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useDeleteExpenseMutation } from '@/features/procurement/api/procurementApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

/** Confirms a soft delete — the expense stays in the database with deletedAt set. */
export function DeleteExpenseDialog({
  open,
  expenseId,
  expenseLabel,
  onClose,
  onDeleted,
}: {
  open: boolean
  expenseId: string
  expenseLabel: string
  onClose: () => void
  onDeleted?: () => void
}) {
  const { t, tm } = useTranslation()
  const [deleteExpense] = useDeleteExpenseMutation()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await deleteExpense(expenseId).unwrap()
      onDeleted?.()
      onClose()
    } catch (err) {
      setError(normalizeApiError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t('procurement.expenses.delete.title')}
      description={t('procurement.expenses.delete.description', { name: expenseLabel })}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <p className="text-muted text-sm">{t('procurement.expenses.delete.softHint')}</p>
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="danger" loading={submitting} onClick={() => void onConfirm()}>
            {t('procurement.expenses.delete.submit')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
