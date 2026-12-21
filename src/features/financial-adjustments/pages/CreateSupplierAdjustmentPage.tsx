import { useState } from 'react'
import { useNavigate } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import { useCreateAdjustmentMutation } from '@/features/financial-adjustments/api/adjustmentsApi'
import { useGetVendorBillsQuery } from '@/features/procurement/api/procurementApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function CreateSupplierAdjustmentPage() {
  const { t, tm } = useTranslation()
  const navigate = useNavigate()
  useDocumentTitle(t('financialAdjustments.createSupplier'))
  const bills = useGetVendorBillsQuery({ page: 1, pageSize: 50 })
  const [vendorBillId, setVendorBillId] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<'supplier_debit_note' | 'supplier_credit_note'>('supplier_debit_note')
  const [createAdjustment, createState] = useCreateAdjustmentMutation()
  const [saveError, setSaveError] = useState('')

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t('financialAdjustments.createSupplier')}
        description={t('financialAdjustments.createSupplierDescription')}
        back={{
          to: appConfig.routes.financialAdjustments,
          label: t('common.backTo', { name: t('navigation.financialAdjustments') }),
        }}
      />
      <Card>
        <div className="grid gap-4">
        <QueryState
          data={bills.data}
          isLoading={bills.isLoading}
          error={bills.error}
          onRetry={bills.refetch}
          isEmpty={(data) => data.items.length === 0}
          emptyTitle={t('financialAdjustments.emptyVendorBills')}
        >
          {(data) => (
            <Select
              label={t('financialAdjustments.fields.vendorBill')}
              value={vendorBillId}
              onChange={(event) => setVendorBillId(event.target.value)}
              options={[
                { value: '', label: t('common.notSet') },
                ...data.items.map((bill) => ({
                  value: bill.id,
                  label: `${bill.documentNumber ?? bill.vendorInvoiceNumber} · ${bill.vendorName} · ${bill.totalAmount}`,
                })),
              ]}
            />
          )}
        </QueryState>
        <Select
          label={t('financialAdjustments.columns.type')}
          value={kind}
          onChange={(event) => setKind(event.target.value as typeof kind)}
          options={[
            { value: 'supplier_debit_note', label: t('financialAdjustments.supplierDebits') },
            { value: 'supplier_credit_note', label: t('financialAdjustments.supplierCredits') },
          ]}
        />
        <Input
          label={t('financialAdjustments.fields.amount')}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          numeric="decimal"
        />
        <Input
          label={t('financialAdjustments.fields.description')}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {saveError ? <Alert tone="danger">{tm(saveError)}</Alert> : null}
        <div>
          <Button
            disabled={!vendorBillId || amount.trim() === '' || description.trim().length < 3 || createState.isLoading}
            onClick={() => {
              const bill = bills.data?.items.find((item) => item.id === vendorBillId)
              setSaveError('')
              void createAdjustment({
                adjustmentType: kind,
                vendorBillId,
                supplierId: bill?.vendorId,
                description,
                reasonCode: 'SUPPLIER_OVERCHARGE',
                lines: [
                  {
                    description,
                    quantity: 1,
                    unitPrice: amount,
                    taxRatePercent: '0.00',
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
            }}
          >
            {t('common.save')}
          </Button>
        </div>
        </div>
      </Card>
    </div>
  )
}
