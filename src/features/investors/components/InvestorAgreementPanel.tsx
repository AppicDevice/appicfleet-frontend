import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCloseInvestorAgreementMutation,
  useCreateInvestorAgreementMutation,
  useCreateInvestorSettlementMutation,
  useGetInvestorAgreementsQuery,
  useGetInvestorSettlementsQuery,
  useGetInvestorStatementQuery,
  usePayInvestorSettlementMutation,
  usePreviewInvestorSettlementMutation,
  type InvestorSettlementPreview,
} from '@/features/investors/api/investorsApi'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { API_MAX_PAGE_SIZE } from '@/config/constants'

function dayStart(value: string) {
  return new Date(`${value}T00:00:00.000Z`).toISOString()
}

function dayEnd(value: string) {
  return new Date(`${value}T23:59:59.999Z`).toISOString()
}

export function InvestorAgreementPanel({ investorId }: { investorId: string }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const agreements = useGetInvestorAgreementsQuery(investorId)
  const settlements = useGetInvestorSettlementsQuery(investorId)
  const statement = useGetInvestorStatementQuery(investorId)
  const vehicles = useGetVehiclesQuery({ page: 1, pageSize: API_MAX_PAGE_SIZE })
  const [createAgreement] = useCreateInvestorAgreementMutation()
  const [closeAgreement] = useCloseInvestorAgreementMutation()
  const [previewSettlement] = usePreviewInvestorSettlementMutation()
  const [createSettlement] = useCreateInvestorSettlementMutation()
  const [paySettlement] = usePayInvestorSettlementMutation()
  const [error, setError] = useState<string | undefined>()
  const [preview, setPreview] = useState<InvestorSettlementPreview | null>(null)
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({})
  const [form, setForm] = useState({
    investmentAmount: '',
    vehicleId: '',
    ownershipPercent: '',
    effectiveFrom: '',
    profitShareMethod: 'net_profit',
    profitSharePercent: '',
    agreedDeductionAmount: '0.00',
    agreedDeductionPercent: '0.00',
    settlementTerms: '',
  })
  const [period, setPeriod] = useState({ agreementId: '', periodStart: '', periodEnd: '' })

  async function run(action: () => Promise<unknown>) {
    setError(undefined)
    try {
      await action()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  const manage = can(PERMISSIONS.investorsManage)

  return (
    <section className="grid gap-4">
      <h2 className="text-ink text-lg font-semibold">{t('investors.agreementTitle')}</h2>
      {error ? (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      <ul className="border-line bg-surface divide-line divide-y rounded-lg border">
        {(agreements.data?.items ?? []).map((row) => (
          <li key={row.id} className="grid gap-1 px-4 py-3 text-sm">
            <span className="font-medium">
              {row.agreementNumber} · {row.status} · {row.profitSharePercent}%
            </span>
            <span className="text-muted">
              {t('investors.investmentAmount')}: {row.investmentAmount} · {t('investors.linkedVehicles')}:{' '}
              {row.vehicles.length} · {row.settlementTerms}
            </span>
            {manage && row.status === 'active' ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void run(() => closeAgreement({ id: investorId, agreementId: row.id }).unwrap())}
              >
                {t('investors.closeAgreement')}
              </Button>
            ) : null}
          </li>
        ))}
        {(agreements.data?.items?.length ?? 0) === 0 ? (
          <li className="text-muted px-4 py-3 text-sm">{t('investors.agreementEmpty')}</li>
        ) : null}
      </ul>
      {manage ? (
        <form
          className="border-line bg-surface grid gap-3 rounded-lg border p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await createAgreement({
                id: investorId,
                body: {
                  investmentAmount: form.investmentAmount,
                  vehicleIds: [form.vehicleId],
                  ownershipPercent: form.ownershipPercent,
                  effectiveFrom: dayStart(form.effectiveFrom),
                  profitShareMethod: form.profitShareMethod,
                  profitSharePercent: form.profitSharePercent,
                  agreedDeductionAmount: form.agreedDeductionAmount,
                  agreedDeductionPercent: form.agreedDeductionPercent,
                  settlementTerms: form.settlementTerms,
                },
              }).unwrap()
            })
          }}
        >
          <Input
            label={t('investors.investmentAmount')}
            value={form.investmentAmount}
            onChange={(event) => setForm({ ...form, investmentAmount: event.target.value })}
          />
          <Select
            label={t('investors.linkedVehicles')}
            value={form.vehicleId}
            onChange={(event) => setForm({ ...form, vehicleId: event.target.value })}
            options={[
              { value: '', label: t('investors.selectVehicle') },
              ...(vehicles.data?.items ?? []).map((vehicle) => ({
                value: vehicle.id,
                label: vehicle.plateNumber,
              })),
            ]}
          />
          <Input
            label={t('investors.ownershipPercent')}
            value={form.ownershipPercent}
            onChange={(event) => setForm({ ...form, ownershipPercent: event.target.value })}
          />
          <Input
            label={t('investors.effectiveDate')}
            type="date"
            value={form.effectiveFrom}
            onChange={(event) => setForm({ ...form, effectiveFrom: event.target.value })}
          />
          <Select
            label={t('investors.profitShareMethod')}
            value={form.profitShareMethod}
            onChange={(event) => setForm({ ...form, profitShareMethod: event.target.value })}
            options={[
              { value: 'net_profit', label: t('investors.methodNetProfit') },
              { value: 'revenue', label: t('investors.methodRevenue') },
            ]}
          />
          <Input
            label={t('investors.profitSharePercent')}
            value={form.profitSharePercent}
            onChange={(event) => setForm({ ...form, profitSharePercent: event.target.value })}
          />
          <Input
            label={t('investors.agreedDeductionAmount')}
            value={form.agreedDeductionAmount}
            onChange={(event) => setForm({ ...form, agreedDeductionAmount: event.target.value })}
          />
          <Input
            label={t('investors.agreedDeductionPercent')}
            value={form.agreedDeductionPercent}
            onChange={(event) => setForm({ ...form, agreedDeductionPercent: event.target.value })}
          />
          <div className="sm:col-span-2">
            <Input
              label={t('investors.settlementTerms')}
              value={form.settlementTerms}
              onChange={(event) => setForm({ ...form, settlementTerms: event.target.value })}
            />
          </div>
          <Button type="submit">{t('investors.saveAgreement')}</Button>
        </form>
      ) : null}

      <h2 className="text-ink text-lg font-semibold">{t('investors.settlementTitle')}</h2>
      {manage ? (
        <form
          className="border-line bg-surface grid gap-3 rounded-lg border p-4 sm:grid-cols-2"
          onSubmit={(event) => event.preventDefault()}
        >
          <Select
            label={t('investors.agreementTitle')}
            value={period.agreementId}
            onChange={(event) => setPeriod({ ...period, agreementId: event.target.value })}
            options={[
              { value: '', label: t('investors.selectAgreement') },
              ...(agreements.data?.items ?? [])
                .filter((row) => row.status === 'active')
                .map((row) => ({ value: row.id, label: row.agreementNumber })),
            ]}
          />
          <Input
            label={t('investors.periodStart')}
            type="date"
            value={period.periodStart}
            onChange={(event) => setPeriod({ ...period, periodStart: event.target.value })}
          />
          <Input
            label={t('investors.periodEnd')}
            type="date"
            value={period.periodEnd}
            onChange={(event) => setPeriod({ ...period, periodEnd: event.target.value })}
          />
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                void run(async () => {
                  const result = await previewSettlement({
                    id: investorId,
                    body: {
                      agreementId: period.agreementId,
                      periodStart: dayStart(period.periodStart),
                      periodEnd: dayEnd(period.periodEnd),
                    },
                  }).unwrap()
                  setPreview(result)
                })
              }
            >
              {t('investors.previewSettlement')}
            </Button>
            <Button
              type="button"
              onClick={() =>
                void run(async () => {
                  await createSettlement({
                    id: investorId,
                    body: {
                      agreementId: period.agreementId,
                      periodStart: dayStart(period.periodStart),
                      periodEnd: dayEnd(period.periodEnd),
                    },
                  }).unwrap()
                  setPreview(null)
                })
              }
            >
              {t('investors.postSettlement')}
            </Button>
          </div>
        </form>
      ) : null}
      {preview ? (
        <p className="text-sm">
          {t('investors.rentalIncome')}: {preview.rentalIncome} · {t('investors.eligibleExpenses')}:{' '}
          {preview.eligibleExpenses} · {t('investors.agreedDeductions')}: {preview.agreedDeductions} ·{' '}
          {t('investors.profitShare')}: {preview.profitShare} · {t('investors.previousSettlements')}:{' '}
          {preview.previousSettlements} · {t('investors.currentPayable')}: {preview.currentPayable}
        </p>
      ) : null}
      <ul className="border-line bg-surface divide-line divide-y rounded-lg border">
        {(settlements.data?.items ?? []).map((row) => (
          <li key={row.id} className="grid gap-2 px-4 py-3 text-sm">
            <span className="font-medium">
              {row.settlementNumber} · {row.paymentStatus}
            </span>
            <span>
              {t('investors.rentalIncome')}: {row.rentalIncome} · {t('investors.eligibleExpenses')}:{' '}
              {row.eligibleExpenses} · {t('investors.agreedDeductions')}: {row.agreedDeductions} ·{' '}
              {t('investors.profitShare')}: {row.profitShare} · {t('investors.previousSettlements')}:{' '}
              {row.previousSettlements} · {t('investors.currentPayable')}: {row.currentPayable} ·{' '}
              {t('investors.paidAmount')}: {row.paidAmount}
            </span>
            {manage && row.paymentStatus !== 'paid' ? (
              <div className="flex flex-wrap gap-2">
                <Input
                  label={t('investors.paymentAmount')}
                  value={payAmounts[row.id] ?? row.unpaidAmount}
                  onChange={(event) => setPayAmounts({ ...payAmounts, [row.id]: event.target.value })}
                />
                <Button
                  type="button"
                  onClick={() =>
                    void run(() =>
                      paySettlement({
                        id: investorId,
                        settlementId: row.id,
                        body: { amount: payAmounts[row.id] ?? row.unpaidAmount },
                      }).unwrap(),
                    )
                  }
                >
                  {t('investors.recordPayment')}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <h2 className="text-ink text-lg font-semibold">{t('investors.statementTitle')}</h2>
      {statement.data ? (
        <p className="text-sm">
          {t('investors.rentalIncome')}: {statement.data.totals.rentalIncome} ·{' '}
          {t('investors.eligibleExpenses')}: {statement.data.totals.eligibleExpenses} ·{' '}
          {t('investors.agreedDeductions')}: {statement.data.totals.agreedDeductions} ·{' '}
          {t('investors.profitShare')}: {statement.data.totals.profitShare} ·{' '}
          {t('investors.previousSettlements')}: {statement.data.totals.previousSettlements} ·{' '}
          {t('investors.currentPayable')}: {statement.data.totals.currentPayable} ·{' '}
          {t('investors.paymentStatus')}: {statement.data.totals.paymentStatus}
        </p>
      ) : (
        <p className="text-muted text-sm">{t('investors.statementEmpty')}</p>
      )}
    </section>
  )
}
