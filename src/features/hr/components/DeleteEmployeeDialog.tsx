import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useDeleteEmployeeMutation } from '@/features/hr/api/hrApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function DeleteEmployeeDialog({
  open,
  employeeId,
  employeeName,
  onClose,
}: {
  open: boolean
  employeeId: string
  employeeName: string
  onClose: () => void
}) {
  const { t, tm } = useTranslation()
  const [deleteEmployee] = useDeleteEmployeeMutation()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await deleteEmployee(employeeId).unwrap()
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t('hr.employees.delete.title')}
      description={t('hr.employees.delete.description', { name: employeeName })}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={submitting}
            onClick={() => void onConfirm()}
          >
            {t('hr.employees.delete.submit')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
