import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useCrmOptions } from '@/features/crm/hooks/useCrmOptions'
import type { LeadWriteBody } from '@/features/crm/schemas/crm.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  onClose: () => void
  onSubmit: (body: LeadWriteBody) => Promise<void>
}

export function LeadFormDialog({ open, onClose, onSubmit }: Props) {
  const { t, tm } = useTranslation()
  const options = useCrmOptions()
  const branches = useBranchOptions()
  const [branchId, setBranchId] = useState('')
  const [source, setSource] = useState('manual')
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [expectedValue, setExpectedValue] = useState('')
  const [notes, setNotes] = useState('')
  const [websiteReady, setWebsiteReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setError('')
    if (!branchId || contactName.trim().length < 2) {
      setError(t('crm.form.required'))
      return
    }
    setBusy(true)
    try {
      await onSubmit({
        branchId,
        source,
        contactName: contactName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        companyName: companyName.trim() || undefined,
        expectedValue: expectedValue.trim() || undefined,
        notes: notes.trim() || undefined,
        websiteReady,
      })
      onClose()
    } catch (caught) {
      setError(tm(normalizeApiError(caught).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('crm.leads.createTitle')}>
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t('crm.fields.branch')}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[
            { value: '', label: t('common.optional') },
            ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
          ]}
        />
        <Select
          label={t('crm.fields.source')}
          value={source}
          onChange={(event) => setSource(event.target.value)}
          options={options.sourceOptions}
        />
        <Input
          label={t('crm.fields.contactName')}
          value={contactName}
          onChange={(event) => setContactName(event.target.value)}
          required
        />
        <Input
          label={t('crm.fields.companyName')}
          value={companyName}
          onChange={(event) => setCompanyName(event.target.value)}
        />
        <Input
          label={t('crm.fields.email')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          dir="ltr"
        />
        <Input
          label={t('crm.fields.phone')}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          dir="ltr"
        />
        <Input
          label={t('crm.fields.expectedValue')}
          value={expectedValue}
          onChange={(event) => setExpectedValue(event.target.value)}
          numeric="decimal"
          dir="ltr"
        />
        <label className="text-ink flex items-center gap-2 text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={websiteReady}
            onChange={(event) => setWebsiteReady(event.target.checked)}
          />
          {t('crm.fields.websiteReady')}
        </label>
        <div className="md:col-span-2">
          <Textarea label={t('crm.fields.notes')} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>
      </div>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <ModalActions>
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="button" loading={busy} onClick={() => void submit()}>
          {t('common.save')}
        </Button>
      </ModalActions>
    </Modal>
  )
}
