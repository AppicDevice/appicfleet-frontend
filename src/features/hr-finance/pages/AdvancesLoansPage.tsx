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
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import {
  useApprovePayrollAdvanceMutation,
  useCreatePayrollAdvanceMutation,
  useDisbursePayrollAdvanceMutation,
  useGetPayrollAdvancesQuery,
  useRepayPayrollAdvanceMutation,
} from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, employeeName, employeeOptions, text } from '@/features/hr-finance/hrFinanceShared'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function AdvancesLoansPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.advances.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [repayId, setRepayId] = useState<string | null>(null)
  const [repayAmount, setRepayAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    employeeId: '',
    kind: 'salary_advance',
    principalAmount: '',
    installmentAmount: '',
    notes: '',
  })
  const query = useGetPayrollAdvancesQuery({ page: 1, pageSize: 50 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, status: 'active', organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createAdvance, createState] = useCreatePayrollAdvanceMutation()
  const [approveAdvance] = useApprovePayrollAdvanceMutation()
  const [disburseAdvance] = useDisbursePayrollAdvanceMutation()
  const [repayAdvance, repayState] = useRepayPayrollAdvanceMutation()
  const employeeRows = employees.data?.items ?? []

  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('hrFinance.advances.title')}
        description={t('hrFinance.advances.description')}
        action={
          can(PERMISSIONS.payrollAdjust) ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t('hrFinance.advances.create')}
            </Button>
          ) : undefined
        }
      />
      {error && !open && !repayId ? (
        <div className="mb-3">
          <Alert tone="danger">{tm(error)}</Alert>
        </div>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => asRows(data).length === 0}
        emptyTitle={t('hrFinance.advances.emptyTitle')}
        emptyDescription={t('hrFinance.advances.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hrFinance.columns.employee')}</TH>
                  <TH>{t('hrFinance.fields.kind')}</TH>
                  <TH>{t('hrFinance.columns.remaining')}</TH>
                  <TH>{t('hrFinance.columns.status')}</TH>
                  <TH>{t('hrFinance.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{employeeName(employeeRows, row.employeeId)}</TD>
                    <TD>{text(row.kind)}</TD>
                    <TD>
                      {text(row.remainingBalance)} {text(row.currency)}
                    </TD>
                    <TD>{text(row.status)}</TD>
                    <TD>
                      <div className="flex flex-wrap gap-2">
                        {can(PERMISSIONS.payrollApprove) && String(row.status) === 'draft' ? (
                          <Button type="button" size="sm" onClick={() => void run(() => approveAdvance(String(row.id)).unwrap())}>
                            {t('hrFinance.actions.approve')}
                          </Button>
                        ) : null}
                        {can(PERMISSIONS.payrollPay) &&
                        ['active', 'approved'].includes(String(row.status)) &&
                        !row.disbursedAt &&
                        String(row.kind) !== 'reimbursement' ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => void run(() => disburseAdvance(String(row.id)).unwrap())}>
                            {t('hrFinance.actions.disburse')}
                          </Button>
                        ) : null}
                        {can(PERMISSIONS.payrollAdjust) && row.disbursedAt && String(row.status) !== 'completed' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRepayId(String(row.id))
                              setRepayAmount(String(row.installmentAmount ?? ''))
                            }}
                          >
                            {t('hrFinance.actions.repay')}
                          </Button>
                        ) : null}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </QueryState>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('hrFinance.advances.create')}
        description={t('hrFinance.advances.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await createAdvance({ ...form, organizationId: organizationScope.organizationId }).unwrap()
              setOpen(false)
            })
          }}
        >
          <Select
            label={t('hrFinance.columns.employee')}
            required
            value={form.employeeId}
            onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
            options={employeeOptions(employeeRows, t('hrFinance.fields.select'))}
          />
          <Select
            label={t('hrFinance.fields.kind')}
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
            options={[
              { value: 'salary_advance', label: t('hrFinance.advances.kinds.salaryAdvance') },
              { value: 'loan', label: t('hrFinance.advances.kinds.loan') },
              { value: 'business_float', label: t('hrFinance.advances.kinds.businessFloat') },
              { value: 'reimbursement', label: t('hrFinance.advances.kinds.reimbursement') },
            ]}
          />
          <Input label={t('hrFinance.fields.principalAmount')} numeric="decimal" value={form.principalAmount} onChange={(e) => setForm((f) => ({ ...f, principalAmount: e.target.value }))} required />
          <Input label={t('hrFinance.fields.installmentAmount')} numeric="decimal" value={form.installmentAmount} onChange={(e) => setForm((f) => ({ ...f, installmentAmount: e.target.value }))} required />
          <Input label={t('hrFinance.fields.notes')} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={createState.isLoading}>
              {t('common.save')}
            </Button>
          </ModalActions>
        </form>
      </Modal>
      <Modal
        open={Boolean(repayId)}
        onClose={() => setRepayId(null)}
        title={t('hrFinance.actions.repay')}
        description={t('hrFinance.advances.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!repayId) return
            void run(async () => {
              await repayAdvance({ id: repayId, amount: repayAmount }).unwrap()
              setRepayId(null)
            })
          }}
        >
          <Input label={t('hrFinance.columns.amount')} numeric="decimal" value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)} required />
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setRepayId(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={repayState.isLoading}>
              {t('common.save')}
            </Button>
          </ModalActions>
        </form>
      </Modal>
    </>
  )
}
