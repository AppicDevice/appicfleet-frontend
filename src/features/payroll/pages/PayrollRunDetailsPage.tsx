import { useState } from 'react'
import { useParams } from 'react-router'
import { appConfig } from '@/config/app.config'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useApproveInactivePayrollExceptionMutation,
  useApprovePayrollRunMutation,
  useCalculatePayrollRunMutation,
  useGetPayrollRunReviewQuery,
  useHrReviewPayrollRunMutation,
  usePayPayrollRunMutation,
  usePreparePayrollPaymentMutation,
  useReconcilePayrollRunMutation,
  useSubmitPayrollRunMutation,
} from '@/features/payroll/api/payrollApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

function money(value: unknown) {
  return value != null ? String(value) : '—'
}

function lineText(lines: unknown) {
  if (!Array.isArray(lines) || lines.length === 0) return '—'
  return lines
    .map((line) => {
      const row = line as Record<string, unknown>
      return `${String(row.name ?? row.code)} ${money(row.amount)}`
    })
    .join('; ')
}

export function PayrollRunDetailsPage() {
  const { t, tm } = useTranslation()
  const { runId = '' } = useParams()
  useDocumentTitle(t('payroll.runDetail.title'))
  const [actionError, setActionError] = useState<string | null>(null)
  const [reconcileRef, setReconcileRef] = useState('')
  const [exceptionEmployeeId, setExceptionEmployeeId] = useState('')
  const [exceptionReason, setExceptionReason] = useState('')
  const organizationScope = useOrganizationScope()
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const query = useGetPayrollRunReviewQuery(runId, { skip: !runId })
  const [calculate, calcState] = useCalculatePayrollRunMutation()
  const [submit, submitState] = useSubmitPayrollRunMutation()
  const [hrReview, hrState] = useHrReviewPayrollRunMutation()
  const [approve, approveState] = useApprovePayrollRunMutation()
  const [prepare, prepareState] = usePreparePayrollPaymentMutation()
  const [pay, payState] = usePayPayrollRunMutation()
  const [reconcile, reconcileState] = useReconcilePayrollRunMutation()
  const [approveException, exceptionState] = useApproveInactivePayrollExceptionMutation()

  const runAction = async (action: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await action()
      await query.refetch()
    } catch (error) {
      setActionError(normalizeApiError(error).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('payroll.runDetail.title')}
        description={t('payroll.runDetail.description')}
        back={{
          to: appConfig.routes.payrollRuns,
          label: t('common.backTo', { name: t('navigation.payrollRuns') }),
        }}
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
        isEmpty={() => false}
        emptyTitle={t('payroll.emptyTitle')}
        emptyDescription={t('payroll.emptyDescription')}
      >
        {(data) => {
          const run = (data.run ?? {}) as Record<string, string | number>
          const calculations = (data.calculations ?? []) as Array<Record<string, unknown>>
          const exceptions = (data.exceptions ?? []) as Array<Record<string, unknown>>
          const status = String(run.status ?? '')
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-3 text-sm">
                <span>
                  <strong>{t('payroll.runs.columns.number')}:</strong> {String(run.runNumber)}
                </span>
                <span>
                  <strong>{t('payroll.runs.columns.status')}:</strong>{' '}
                  <span className="uppercase">{status}</span>
                </span>
                <span>
                  <strong>{t('payroll.runs.columns.employees')}:</strong>{' '}
                  {String(run.employeeCount ?? 0)}
                </span>
                <span>
                  <strong>{t('payroll.runs.columns.gross')}:</strong>{' '}
                  {run.grossTotal != null ? String(run.grossTotal) : '—'}
                </span>
                <span>
                  <strong>{t('payroll.runs.columns.net')}:</strong>{' '}
                  {run.netTotal != null ? String(run.netTotal) : '—'}
                </span>
                {run.accountingJournalId ? (
                  <span>
                    <strong>{t('payroll.runDetail.accrualJournal')}:</strong>{' '}
                    {String(run.accountingJournalId)}
                  </span>
                ) : null}
                {run.paymentJournalId ? (
                  <span>
                    <strong>{t('payroll.runDetail.paymentJournal')}:</strong>{' '}
                    {String(run.paymentJournalId)}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {['open', 'processing', 'calculated'].includes(status) ? (
                  <Button
                    type="button"
                    disabled={calcState.isLoading}
                    onClick={() => void runAction(() => calculate({ id: runId }).unwrap())}
                  >
                    {t('payroll.runDetail.calculate')}
                  </Button>
                ) : null}
                {status === 'calculated' ? (
                  <Button
                    type="button"
                    disabled={submitState.isLoading}
                    onClick={() => void runAction(() => submit(runId).unwrap())}
                  >
                    {t('payroll.runDetail.submit')}
                  </Button>
                ) : null}
                {status === 'hr_review' || status === 'pending_approval' ? (
                  <Button
                    type="button"
                    disabled={hrState.isLoading}
                    onClick={() => void runAction(() => hrReview(runId).unwrap())}
                  >
                    {t('payroll.runDetail.hrReview')}
                  </Button>
                ) : null}
                {status === 'finance_approval' || status === 'pending_approval' ? (
                  <Button
                    type="button"
                    disabled={approveState.isLoading}
                    onClick={() => void runAction(() => approve(runId).unwrap())}
                  >
                    {t('payroll.runDetail.financeApprove')}
                  </Button>
                ) : null}
                {status === 'posted' || status === 'approved' ? (
                  <Button
                    type="button"
                    disabled={prepareState.isLoading}
                    onClick={() =>
                      void runAction(() =>
                        prepare({ id: runId, paymentMethod: 'bank_transfer' }).unwrap(),
                      )
                    }
                  >
                    {t('payroll.runDetail.preparePayment')}
                  </Button>
                ) : null}
                {status === 'payment_prepared' ? (
                  <Button
                    type="button"
                    disabled={payState.isLoading}
                    onClick={() =>
                      void runAction(() =>
                        pay({ id: runId, paymentMethod: 'bank_transfer' }).unwrap(),
                      )
                    }
                  >
                    {t('payroll.runDetail.pay')}
                  </Button>
                ) : null}
                {status === 'paid' ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-sm">
                      <span className="mb-1 block font-medium">
                        {t('payroll.runDetail.reconciliationReference')}
                      </span>
                      <input
                        className="rounded border border-border bg-surface px-3 py-2"
                        value={reconcileRef}
                        onChange={(e) => setReconcileRef(e.target.value)}
                      />
                    </label>
                    <Button
                      type="button"
                      disabled={reconcileState.isLoading || !reconcileRef.trim()}
                      onClick={() =>
                        void runAction(() =>
                          reconcile({
                            id: runId,
                            reconciliationReference: reconcileRef.trim(),
                          }).unwrap(),
                        )
                      }
                    >
                      {t('payroll.runDetail.reconcile')}
                    </Button>
                  </div>
                ) : null}
              </div>

              {['open', 'processing', 'calculated'].includes(status) ? (
                <section className="border-line bg-surface space-y-2 rounded-lg border p-3">
                  <h2 className="text-base font-semibold">{t('payroll.runDetail.inactiveException')}</h2>
                  <p className="text-muted text-xs">{t('payroll.runDetail.inactiveExceptionHint')}</p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      className="rounded border border-border bg-surface px-3 py-2 text-sm"
                      value={exceptionEmployeeId}
                      onChange={(e) => setExceptionEmployeeId(e.target.value)}
                    >
                      <option value="">{t('payroll.fields.select')}</option>
                      {(employees.data?.items ?? [])
                        .filter((employee) =>
                          !['probation', 'confirmed', 'active', 'on_leave'].includes(
                            String(employee.status).toLowerCase(),
                          ),
                        )
                        .map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {employee.employeeNumber}
                          </option>
                        ))}
                    </select>
                    <input
                      className="rounded border border-border bg-surface px-3 py-2 text-sm"
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      placeholder={t('payroll.runDetail.exceptionReason')}
                    />
                    <Button
                      type="button"
                      disabled={
                        exceptionState.isLoading || !exceptionEmployeeId || exceptionReason.trim().length < 2
                      }
                      onClick={() =>
                        void runAction(() =>
                          approveException({
                            id: runId,
                            employeeId: exceptionEmployeeId,
                            reason: exceptionReason.trim(),
                          }).unwrap(),
                        )
                      }
                    >
                      {t('payroll.runDetail.approveException')}
                    </Button>
                  </div>
                </section>
              ) : null}

              {exceptions.length > 0 ? (
                <section aria-labelledby="payroll-exceptions-heading">
                  <h2 id="payroll-exceptions-heading" className="mb-2 text-base font-semibold">
                    {t('payroll.runDetail.exceptions')}
                  </h2>
                  <p className="text-muted mb-2 text-xs">{t('payroll.runDetail.exceptionsHint')}</p>
                  <div className="border-line bg-surface overflow-hidden rounded-lg border">
                    <Table className="table-fixed">
                      <THead>
                        <TR>
                          <TH className="w-[30%]">{t('payroll.runDetail.employeeNumber')}</TH>
                          <TH className="w-[70%]">{t('payroll.runDetail.exceptionDetail')}</TH>
                        </TR>
                      </THead>
                      <TBody>
                        {exceptions.map((row) => (
                          <TR key={String(row.id)}>
                            <TD>{String(row.employeeNumber)}</TD>
                            <TD>
                              {Array.isArray(row.exceptions)
                                ? (row.exceptions as Array<{ message: string }>)
                                    .map((e) => e.message)
                                    .join('; ')
                                : '—'}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                </section>
              ) : null}

              <section aria-labelledby="payroll-review-heading">
                <h2 id="payroll-review-heading" className="mb-2 text-base font-semibold">
                  {t('payroll.runDetail.review')}
                </h2>
                <div className="border-line bg-surface overflow-x-auto rounded-lg border">
                  <Table>
                    <THead>
                      <TR>
                        <TH>{t('payroll.runDetail.employeeNumber')}</TH>
                        <TH>{t('payroll.runs.columns.gross')}</TH>
                        <TH>{t('payroll.runDetail.allowances')}</TH>
                        <TH>{t('payroll.runDetail.overtime')}</TH>
                        <TH>{t('payroll.kpis.deductions')}</TH>
                        <TH>{t('payroll.runs.columns.net')}</TH>
                        <TH>{t('payroll.runDetail.previousNet')}</TH>
                        <TH>{t('payroll.runDetail.details')}</TH>
                        <TH>{t('payroll.runs.columns.status')}</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {calculations.map((row) => (
                        <TR key={String(row.id)}>
                          <TD>{String(row.employeeNumber)}</TD>
                          <TD>{money(row.grossPay)}</TD>
                          <TD>{money(row.allowanceTotal)}</TD>
                          <TD>{money(row.overtimeTotal)}</TD>
                          <TD>{money(row.totalDeductions)}</TD>
                          <TD>{money(row.netPay)}</TD>
                          <TD>{money(row.previousNetPay)}</TD>
                          <TD>
                            {t('payroll.runDetail.earnings')}: {lineText(row.earnings)}
                            <br />
                            {t('payroll.runDetail.deductionLines')}: {lineText(row.deductions)}
                          </TD>
                          <TD>
                            {row.hasExceptions
                              ? t('payroll.runDetail.hasExceptions')
                              : t('payroll.runDetail.ok')}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              </section>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
