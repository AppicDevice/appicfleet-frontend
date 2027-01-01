import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useGetContractsQuery } from '@/features/contracts/api/contractsApi'
import { useGetCustomersQuery } from '@/features/customers/api/customersApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import type { InvoiceWriteBody } from '@/features/finance/schemas/finance.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type Props = {
  open: boolean
  onClose: () => void
  onSubmit: (body: InvoiceWriteBody) => Promise<void>
}

export function InvoiceCreateDialog({ open, onClose, onSubmit }: Props) {
  const { t, tm } = useTranslation()
  const options = useFinanceOptions()
  const organizationScope = useOrganizationScope()
  const customersQuery = useGetCustomersQuery({ page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' })
  const [customerId, setCustomerId] = useState('')
  const [contractId, setContractId] = useState('')
  const [kind, setKind] = useState('rental')
  const [documentDate, setDocumentDate] = useState(todayDateInput())
  const [dueDate, setDueDate] = useState(todayDateInput())
  const [description, setDescription] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [discountAmount, setDiscountAmount] = useState('0.00')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const contractsQuery = useGetContractsQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, customerId, organizationId: organizationScope.organizationId },
    { skip: !customerId || organizationScope.needsOrganization },
  )

  useEffect(() => {
    if (!open) return
    setCustomerId('')
    setContractId('')
    setKind('rental')
    setDocumentDate(todayDateInput())
    setDueDate(todayDateInput())
    setDescription('')
    setQuantity('1')
    setUnitPrice('')
    setDiscountAmount('0.00')
    setNotes('')
    setError('')
    setBusy(false)
  }, [open])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!customerId || !contractId || !description.trim() || !unitPrice.trim()) {
      setError(t('finance.form.required'))
      return
    }
    setBusy(true)
    try {
      await onSubmit({
        customerId,
        contractId,
        kind,
        documentDate: new Date(`${documentDate}T00:00:00.000Z`).toISOString(),
        dueDate: new Date(`${dueDate}T00:00:00.000Z`).toISOString(),
        notes: notes || undefined,
        lines: [
          {
            description,
            quantity: Number(quantity) || 1,
            unitPrice,
            discountAmount,
          },
        ],
      })
      onClose()
    } catch (caught) {
      setError(tm(normalizeApiError(caught).message) || t('finance.form.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} size="medium" title={t('finance.invoices.createTitle')} onClose={onClose}>
      <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Select
          label={t('finance.fields.customer')}
          required
          value={customerId}
          onChange={(event) => {
            setCustomerId(event.target.value)
            setContractId('')
          }}
          options={[
            { value: '', label: t('finance.payments.selectCustomer') },
            ...(customersQuery.data?.items ?? []).map((item) => ({ value: item.id, label: item.displayName })),
          ]}
        />
        <Select
          label={t('finance.columns.contractId')}
          required
          value={contractId}
          onChange={(event) => setContractId(event.target.value)}
          options={[
            { value: '', label: t('common.notSet') },
            ...(contractsQuery.data?.items ?? []).map((item) => ({
              value: item.id,
              label: item.contractNumber,
            })),
          ]}
        />
        <Select
          label={t('finance.fields.kind')}
          required
          value={kind}
          onChange={(event) => setKind(event.target.value)}
          options={options.invoiceKindOptions}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('finance.fields.documentDate')}
            required
            type="date"
            value={documentDate}
            onChange={(event) => setDocumentDate(event.target.value)}
            dir="ltr"
          />
          <Input
            label={t('finance.fields.dueDate')}
            required
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            dir="ltr"
          />
        </div>
        <Input
          label={t('finance.fields.lineDescription')}
          required
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label={t('finance.fields.quantity')}
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            numeric="integer"
            dir="ltr"
          />
          <Input
            label={t('finance.fields.unitPrice')}
            required
            value={unitPrice}
            onChange={(event) => setUnitPrice(event.target.value)}
            numeric="decimal"
            dir="ltr"
          />
          <Input
            label={t('finance.fields.discount')}
            value={discountAmount}
            onChange={(event) => setDiscountAmount(event.target.value)}
            numeric="decimal"
            dir="ltr"
          />
        </div>
        <Textarea label={t('finance.fields.notes')} value={notes} onChange={(event) => setNotes(event.target.value)} />
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {t('finance.invoices.create')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
