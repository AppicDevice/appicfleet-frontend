import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useDeleteVendorMutation } from '@/features/procurement/api/procurementApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

/** Confirms a soft delete — the supplier stays in the database with deletedAt set. */
export function DeleteVendorDialog({
  open,
  vendorId,
  vendorName,
  onClose,
  onDeleted,
}: {
  open: boolean
  vendorId: string
  vendorName: string
  onClose: () => void
  onDeleted?: () => void
}) {
  const { t, tm } = useTranslation()
  const [deleteVendor] = useDeleteVendorMutation()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await deleteVendor(vendorId).unwrap()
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
      title={t('procurement.vendors.delete.title')}
      description={t('procurement.vendors.delete.description', { name: vendorName })}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <p className="text-muted text-sm">{t('procurement.vendors.delete.softHint')}</p>
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="danger" loading={submitting} onClick={() => void onConfirm()}>
            {t('procurement.vendors.delete.submit')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
