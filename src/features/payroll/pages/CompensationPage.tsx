import { useEffect, useMemo, useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useApprovePayrollFormulaFinanceMutation,
  useApprovePayrollFormulaHrMutation,
  useApprovePayrollFormulaLegalMutation,
  useApproveSalaryComponentMutation,
  useAssignCompensationMutation,
  useCreateSalaryComponentMutation,
  useGetCompensationAssignmentsQuery,
  useGetPayrollFormulaQuery,
  useGetSalaryComponentsQuery,
  useSavePayrollFormulaMutation,
} from '@/features/payroll/api/payrollApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { sanitizeDecimalInput } from '@/utils/numericInput'

const EMPTY_COMPONENT = {
  code: 'BASIC',
  name: 'Basic salary',
  componentType: 'earning',
  category: 'basic',
  calculationMethod: 'fixed',
  fixedAmount: '5000.00',
  effectiveFrom: '',
}

const EMPTY_ASSIGNMENT = {
  employeeId: '',
  basicSalary: '5000.00',
  salaryComponentId: '',
  effectiveFrom: '',
  currency: 'AED',
}

export function CompensationPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('payroll.compensation.title'))
  const organizationScope = useOrganizationScope()
  const [componentOpen, setComponentOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [componentForm, setComponentForm] = useState(EMPTY_COMPONENT)
  const [assignForm, setAssignForm] = useState(EMPTY_ASSIGNMENT)
  const [formulaForm, setFormulaForm] = useState({
    unpaidLeaveDivisor: '30',
    dailyRateBasis: 'BASIC',
    eosSalaryBasis: 'BASIC',
    eosDaysPerYear: '',
    eosMaxDays: '',
  })

  const components = useGetSalaryComponentsQuery({ page: 1, pageSize: 100 })
  const assignments = useGetCompensationAssignmentsQuery({ page: 1, pageSize: 100 })
  const formula = useGetPayrollFormulaQuery(
    { organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const employees = useGetEmployeesQuery(
    {
      page: 1,
      pageSize: 100,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const [createComponent, createState] = useCreateSalaryComponentMutation()
  const [assignCompensation, assignState] = useAssignCompensationMutation()
  const [approveComponent] = useApproveSalaryComponentMutation()
  const [saveFormula, saveFormulaState] = useSavePayrollFormulaMutation()
  const [approveFormulaHr] = useApprovePayrollFormulaHrMutation()
  const [approveFormulaLegal] = useApprovePayrollFormulaLegalMutation()
  const [approveFormulaFinance] = useApprovePayrollFormulaFinanceMutation()

  const componentItems = (components.data?.items as Array<Record<string, string>> | undefined) ?? []
  const activeComponents = componentItems.filter((row) => String(row.status).toLowerCase() === 'active')
  const basicComponents = activeComponents.filter(
    (row) => String(row.category).toLowerCase() === 'basic',
  )
  useEffect(() => {
    if (!formula.data) return
    setFormulaForm({
      unpaidLeaveDivisor: String(formula.data.unpaidLeaveDivisor ?? '30'),
      dailyRateBasis: String(formula.data.dailyRateBasis ?? 'BASIC').toUpperCase(),
      eosSalaryBasis: String(formula.data.eosSalaryBasis ?? 'BASIC').toUpperCase(),
      eosDaysPerYear: formula.data.eosDaysPerYear ? String(formula.data.eosDaysPerYear) : '',
      eosMaxDays: formula.data.eosMaxDays ? String(formula.data.eosMaxDays) : '',
    })
  }, [formula.data])

  const employeeById = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of employees.data?.items ?? []) {
      const name = [row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')
      map.set(row.id, `${row.employeeNumber} — ${name}`)
    }
    return map
  }, [employees.data])

  const closeComponent = () => {
    setComponentOpen(false)
    setFormError(null)
    setComponentForm(EMPTY_COMPONENT)
  }

  const closeAssign = () => {
    setAssignOpen(false)
    setFormError(null)
    setAssignForm(EMPTY_ASSIGNMENT)
  }

  const openAssign = () => {
    setFormError(null)
    // Default to year-start so assignments cover open/historical payroll periods.
    const yearStart = `${new Date().getUTCFullYear()}-01-01`
    setAssignForm({
      ...EMPTY_ASSIGNMENT,
      salaryComponentId: basicComponents[0]?.id ?? '',
      effectiveFrom: yearStart,
    })
    setAssignOpen(true)
  }

  return (
    <>
      <PageHeader
        title={t('payroll.compensation.title')}
        description={t('payroll.compensation.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => setComponentOpen(true)}>
              {t('payroll.compensation.createComponent')}
            </Button>
            <Button type="button" onClick={openAssign}>
              {t('payroll.compensation.assign')}
            </Button>
          </div>
        }
      />

      <section className="mb-8 space-y-3" aria-labelledby="formula-heading">
        <h2 id="formula-heading" className="text-base font-semibold">
          {t('payroll.compensation.formulas')}
        </h2>
        <p className="text-muted text-xs">{t('payroll.compensation.formulaHint')}</p>
        <p className="text-sm">
          {t('payroll.compensation.columns.status')}: {String(formula.data?.status ?? 'draft')}
        </p>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault()
            setFormError(null)
            try {
              await saveFormula({
                ...formulaForm,
                organizationId: organizationScope.organizationId,
                eosDaysPerYear: formulaForm.eosDaysPerYear || undefined,
                eosMaxDays: formulaForm.eosMaxDays || undefined,
              }).unwrap()
            } catch (error) {
              setFormError(normalizeApiError(error).message)
            }
          }}
        >
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.unpaidLeaveDivisor')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={formulaForm.unpaidLeaveDivisor}
              onChange={(e) => setFormulaForm((f) => ({ ...f, unpaidLeaveDivisor: e.target.value }))}
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.dailyRateBasis')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={formulaForm.dailyRateBasis}
              onChange={(e) => setFormulaForm((f) => ({ ...f, dailyRateBasis: e.target.value }))}
            >
              <option value="BASIC">{t('payroll.compensation.basisBasic')}</option>
              <option value="GROSS">{t('payroll.compensation.basisGross')}</option>
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.eosDaysPerYear')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={formulaForm.eosDaysPerYear}
              onChange={(e) => setFormulaForm((f) => ({ ...f, eosDaysPerYear: e.target.value }))}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.eosMaxDays')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={formulaForm.eosMaxDays}
              onChange={(e) => setFormulaForm((f) => ({ ...f, eosMaxDays: e.target.value }))}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.eosSalaryBasis')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={formulaForm.eosSalaryBasis}
              onChange={(e) => setFormulaForm((f) => ({ ...f, eosSalaryBasis: e.target.value }))}
            >
              <option value="BASIC">{t('payroll.compensation.basisBasic')}</option>
              <option value="GROSS">{t('payroll.compensation.basisGross')}</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" disabled={saveFormulaState.isLoading}>
              {t('common.save')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFormError(null)
                void approveFormulaHr({ organizationId: organizationScope.organizationId })
                  .unwrap()
                  .catch((error) => setFormError(normalizeApiError(error).message))
              }}
            >
              {t('payroll.compensation.approveHr')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFormError(null)
                void approveFormulaLegal({ organizationId: organizationScope.organizationId })
                  .unwrap()
                  .catch((error) => setFormError(normalizeApiError(error).message))
              }}
            >
              {t('payroll.compensation.approveLegal')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFormError(null)
                void approveFormulaFinance({
                  organizationId: organizationScope.organizationId,
                })
                  .unwrap()
                  .catch((error) => setFormError(normalizeApiError(error).message))
              }}
            >
              {t('payroll.compensation.approveFinance')}
            </Button>
          </div>
          {formError ? <Alert tone="danger">{tm(formError)}</Alert> : null}
        </form>
      </section>

      <section className="mb-8" aria-labelledby="components-heading">
        <h2 id="components-heading" className="mb-3 text-base font-semibold">
          {t('payroll.compensation.components')}
        </h2>
        <QueryState
          data={components.data}
          isLoading={components.isLoading}
          isFetching={components.isFetching && !components.isLoading}
          error={components.error}
          onRetry={components.refetch}
          isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
          emptyTitle={t('payroll.compensation.emptyComponents')}
          emptyDescription={t('payroll.compensation.emptyComponentsDescription')}
        >
          {(data) => (
            <div className="border-line bg-surface overflow-hidden rounded-lg border">
              <Table className="table-fixed">
                <THead>
                  <TR>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.code')}</TH>
                    <TH className="w-[28%]">{t('payroll.compensation.columns.name')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.type')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.category')}</TH>
                    <TH className="w-[14%]">{t('payroll.compensation.columns.amount')}</TH>
                    <TH className="w-[14%]">{t('payroll.compensation.columns.status')}</TH>
                    <TH className="w-[12%]">{t('payroll.runs.columns.actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {(data.items as Array<Record<string, string>>).map((row) => (
                    <TR key={row.id}>
                      <TD>{row.code}</TD>
                      <TD>{row.name}</TD>
                      <TD>{row.componentType}</TD>
                      <TD>{row.category}</TD>
                      <TD>{row.fixedAmount ?? row.percentage ?? '—'}</TD>
                      <TD>{row.status}</TD>
                      <TD>
                        {String(row.status).toLowerCase() === 'pending_approval' ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setFormError(null)
                              void approveComponent(row.id)
                                .unwrap()
                                .catch((error) => setFormError(normalizeApiError(error).message))
                            }}
                          >
                            {t('payroll.compensation.approveComponent')}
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
      </section>

      <section aria-labelledby="assignments-heading">
        <h2 id="assignments-heading" className="mb-3 text-base font-semibold">
          {t('payroll.compensation.assignments')}
        </h2>
        <QueryState
          data={assignments.data}
          isLoading={assignments.isLoading}
          isFetching={assignments.isFetching && !assignments.isLoading}
          error={assignments.error}
          onRetry={assignments.refetch}
          isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
          emptyTitle={t('payroll.compensation.emptyAssignments')}
          emptyDescription={t('payroll.compensation.emptyAssignmentsDescription')}
        >
          {(data) => (
            <div className="border-line bg-surface overflow-hidden rounded-lg border">
              <Table className="table-fixed">
                <THead>
                  <TR>
                    <TH className="w-[28%]">{t('payroll.compensation.columns.employee')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.currency')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.basic')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.status')}</TH>
                    <TH className="w-[18%]">{t('payroll.compensation.columns.effectiveFrom')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {(data.items as Array<Record<string, string>>).map((row) => (
                    <TR key={row.id}>
                      <TD>{employeeById.get(row.employeeId) ?? row.employeeId}</TD>
                      <TD>{row.currency}</TD>
                      <TD>{row.basicSalary ?? '—'}</TD>
                      <TD>{row.status}</TD>
                      <TD>{row.effectiveFrom?.slice(0, 10)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </QueryState>
      </section>

      <Modal
        open={componentOpen}
        onClose={closeComponent}
        title={t('payroll.compensation.createComponentTitle')}
      >
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            setFormError(null)
            try {
              await createComponent({
                ...componentForm,
                fixedAmount: componentForm.fixedAmount || undefined,
                effectiveFrom: new Date(componentForm.effectiveFrom).toISOString(),
                organizationId: organizationScope.organizationId,
              }).unwrap()
              closeComponent()
            } catch (error) {
              setFormError(normalizeApiError(error).message)
            }
          }}
        >
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.code')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={componentForm.code}
              onChange={(e) => setComponentForm((f) => ({ ...f, code: e.target.value }))}
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.name')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={componentForm.name}
              onChange={(e) => setComponentForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.amount')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={componentForm.fixedAmount}
              inputMode="decimal"
              onChange={(e) =>
                setComponentForm((f) => ({
                  ...f,
                  fixedAmount: sanitizeDecimalInput(e.target.value),
                }))
              }
              placeholder="5000.00"
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.effectiveFrom')}</span>
            <input
              type="date"
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={componentForm.effectiveFrom}
              onChange={(e) => setComponentForm((f) => ({ ...f, effectiveFrom: e.target.value }))}
              required
            />
          </label>
          {formError ? <Alert tone="danger">{tm(formError)}</Alert> : null}
          <Button type="submit" disabled={createState.isLoading}>
            {t('payroll.compensation.createComponent')}
          </Button>
        </form>
      </Modal>

      <Modal open={assignOpen} onClose={closeAssign} title={t('payroll.compensation.assignTitle')}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault()
            setFormError(null)
            if (!assignForm.employeeId) {
              setFormError(t('payroll.compensation.validation.employeeRequired'))
              return
            }
            if (!assignForm.salaryComponentId && basicComponents.length === 0) {
              setFormError(t('payroll.compensation.validation.basicComponentRequired'))
              return
            }
            try {
              const componentId = assignForm.salaryComponentId || basicComponents[0]?.id
              const extraLines = activeComponents
                .filter(
                  (row) =>
                    row.id !== componentId &&
                    String(row.componentType).toLowerCase() === 'earning' &&
                    String(row.category).toLowerCase() !== 'basic',
                )
                .map((row) => ({
                  salaryComponentId: row.id,
                  calculationMethod: row.calculationMethod || 'fixed',
                  fixedAmount: row.fixedAmount,
                  percentage: row.percentage,
                }))
              await assignCompensation({
                employeeId: assignForm.employeeId,
                basicSalary: assignForm.basicSalary,
                currency: assignForm.currency,
                effectiveFrom: new Date(assignForm.effectiveFrom).toISOString(),
                organizationId: organizationScope.organizationId,
                lines: [
                  ...(componentId ? [{ salaryComponentId: componentId, calculationMethod: 'fixed' }] : []),
                  ...extraLines,
                ],
              }).unwrap()
              closeAssign()
            } catch (error) {
              setFormError(normalizeApiError(error).message)
            }
          }}
        >
          <p className="text-muted text-xs">{t('payroll.compensation.assignHint')}</p>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.employee')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={assignForm.employeeId}
              onChange={(e) => setAssignForm((f) => ({ ...f, employeeId: e.target.value }))}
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
            <span className="font-medium">{t('payroll.compensation.columns.basic')}</span>
            <input
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={assignForm.basicSalary}
              inputMode="decimal"
              onChange={(e) =>
                setAssignForm((f) => ({
                  ...f,
                  basicSalary: sanitizeDecimalInput(e.target.value),
                }))
              }
              placeholder="5000.00"
              required
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.component')}</span>
            <select
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={assignForm.salaryComponentId}
              onChange={(e) => setAssignForm((f) => ({ ...f, salaryComponentId: e.target.value }))}
              required={basicComponents.length > 0}
            >
              <option value="">{t('payroll.fields.select')}</option>
              {(basicComponents.length > 0 ? basicComponents : componentItems).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code} — {row.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{t('payroll.compensation.columns.effectiveFrom')}</span>
            <input
              type="date"
              className="w-full rounded border border-border bg-surface px-3 py-2"
              value={assignForm.effectiveFrom}
              onChange={(e) => setAssignForm((f) => ({ ...f, effectiveFrom: e.target.value }))}
              required
            />
          </label>
          {formError ? <Alert tone="danger">{tm(formError)}</Alert> : null}
          <Button type="submit" disabled={assignState.isLoading}>
            {t('payroll.compensation.assign')}
          </Button>
        </form>
      </Modal>
    </>
  )
}
