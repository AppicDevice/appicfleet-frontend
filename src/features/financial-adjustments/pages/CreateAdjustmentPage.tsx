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
  const linesQuery = useGetEligibleLinesQuery(invoiceId, { skip: !invoiceId })
  const [createAdjustment, createState] = useCreateAdjustmentMutation()
  const [saveError, setSaveError] = useState('')

  const selectedCount = useMemo(
    () => Object.values(credits).filter((value) => value.trim() !== '' && value.trim() !== '0' && value.trim() !== '0.00').length,
    [credits],
  )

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

  function saveCredit(lines: Array<{ id: string; description: string; taxRatePercent: string }>) {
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
    setSaveError('')
    void createAdjustment({
      adjustmentType,
      invoiceId,
      reasonCode,
      description,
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
              {data.lines.map((line) => (
                <div key={line.id} className="border-line grid gap-2 rounded-xl border p-3 sm:grid-cols-4">
                  <p className="sm:col-span-2">{line.description}</p>
                  <p dir="ltr">
                    {t('financialAdjustments.fields.remaining')}: {line.remainingCreditableAmount}
                  </p>
                  <Input
                    label={t('financialAdjustments.fields.amount')}
                    value={credits[line.id] ?? ''}
                    onChange={(event) => setCredits((current) => ({ ...current, [line.id]: event.target.value }))}
                    placeholder="0.00"
                    numeric="decimal"
                  />
                </div>
              ))}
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
              <p>
                {t('financialAdjustments.preview')}: {selectedCount}
              </p>
              {saveError ? <Alert tone="danger">{tm(saveError)}</Alert> : null}
              <div>
                <Button
                  disabled={createState.isLoading || description.trim().length < 3 || selectedCount === 0}
                  onClick={() => saveCredit(data.lines)}
                >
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
              <Input
                label={t('financialAdjustments.fields.amount')}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                numeric="decimal"
              />
              {adjustmentType === 'additional_tax_invoice' ? (
                <p dir="ltr">
                  {t('financialAdjustments.taxRate')}: {data.lines[0]?.taxRatePercent ?? '0.00'}%
                </p>
              ) : null}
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
              {saveError ? <Alert tone="danger">{tm(saveError)}</Alert> : null}
              <div>
                <Button
                  disabled={createState.isLoading || description.trim().length < 3 || amount.trim() === ''}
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
