import { useEffect, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useRunAccountingArchitectureActionMutation } from '@/features/accounting/api/accountingApi'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  onClose: () => void
}

export function ProvisionLedgerDialog({ open, onClose }: Props) {
  const { t } = useTranslation()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: open && !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const [error, setError] = useState<string>()
  const [runAction, state] = useRunAccountingArchitectureActionMutation()

  useEffect(() => {
    if (!open) return
    setLegalEntityId('')
    setError(undefined)
  }, [open])

  async function submit() {
    if (!legalEntityId) {
      setError(t('accounting.architecture.form.legalEntityRequired'))
      return
    }
    setError(undefined)
    try {
      await runAction({
        action: 'provision',
        body: {
          legalEntityId,
          organizationId: organizationScope.organizationId,
          syncBranches: true,
          consolidationEnabled: true,
        },
      }).unwrap()
      onClose()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <Modal
      open={open}
      title={t('accounting.architecture.provisionTitle')}
      description={t('accounting.architecture.provisionDescription')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Select
          label={t('accounting.fields.legalEntity')}
          value={legalEntityId}
          required
          onChange={(event) => setLegalEntityId(event.target.value)}
          options={[
            { value: '', label: t('accounting.architecture.form.legalEntityPlaceholder') },
            ...legalEntities.options,
          ]}
        />
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={state.isLoading}>
            {t('accounting.architecture.actions.provision')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
