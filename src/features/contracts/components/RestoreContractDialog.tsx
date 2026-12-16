import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useRestoreContractMutation } from '@/features/contracts/api/contractsApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

/** Confirms restoring a trashed contract back to the Active list. */
export function RestoreContractDialog({
  open,
  contractId,
  contractNumber,
  onClose,
  onRestored,
}: {
  open: boolean
  contractId: string
  contractNumber: string
  onClose: () => void
  onRestored?: () => void
}) {
  const { t, tm } = useTranslation()
  const [restoreContract] = useRestoreContractMutation()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await restoreContract(contractId).unwrap()
      onRestored?.()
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
      title={t('contracts.restore.title')}
      description={t('contracts.restore.description', { name: contractNumber })}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <p className="text-muted text-sm">{t('contracts.restore.hint')}</p>
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button type="button" loading={submitting} onClick={() => void onConfirm()}>
            {t('contracts.restore.submit')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
