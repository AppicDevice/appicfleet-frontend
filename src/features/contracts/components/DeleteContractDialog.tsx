import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useDeleteContractMutation } from '@/features/contracts/api/contractsApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

function isLiveContractStatus(status?: string): boolean {
  return status === 'active' || status === 'suspended'
}

/** Confirms a soft delete — the contract stays in the database and moves to Trash. */
export function DeleteContractDialog({
  open,
  contractId,
  contractNumber,
  status,
  onClose,
  onDeleted,
}: {
  open: boolean
  contractId: string
  contractNumber: string
  status?: string
  onClose: () => void
  onDeleted?: () => void
}) {
  const { t, tm } = useTranslation()
  const [deleteContract] = useDeleteContractMutation()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const isLive = isLiveContractStatus(status)

  const onConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await deleteContract(contractId).unwrap()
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
      title={t('contracts.delete.title')}
      description={t('contracts.delete.description', { name: contractNumber })}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="danger" loading={submitting} onClick={() => void onConfirm()}>
            {t('contracts.delete.submit')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
