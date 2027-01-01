import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LoadingState } from '@/components/feedback/LoadingState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useGetCustomerQuery, useGetCustomersQuery } from '@/features/customers/api/customersApi'
import { useGetInvoiceQuery, useGetInvoicesQuery } from '@/features/finance/api/financeApi'
import { useFinanceOptions } from '@/features/finance/hooks/useFinanceOptions'
import type { PaymentWriteBody } from '@/features/finance/schemas/finance.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type Props = {
  open: boolean
  onClose: () => void
  onSubmit: (body: PaymentWriteBody) => Promise<void>
  invoiceId?: string
  customerId?: string
}

function moneyCents(value: string): bigint {
  const trimmed = value.trim()
  const negative = trimmed.startsWith('-')
  const raw = negative ? trimmed.slice(1) : trimmed
  const [whole = '0', fraction = ''] = raw.split('.')
  const cents = BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2) || '0')
  return negative ? -cents : cents
}

export function PaymentFormDialog({ open, onClose, onSubmit, invoiceId, customerId: presetCustomerId }: Props) {
  const { t, tm } = useTranslation()
  const options = useFinanceOptions()
  const organizationScope = useOrganizationScope()
  const customersQuery = useGetCustomersQuery({ page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' })
  const presetCustomerQuery = useGetCustomerQuery(
    { id: presetCustomerId ?? '' },
    { skip: !presetCustomerId },
  )
  const presetInvoiceQuery = useGetInvoiceQuery(invoiceId ?? '', { skip: !invoiceId })
  const customerOptions = (customersQuery.data?.items ?? []).map((item) => ({
    value: item.id,
    label: item.displayName,
  }))
  if (
    presetCustomerId &&
    !customerOptions.some((option) => option.value === presetCustomerId)
  ) {
    customerOptions.unshift({
      value: presetCustomerId,
      label:
        presetCustomerQuery.data?.displayName ??
        presetInvoiceQuery.data?.customerName ??
        presetCustomerId,
    })
  }
  const [customerId, setCustomerId] = useState(presetCustomerId ?? '')
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(invoiceId ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('card')
  const [paymentDate, setPaymentDate] = useState(todayDateInput())
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKey = useRef(`ui-payment-${Date.now()}`)
  const invoicesQuery = useGetInvoicesQuery(
    {
      customerId,
      status: 'posted',
      page: 1,
      pageSize: 50,
      organizationId: organizationScope.organizationId,
    },
    { skip: !customerId || organizationScope.needsOrganization },
  )
  const outstandingInvoices = (invoicesQuery.data?.items ?? []).filter(
    (invoice) => moneyCents(invoice.outstandingAmount) > 0n,
  )
  const invoiceOptions = outstandingInvoices.map((invoice) => ({
    value: invoice.id,
    label: `${invoice.documentNumber ?? invoice.id} · ${invoice.outstandingAmount}`,
  }))
  const presetInvoice = presetInvoiceQuery.data
  if (presetInvoice && !invoiceOptions.some((option) => option.value === presetInvoice.id)) {
    invoiceOptions.unshift({
      value: presetInvoice.id,
      label: `${presetInvoice.documentNumber ?? presetInvoice.id} · ${presetInvoice.outstandingAmount}`,
    })
  }
  const allocationInvoiceId = invoiceId || selectedInvoiceId
  const selectedInvoice =
    outstandingInvoices.find((invoice) => invoice.id === allocationInvoiceId) ??
    (presetInvoice && presetInvoice.id === allocationInvoiceId ? presetInvoice : undefined)
  const lockedCustomer = Boolean(presetCustomerId)
  const lockedInvoice = Boolean(invoiceId)
  const prefilling =
    (Boolean(invoiceId) && presetInvoiceQuery.isLoading) ||
    (Boolean(presetCustomerId) && presetCustomerQuery.isLoading && !presetInvoiceQuery.data?.customerName)

  useEffect(() => {
    if (!open) return
    idempotencyKey.current = `ui-payment-${crypto.randomUUID()}`
    setCustomerId(presetCustomerId ?? '')
    setSelectedInvoiceId(invoiceId ?? '')
    setAmount('')
    setMethod('card')
    setPaymentDate(todayDateInput())
    setNotes('')
    setError('')
    setBusy(false)
  }, [open, invoiceId, presetCustomerId])

  useEffect(() => {
    if (!selectedInvoice) return
    setAmount(selectedInvoice.outstandingAmount)
  }, [selectedInvoice?.id, selectedInvoice?.outstandingAmount])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!customerId || !amount.trim()) {
      setError(t('finance.form.required'))
      return
    }
    const allocateAmount =
      selectedInvoice && moneyCents(amount) > moneyCents(selectedInvoice.outstandingAmount)
        ? selectedInvoice.outstandingAmount
        : amount
    const treatAsCredit = !allocationInvoiceId || moneyCents(amount) > moneyCents(allocateAmount)
    setBusy(true)
    try {
      await onSubmit({
        customerId,
        amount,
        method,
        currency: 'AED',
        paymentDate: new Date(`${paymentDate}T00:00:00.000Z`).toISOString(),
        notes: notes || undefined,
        organizationId: organizationScope.organizationId,
        idempotencyKey: idempotencyKey.current,
        treatAsCredit,
        allocations: allocationInvoiceId ? [{ invoiceId: allocationInvoiceId, amount: allocateAmount }] : undefined,
      })
      onClose()
    } catch (caught) {
      const apiError = normalizeApiError(caught)
      setError(tm(apiError.message) || t('finance.form.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      size="medium"
      title={t('finance.payments.createTitle')}
      description={t('finance.payments.createDescription')}
      onClose={onClose}
    >
      {prefilling ? (
        <LoadingState label={t('common.loading')} />
      ) : (
        <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label={t('finance.fields.customer')}
              required
              value={customerId}
              disabled={lockedCustomer}
              onChange={(event) => {
                setCustomerId(event.target.value)
                if (!invoiceId) setSelectedInvoiceId('')
              }}
              options={[{ value: '', label: t('finance.payments.selectCustomer') }, ...customerOptions]}
            />
            <Select
              label={t('finance.payments.invoice')}
              value={invoiceId || selectedInvoiceId}
              disabled={lockedInvoice}
              onChange={(event) => setSelectedInvoiceId(event.target.value)}
              options={[{ value: '', label: t('common.notSet') }, ...invoiceOptions]}
            />
            <Select
              label={t('finance.fields.method')}
              required
              value={method}
              onChange={(event) => setMethod(event.target.value)}
              options={options.methodOptions}
            />
            <Input
              label={t('finance.fields.amount')}
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              numeric="decimal"
              dir="ltr"
              hint={
                selectedInvoice
                  ? `${t('finance.payments.outstandingHint', { amount: selectedInvoice.outstandingAmount })} ${t('finance.payments.overpayHint')}`
                  : t('finance.payments.overpayHint')
              }
            />
            <Input
              label={t('finance.fields.paymentDate')}
              required
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
              dir="ltr"
            />
          </div>
          <Textarea
            label={t('finance.fields.notes')}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <ModalActions>
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={busy}>
              {t('finance.payments.createSubmit')}
            </Button>
          </ModalActions>
        </form>
      )}
    </Modal>
  )
}
