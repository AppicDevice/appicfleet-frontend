import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetContractsQuery } from '@/features/contracts/api/contractsApi'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import {
  useApproveCommissionMutation,
  useAssignCommissionPlanMutation,
  useCreateCommissionPlanMutation,
  useCreateManualCommissionMutation,
  useGenerateCommissionsMutation,
  useGetCommissionPlansQuery,
  useGetCommissionsQuery,
  useSaveCommissionAttributionMutation,
} from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, employeeName, employeeOptions, text } from '@/features/hr-finance/hrFinanceShared'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useGetPayrollPeriodsQuery } from '@/features/payroll/api/payrollApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type ModalKind = 'plan' | 'assign' | 'attribute' | 'generate' | 'manual' | null

export function CommissionPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.commission.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [modal, setModal] = useState<ModalKind>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})

  const commissions = useGetCommissionsQuery({ page: 1, pageSize: 50 })
  const plans = useGetCommissionPlansQuery()
  const periods = useGetPayrollPeriodsQuery({ page: 1, pageSize: 100 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, status: 'active', organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const contracts = useGetContractsQuery({ page: 1, pageSize: 100 })
  const [createPlan, createPlanState] = useCreateCommissionPlanMutation()
  const [assignPlan, assignState] = useAssignCommissionPlanMutation()
  const [saveAttribution, attributionState] = useSaveCommissionAttributionMutation()
  const [generate, generateState] = useGenerateCommissionsMutation()
  const [createManual, manualState] = useCreateManualCommissionMutation()
  const [approve, approveState] = useApproveCommissionMutation()

  const employeeRows = employees.data?.items ?? []
  const planRows = asRows(plans.data)
  const periodRows = asRows(periods.data)
  const contractRows = contracts.data?.items ?? []

  const close = () => {
    setModal(null)
    setError(null)
    setForm({})
  }

  const submit = async () => {
    setError(null)
    try {
      if (modal === 'plan') {
        await createPlan({
          code: form.code,
          name: form.name,
          basis: form.basis || 'percent_revenue',
          ratePercent: form.ratePercent || undefined,
          fixedAmount: form.fixedAmount || undefined,
          targetAmount: form.targetAmount || undefined,
          tierMode: form.basis === 'tier' ? form.tierMode || 'whole_amount' : undefined,
          tiers:
            form.basis === 'tier'
              ? [
                  {
                    fromAmount: form.tier1From || '0.00',
                    toAmount: form.tier1To || undefined,
                    ratePercent: form.tier1Rate || form.ratePercent || '0.00',
                  },
                  ...(form.tier2From
                    ? [
                        {
                          fromAmount: form.tier2From,
                          toAmount: form.tier2To || undefined,
                          ratePercent: form.tier2Rate || '0.00',
                        },
                      ]
                    : []),
                  ...(form.tier3From
                    ? [
                        {
                          fromAmount: form.tier3From,
                          toAmount: form.tier3To || undefined,
                          ratePercent: form.tier3Rate || '0.00',
                        },
                      ]
                    : []),
                ]
              : undefined,
          organizationId: organizationScope.organizationId,
        }).unwrap()
      }
      if (modal === 'assign') {
        await assignPlan({
          employeeId: form.employeeId,
          commissionPlanId: form.commissionPlanId,
          organizationId: organizationScope.organizationId,
        }).unwrap()
      }
      if (modal === 'attribute') {
        await saveAttribution({
          contractId: form.contractId,
          splits: [{ employeeId: form.employeeId, sharePercent: form.sharePercent || '100.00' }],
          organizationId: organizationScope.organizationId,
        }).unwrap()
      }
      if (modal === 'generate') {
        await generate({
          payrollPeriodId: form.payrollPeriodId,
          organizationId: organizationScope.organizationId,
        }).unwrap()
      }
      if (modal === 'manual') {
        await createManual({
          employeeId: form.employeeId,
          payrollPeriodId: form.payrollPeriodId || undefined,
          amount: form.amount,
          notes: form.notes,
          organizationId: organizationScope.organizationId,
        }).unwrap()
      }
      close()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('hrFinance.commission.title')}
        description={t('hrFinance.commission.description')}
        action={
          can(PERMISSIONS.hrCommissionManage) ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setModal('plan')}>
                {t('hrFinance.commission.createPlan')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setModal('assign')}>
                {t('hrFinance.commission.assign')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setModal('attribute')}>
                {t('hrFinance.commission.attribute')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setModal('generate')}>
                {t('hrFinance.commission.generate')}
              </Button>
              <Button type="button" onClick={() => setModal('manual')}>
                {t('hrFinance.commission.manual')}
              </Button>
            </div>
          ) : undefined
        }
      />
      {planRows.length ? (
        <p className="text-muted mb-3 text-sm">
          {t('hrFinance.commission.plans')}: {planRows.map((plan) => `${text(plan.code)} (${text(plan.basis)})`).join(', ')}
        </p>
      ) : null}
      <QueryState
        data={commissions.data}
        isLoading={commissions.isLoading}
        isFetching={commissions.isFetching && !commissions.isLoading}
        error={commissions.error}
        onRetry={commissions.refetch}
        isEmpty={(data) => asRows(data).length === 0}
        emptyTitle={t('hrFinance.commission.emptyTitle')}
        emptyDescription={t('hrFinance.commission.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hrFinance.columns.employee')}</TH>
                  <TH>{t('hrFinance.columns.source')}</TH>
                  <TH>{t('hrFinance.columns.amount')}</TH>
                  <TH>{t('hrFinance.columns.status')}</TH>
                  <TH>{t('hrFinance.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{employeeName(employeeRows, row.employeeId)}</TD>
                    <TD>{text(row.sourceDocumentNumber ?? row.sourceType)}</TD>
                    <TD>
                      {text(row.amount)} {text(row.currency)}
                    </TD>
                    <TD>{text(row.status)}</TD>
                    <TD>
                      {can(PERMISSIONS.hrCommissionApprove) && String(row.status) === 'earned' ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={approveState.isLoading}
                          onClick={() =>
                            void approve(String(row.id))
                              .unwrap()
                              .catch((caught) => setError(normalizeApiError(caught).message))
                          }
                        >
                          {t('hrFinance.actions.approve')}
                        </Button>
                      ) : (
                        '—'
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </QueryState>
      {error && !modal ? (
        <div className="mt-3">
          <Alert tone="danger">{tm(error)}</Alert>
        </div>
      ) : null}

      <Modal
        open={modal !== null}
        onClose={close}
        title={
          modal === 'assign'
            ? t('hrFinance.commission.assign')
            : modal === 'attribute'
              ? t('hrFinance.commission.attribute')
              : modal === 'generate'
                ? t('hrFinance.commission.generate')
                : modal === 'manual'
                  ? t('hrFinance.commission.manual')
                  : t('hrFinance.commission.createPlan')
        }
        description={t('hrFinance.commission.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          {modal === 'plan' ? (
            <>
              <Input label={t('hrFinance.fields.code')} value={form.code ?? ''} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} required />
              <Input label={t('hrFinance.fields.name')} value={form.name ?? ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
              <Select
                label={t('hrFinance.fields.basis')}
                value={form.basis ?? 'percent_revenue'}
                onChange={(e) => setForm((f) => ({ ...f, basis: e.target.value }))}
                options={[
                  { value: 'fixed_contract', label: t('hrFinance.commission.bases.fixed') },
                  { value: 'percent_revenue', label: t('hrFinance.commission.bases.revenue') },
                  { value: 'percent_collection', label: t('hrFinance.commission.bases.collection') },
                  { value: 'target', label: t('hrFinance.commission.bases.target') },
                  { value: 'tier', label: t('hrFinance.commission.bases.tier') },
                ]}
              />
              <Input label={t('hrFinance.fields.ratePercent')} numeric="decimal" value={form.ratePercent ?? ''} onChange={(e) => setForm((f) => ({ ...f, ratePercent: e.target.value }))} />
              <Input label={t('hrFinance.fields.fixedAmount')} numeric="decimal" value={form.fixedAmount ?? ''} onChange={(e) => setForm((f) => ({ ...f, fixedAmount: e.target.value }))} />
              <Input label={t('hrFinance.fields.targetAmount')} numeric="decimal" value={form.targetAmount ?? ''} onChange={(e) => setForm((f) => ({ ...f, targetAmount: e.target.value }))} />
              {form.basis === 'tier' ? (
                <>
                  <Select
                    label={t('hrFinance.fields.tierMode')}
                    value={form.tierMode ?? 'whole_amount'}
                    onChange={(e) => setForm((f) => ({ ...f, tierMode: e.target.value }))}
                    options={[
                      { value: 'whole_amount', label: t('hrFinance.commission.tierModes.whole') },
                      { value: 'incremental', label: t('hrFinance.commission.tierModes.incremental') },
                    ]}
                  />
                  <p className="text-muted text-xs">{t('hrFinance.commission.tierHint')}</p>
                  <Input label={t('hrFinance.fields.tierFrom')} numeric="decimal" value={form.tier1From ?? '0.00'} onChange={(e) => setForm((f) => ({ ...f, tier1From: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierTo')} numeric="decimal" value={form.tier1To ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier1To: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierRate')} numeric="decimal" value={form.tier1Rate ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier1Rate: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierFrom')} numeric="decimal" value={form.tier2From ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier2From: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierTo')} numeric="decimal" value={form.tier2To ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier2To: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierRate')} numeric="decimal" value={form.tier2Rate ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier2Rate: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierFrom')} numeric="decimal" value={form.tier3From ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier3From: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierTo')} numeric="decimal" value={form.tier3To ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier3To: e.target.value }))} />
                  <Input label={t('hrFinance.fields.tierRate')} numeric="decimal" value={form.tier3Rate ?? ''} onChange={(e) => setForm((f) => ({ ...f, tier3Rate: e.target.value }))} />
                </>
              ) : null}
            </>
          ) : null}
          {modal === 'assign' || modal === 'attribute' || modal === 'manual' ? (
            <Select
              label={t('hrFinance.columns.employee')}
              required
              value={form.employeeId ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
              options={employeeOptions(employeeRows, t('hrFinance.fields.select'))}
            />
          ) : null}
          {modal === 'assign' ? (
            <Select
              label={t('hrFinance.commission.plans')}
              required
              value={form.commissionPlanId ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, commissionPlanId: e.target.value }))}
              options={[
                { value: '', label: t('hrFinance.fields.select') },
                ...planRows.map((plan) => ({ value: String(plan.id), label: `${text(plan.code)} — ${text(plan.name)}` })),
              ]}
            />
          ) : null}
          {modal === 'attribute' ? (
            <>
              <Select
                label={t('hrFinance.fields.contract')}
                required
                value={form.contractId ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, contractId: e.target.value }))}
                options={[
                  { value: '', label: t('hrFinance.fields.select') },
                  ...contractRows.map((contract) => ({ value: contract.id, label: contract.contractNumber })),
                ]}
              />
              <Input
                label={t('hrFinance.fields.sharePercent')}
                numeric="decimal"
                value={form.sharePercent ?? '100.00'}
                onChange={(e) => setForm((f) => ({ ...f, sharePercent: e.target.value }))}
                required
              />
            </>
          ) : null}
          {modal === 'generate' || modal === 'manual' ? (
            <Select
              label={t('hrFinance.fields.period')}
              required={modal === 'generate'}
              value={form.payrollPeriodId ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, payrollPeriodId: e.target.value }))}
              options={[
                { value: '', label: t('hrFinance.fields.select') },
                ...periodRows.map((period) => ({
                  value: String(period.id),
                  label: `${text(period.name)} (${text(period.periodNumber)})`,
                })),
              ]}
            />
          ) : null}
          {modal === 'manual' ? (
            <>
              <Input label={t('hrFinance.columns.amount')} numeric="decimal" value={form.amount ?? ''} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
              <Input label={t('hrFinance.fields.notes')} value={form.notes ?? ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </>
          ) : null}
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          <ModalActions>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              loading={
                createPlanState.isLoading ||
                assignState.isLoading ||
                attributionState.isLoading ||
                generateState.isLoading ||
                manualState.isLoading
              }
            >
              {t('common.save')}
            </Button>
          </ModalActions>
        </form>
      </Modal>
    </>
  )
}
