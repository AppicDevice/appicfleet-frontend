import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useCreateAdjustmentMutation,
  useGetAdjustmentReasonsQuery,
  useGetEligibleInvoicesQuery,
  useGetEligibleLinesQuery,
} from '@/features/financial-adjustments/api/adjustmentsApi'
import {
  addMoneyInput,
  compareMoneyInput,
  creditExceedsRemaining,
  isMoneyInput,
  splitExclusiveCharge,
  splitInclusiveCredit,
} from '@/features/financial-adjustments/utils/creditAmounts'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const CREATE_TYPES = ['customer_credit_note', 'customer_debit_note', 'additional_tax_invoice'] as const
type CreateType = (typeof CREATE_TYPES)[number]

function isCreateType(value: string | null): value is CreateType {
  return CREATE_TYPES.includes(value as CreateType)
}

export function CreateAdjustmentPage() {
  const { t, tm, locale } = useTranslation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const requestedType = params.get('type')
  const adjustmentType: CreateType = isCreateType(requestedType) ? requestedType : 'customer_credit_note'
  const titleKey =
    adjustmentType === 'customer_debit_note'
      ? 'financialAdjustments.createDebit'
      : adjustmentType === 'additional_tax_invoice'
        ? 'financialAdjustments.createAdditionalTax'
        : 'financialAdjustments.create'
  const descriptionKey =
    adjustmentType === 'customer_debit_note'
      ? 'financialAdjustments.createDebitDescription'
      : adjustmentType === 'additional_tax_invoice'
        ? 'financialAdjustments.createAdditionalTaxDescription'
        : 'financialAdjustments.createDescription'
  useDocumentTitle(t(titleKey))
  const invoices = useGetEligibleInvoicesQuery({})
  const reasons = useGetAdjustmentReasonsQuery()
  const [invoiceId, setInvoiceId] = useState('')
  const [description, setDescription] = useState('')
  const [reasonCode, setReasonCode] = useState('OTHER')
  const [credits, setCredits] = useState<Record<string, string>>({})
  const [amount, setAmount] = useState('')
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const linesQuery = useGetEligibleLinesQuery(invoiceId, { skip: !invoiceId })
  const [createAdjustment, createState] = useCreateAdjustmentMutation()
  const [saveError, setSaveError] = useState('')

  const selectedInvoice = (invoices.data?.items ?? []).find((invoice) => invoice.id === invoiceId)

  const creditPreview = useMemo(() => {
    const lines = linesQuery.data?.lines ?? []
    let requested = '0.00'
    let taxable = '0.00'
    let vat = '0.00'
    let invalid = false
    let exceeds = false
    let selected = 0
    for (const line of lines) {
      const raw = (credits[line.id] ?? '').trim()
      if (!raw) continue
      selected += 1
      if (!isMoneyInput(raw) || compareMoneyInput(raw, '0.00') === 0) {
        invalid = true
        continue
      }
      if (creditExceedsRemaining(raw, line.remainingCreditableAmount)) exceeds = true
      const split = splitInclusiveCredit(raw, line.taxRatePercent)
      requested = addMoneyInput(requested, split.totalAmount)
      taxable = addMoneyInput(taxable, split.taxableAmount)
      vat = addMoneyInput(vat, split.vatAmount)
    }
    const invoiceRemaining = linesQuery.data?.invoice.remainingCreditable ?? selectedInvoice?.remainingCreditable ?? '0.00'
    if (selected > 0 && creditExceedsRemaining(requested, invoiceRemaining)) exceeds = true
    return { requested, taxable, vat, invalid, exceeds, selected, invoiceRemaining }
  }, [credits, linesQuery.data, selectedInvoice?.remainingCreditable])

  const invoiceOptions = [
    { value: '', label: t('common.notSet') },
    ...(invoices.data?.items ?? []).map((invoice) => ({
      value: invoice.id,
      label:
        adjustmentType === 'customer_credit_note'
          ? `${invoice.documentNumber ?? invoice.id} · ${invoice.customerName ?? ''} · ${invoice.remainingCreditable}`
          : `${invoice.documentNumber ?? invoice.id} · ${invoice.customerName ?? ''} · ${invoice.outstandingAmount ?? invoice.totalAmount}`,
    })),
  ]

  const reasonOptions = (reasons.data ?? [{ code: 'OTHER', name: 'Other' }]).map((reason) => ({
    value: reason.code,
    label: locale === 'ar' && reason.nameAr ? reason.nameAr : reason.name,
  }))

  const creditSaveDisabled =
    createState.isLoading ||
    description.trim().length < 3 ||
    !reasonCode ||
    creditPreview.selected === 0 ||
    creditPreview.invalid ||
    creditPreview.exceeds

  function saveCredit(lines: Array<{ id: string; description: string; taxRatePercent: string }>) {
    if (creditSaveDisabled) return
    const payloadLines = lines
      .filter((line) => (credits[line.id] ?? '').trim() !== '')
      .map((line) => ({
        description: line.description,
        quantity: 1,
        unitPrice: credits[line.id],
        currentCreditAmount: credits[line.id],
        originalInvoiceLineId: line.id,
        taxRatePercent: line.taxRatePercent,
      }))
    setSaveError('')
    void createAdjustment({
      adjustmentType: 'customer_credit_note',
      invoiceId,
      reasonCode,
      description,
      idempotencyKey,
      lines: payloadLines,
    })
      .unwrap()
      .then((created) => {
        navigate(`${appConfig.routes.financialAdjustments}/${created.id}`)
      })
      .catch((caught: unknown) => {
        setSaveError(normalizeApiError(caught).message)
      })
  }

  function saveDebitOrTaxInvoice(taxRatePercent: string) {
    if (debitSaveDisabled) return
    setSaveError('')
    void createAdjustment({
      adjustmentType,
      invoiceId,
      reasonCode,
      description,
      idempotencyKey,
      additionalTaxableConsideration: adjustmentType === 'additional_tax_invoice',
      lines: [
        {
          description,
          quantity: 1,
          unitPrice: amount,
          taxRatePercent: adjustmentType === 'additional_tax_invoice' ? taxRatePercent : '0.00',
        },
      ],
    })
      .unwrap()
      .then((created) => {
        navigate(`${appConfig.routes.financialAdjustments}/${created.id}`)
      })
      .catch((caught: unknown) => {
        setSaveError(normalizeApiError(caught).message)
      })
  }

  const debitDuplicate = (linesQuery.data?.lines ?? []).some(
    (line) => line.description.trim().toLowerCase() === description.trim().toLowerCase(),
  )
  const debitTaxRate =
    adjustmentType === 'additional_tax_invoice' ? (linesQuery.data?.lines[0]?.taxRatePercent ?? '0.00') : '0.00'
  const debitSplit = isMoneyInput(amount) ? splitExclusiveCharge(amount, debitTaxRate) : null
  const debitSaveDisabled =
    createState.isLoading ||
    description.trim().length < 3 ||
    !reasonCode ||
    !isMoneyInput(amount) ||
    compareMoneyInput(amount, '0.00') === 0 ||
    debitDuplicate

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t(titleKey)}
        description={t(descriptionKey)}
        back={{
          to: appConfig.routes.financialAdjustments,
          label: t('common.backTo', { name: t('navigation.financialAdjustments') }),
        }}
      />
      <Card>
        <div className="grid gap-4">
        <Select
          label={t('financialAdjustments.fields.type')}
          value={adjustmentType}
          onChange={(event) => {
            const next = event.target.value
            setParams(next === 'customer_credit_note' ? {} : { type: next })
            setInvoiceId('')
            setCredits({})
            setAmount('')
          }}
          options={[
            { value: 'customer_credit_note', label: t('financialAdjustments.types.customerCreditNote') },
            { value: 'customer_debit_note', label: t('financialAdjustments.types.customerDebitNote') },
            { value: 'additional_tax_invoice', label: t('financialAdjustments.types.additionalTaxInvoice') },
          ]}
        />
        {adjustmentType === 'customer_debit_note' ? (
          <Alert tone="info">{t('financialAdjustments.debitNoteHint')}</Alert>
        ) : null}
        {adjustmentType === 'additional_tax_invoice' ? (
          <Alert tone="info">{t('financialAdjustments.taxInvoiceHint')}</Alert>
        ) : null}
        <QueryState
          data={invoices.data}
          isLoading={invoices.isLoading}
          error={invoices.error}
          onRetry={invoices.refetch}
          isEmpty={(data) => data.items.length === 0}
          emptyTitle={t('financialAdjustments.emptyInvoices')}
        >
          {() => (
            <Select
              label={t('financialAdjustments.fields.invoice')}
              value={invoiceId}
              onChange={(event) => {
                setInvoiceId(event.target.value)
                setCredits({})
              }}
              options={invoiceOptions}
            />
          )}
        </QueryState>
        {selectedInvoice ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <p dir="ltr">
              {t('financialAdjustments.fields.originalInvoiceAmount')}: {selectedInvoice.totalAmount}
            </p>
            <p dir="ltr">
              {t('financialAdjustments.fields.previouslyCredited')}: {selectedInvoice.creditedAmount ?? '0.00'}
            </p>
            <p dir="ltr">
              {t('financialAdjustments.fields.remaining')}: {selectedInvoice.remainingCreditable}
            </p>
            <p dir="ltr">
              {t('financialAdjustments.fields.paid')}: {selectedInvoice.paidAmount ?? '0.00'}
            </p>
            <p dir="ltr">
              {t('financialAdjustments.fields.outstanding')}: {selectedInvoice.outstandingAmount ?? '0.00'}
            </p>
            <p>
              {t('financialAdjustments.columns.approval')}: {t('financialAdjustments.approvalDraft')}
            </p>
          </div>
        ) : null}
        </div>
      </Card>
      {invoiceId && adjustmentType === 'customer_credit_note' ? (
        <QueryState
          data={linesQuery.data}
          isLoading={linesQuery.isLoading}
          error={linesQuery.error}
          onRetry={linesQuery.refetch}
          isEmpty={(data) => data.lines.length === 0}
          emptyTitle={t('financialAdjustments.emptyLines')}
        >
          {(data) => (
            <Card title={t('financialAdjustments.lines')}>
              <div className="grid gap-3">
              {data.lines.map((line) => {
                const requested = (credits[line.id] ?? '').trim()
                const exceeds = requested !== '' && creditExceedsRemaining(requested, line.remainingCreditableAmount)
                const split = requested && isMoneyInput(requested) ? splitInclusiveCredit(requested, line.taxRatePercent) : null
                return (
                <div key={line.id} className="border-line grid gap-2 rounded-xl border p-3">
                  <p>{line.description}</p>
                  <div className="grid gap-1 sm:grid-cols-3">
                    <p dir="ltr">
                      {t('financialAdjustments.fields.originalInvoiceAmount')}: {line.originalAmount}
                    </p>
                    <p dir="ltr">
                      {t('financialAdjustments.fields.previouslyCredited')}: {line.previouslyCreditedAmount}
                    </p>
                    <p dir="ltr">
                      {t('financialAdjustments.fields.remaining')}: {line.remainingCreditableAmount}
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Input
                      label={t('financialAdjustments.fields.requestedCredit')}
                      value={credits[line.id] ?? ''}
                      onChange={(event) => setCredits((current) => ({ ...current, [line.id]: event.target.value }))}
                      placeholder="0.00"
                      numeric="decimal"
                      error={exceeds ? t('financialAdjustments.creditExceedsRemaining', { remaining: line.remainingCreditableAmount }) : undefined}
                    />
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          setCredits((current) => ({ ...current, [line.id]: line.remainingCreditableAmount }))
                        }
                      >
                        {t('financialAdjustments.actions.fullCredit')}
                      </Button>
                    </div>
                  </div>
                  {split ? (
                    <div className="grid gap-1 sm:grid-cols-3">
                      <p dir="ltr">
                        {t('financialAdjustments.fields.taxable')}: {split.taxableAmount}
                      </p>
                      <p dir="ltr">
                        {t('financialAdjustments.fields.vat')}: {split.vatAmount}
                      </p>
                      <p dir="ltr">
                        {t('financialAdjustments.fields.totalCredit')}: {split.totalAmount}
                      </p>
                    </div>
                  ) : null}
                </div>
                )
              })}
              <Select
                label={t('financialAdjustments.fields.reason')}
                value={reasonCode}
                onChange={(event) => setReasonCode(event.target.value)}
                options={reasonOptions}
              />
              <Input
                label={t('financialAdjustments.fields.description')}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <div className="grid gap-1 sm:grid-cols-3">
                <p dir="ltr">
                  {t('financialAdjustments.fields.requestedCredit')}: {creditPreview.requested}
                </p>
                <p dir="ltr">
                  {t('financialAdjustments.fields.taxable')}: {creditPreview.taxable}
                </p>
                <p dir="ltr">
                  {t('financialAdjustments.fields.vat')}: {creditPreview.vat}
                </p>
                <p dir="ltr">
                  {t('financialAdjustments.fields.totalCredit')}: {creditPreview.requested}
                </p>
              </div>
              {creditPreview.exceeds ? (
                <Alert tone="danger">
                  {t('financialAdjustments.creditExceedsRemaining', { remaining: creditPreview.invoiceRemaining })}
                </Alert>
              ) : null}
              {saveError ? <Alert tone="danger">{tm(saveError)}</Alert> : null}
              <div>
                <Button disabled={creditSaveDisabled} onClick={() => saveCredit(data.lines)}>
                  {t('common.save')}
                </Button>
              </div>
              </div>
            </Card>
          )}
        </QueryState>
      ) : null}
      {invoiceId && adjustmentType !== 'customer_credit_note' ? (
        <QueryState
          data={linesQuery.data}
          isLoading={linesQuery.isLoading}
          error={linesQuery.error}
          onRetry={linesQuery.refetch}
          isEmpty={() => false}
          emptyTitle={t('financialAdjustments.emptyLines')}
        >
          {(data) => (
            <Card>
              <div className="grid gap-3">
              <p>
                {t('financialAdjustments.fields.invoice')}: {data.invoice.documentNumber ?? data.invoice.id}
              </p>
              <Input
                label={t('financialAdjustments.fields.chargeDescription')}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                error={debitDuplicate ? t('financialAdjustments.debitDuplicateLine') : undefined}
              />
              <Input
                label={t('financialAdjustments.fields.amount')}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                numeric="decimal"
              />
              <p>
                {t('financialAdjustments.fields.taxTreatment')}:{' '}
                {adjustmentType === 'additional_tax_invoice'
                  ? (data.lines[0]?.taxTreatment ?? t('financialAdjustments.taxableSupply'))
                  : t('financialAdjustments.nonTaxCorrection')}
              </p>
              <p dir="ltr">
                {t('financialAdjustments.taxRate')}: {debitTaxRate}%
              </p>
              {debitSplit ? (
                <div className="grid gap-1 sm:grid-cols-3">
                  <p dir="ltr">
                    {t('financialAdjustments.fields.taxable')}: {debitSplit.taxableAmount}
                  </p>
                  <p dir="ltr">
                    {t('financialAdjustments.fields.vat')}: {debitSplit.vatAmount}
                  </p>
                  <p dir="ltr">
                    {t('financialAdjustments.fields.finalAmount')}: {debitSplit.totalAmount}
                  </p>
                </div>
              ) : null}
              <Select
                label={t('financialAdjustments.fields.reason')}
                value={reasonCode}
                onChange={(event) => setReasonCode(event.target.value)}
                options={reasonOptions}
              />
              <p>
                {t('financialAdjustments.columns.approval')}: {t('financialAdjustments.approvalDraft')}
              </p>
              {saveError ? <Alert tone="danger">{tm(saveError)}</Alert> : null}
              <div>
                <Button
                  disabled={debitSaveDisabled}
                  onClick={() => saveDebitOrTaxInvoice(data.lines[0]?.taxRatePercent ?? '0.00')}
                >
                  {t('common.save')}
                </Button>
              </div>
              </div>
            </Card>
          )}
        </QueryState>
      ) : null}
    </div>
  )
}
