import { useMemo, useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useApprovePayrollAdjustmentMutation,
  useCreatePayrollAdjustmentMutation,
  useGetPayrollAdjustmentsQuery,
  useGetPayrollPeriodsQuery,
} from '@/features/payroll/api/payrollApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { sanitizeDecimalInput } from '@/utils/numericInput'

const EMPTY_FORM = {
  employeeId: '',
  payrollPeriodId: '',
  direction: 'positive',
  amount: '100.00',
  reason: '',
}

export function AdjustmentsPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('payroll.adjustments.title'))
  const organizationScope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [actionError, setActionError] = useState<string | null>(null)

  const query = useGetPayrollAdjustmentsQuery({ page: 1, pageSize: 50 })
  const periods = useGetPayrollPeriodsQuery({ page: 1, pageSize: 100 })
  const employees = useGetEmployeesQuery(
    {
      page: 1,
      pageSize: 100,
      status: 'active',
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const [approve, approveState] = useApprovePayrollAdjustmentMutation()
  const [createAdjustment, createState] = useCreatePayrollAdjustmentMutation()

  const employeeById = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of employees.data?.items ?? []) {
      const name = [row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')
      map.set(row.id, `${row.employeeNumber} — ${name}`)
    }
    return map
  }, [employees.data])

  const closeModal = () => {
    setOpen(false)
    setFormError(null)
    setForm(EMPTY_FORM)
  }

  return (
    <>
      <PageHeader
        title={t('payroll.adjustments.title')}
        description={t('payroll.adjustments.description')}
        action={
          <Button type="button" onClick={() => setOpen(true)}>
            {t('payroll.adjustments.create')}
          </Button>
        }
      />
      {actionError ? (
        <div className="mb-3">
          <Alert tone="danger">{tm(actionError)}</Alert>
        </div>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('payroll.adjustments.emptyTitle')}
        emptyDescription={t('payroll.adjustments.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table className="table-fixed">
              <THead>
                <TR>
                  <TH className="w-[22%]">{t('payroll.adjustments.columns.employee')}</TH>
                  <TH className="w-[14%]">{t('payroll.adjustments.columns.direction')}</TH>
                  <TH className="w-[14%]">{t('payroll.adjustments.columns.amount')}</TH>
                  <TH className="w-[14%]">{t('payroll.adjustments.columns.status')}</TH>
                  <TH className="w-[22%]">{t('payroll.adjustments.columns.reason')}</TH>
                  <TH className="w-[14%]">{t('payroll.adjustments.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {(data.items as Array<Record<string, string>>).map((row) => (
                  <TR key={row.id}>
                    <TD>{employeeById.get(row.employeeId) ?? row.employeeId}</TD>
                    <TD>{row.direction}</TD>
                    <TD>
                      {row.amount} {row.currency}
                    </TD>
                    <TD>{row.status}</TD>
                    <TD>{row.reason}</TD>
                    <TD>
                      {row.status === 'draft' || row.status === 'pending_approval' ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={approveState.isLoading}
                          onClick={async () => {
                            setActionError(null)
                            try {
                              await approve(row.id).unwrap()
                            } catch (error) {
                              setActionError(normalizeApiError(error).message)
                            }
                          }}
                        >
                          {t('payroll.adjustments.approve')}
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

      <Modal open={open} onClose={closeModal} title={t('payroll.adjustments.createTitle')}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            setFormError(null)
            try {
              await createAdjustment({
                employeeId: form.employeeId,
                payrollPeriodId: form.payrollPeriodId,
                direction: form.direction,
                amount: form.amount,
                reason: form.reason.trim(),
                organizationId: organizationScope.organizationId,
              }).unwrap()
              closeModal()
            } catch (error) {
              setFormError(normalizeApiError(error).message)
            }
          }}
        >
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.adjustments.columns.employee')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={form.employeeId}
              onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
              required
            >
              <option value="">{t('payroll.fields.select')}</option>
              {(employees.data?.items ?? []).map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employeeById.get(employee.id) ?? employee.id}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.fields.period')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={form.payrollPeriodId}
              onChange={(e) => setForm((f) => ({ ...f, payrollPeriodId: e.target.value }))}
              required
            >
              <option value="">{t('payroll.fields.select')}</option>
              {(((periods.data?.items as Array<Record<string, string>>) ?? [])).map((period) => (
                <option key={period.id} value={period.id}>
                  {period.name} ({period.periodNumber})
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.adjustments.columns.direction')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={form.direction}
              onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value }))}
              required
            >
              <option value="positive">{t('payroll.adjustments.directions.positive')}</option>
              <option value="negative">{t('payroll.adjustments.directions.negative')}</option>
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.adjustments.columns.amount')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={form.amount}
              inputMode="decimal"
              onChange={(e) =>
                setForm((f) => ({ ...f, amount: sanitizeDecimalInput(e.target.value) }))
              }
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.adjustments.columns.reason')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              minLength={2}
              required
            />
          </label>
          {formError ? <Alert tone="danger">{tm(formError)}</Alert> : null}
          <Button type="submit" disabled={createState.isLoading}>
            {t('payroll.adjustments.create')}
          </Button>
        </form>
      </Modal>
    </>
  )
}
