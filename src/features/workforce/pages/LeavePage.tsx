import { useMemo, useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useAdjustLeaveBalanceMutation,
  useApproveLeaveRequestMutation,
  useCreateLeaveTypeMutation,
  useGetLeaveBalancesQuery,
  useGetLeaveRequestsQuery,
  useGetLeaveTypesQuery,
  useRejectLeaveRequestMutation,
  useSubmitLeaveRequestMutation,
} from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const LEAVE_PRESETS = [
  { code: 'ANNUAL', name: 'Annual leave', paid: true },
  { code: 'SICK', name: 'Sick leave', paid: true },
  { code: 'EMERGENCY', name: 'Emergency leave', paid: true },
  { code: 'UNPAID', name: 'Unpaid leave', paid: false },
  { code: 'OTHER', name: 'Other leave', paid: true },
]

export function LeavePage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.leave.title'))
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.leaveManage)
  const canApprove = can(PERMISSIONS.leaveApprove)
  const canRequest = can(PERMISSIONS.leaveRequest) || canManage
  const canAdjust = can(PERMISSIONS.leaveBalanceManage)
  const balances = useGetLeaveBalancesQuery({ page: 1, pageSize: 50 })
  const requests = useGetLeaveRequestsQuery({ page: 1, pageSize: 50 })
  const types = useGetLeaveTypesQuery({ page: 1, pageSize: 50 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createType] = useCreateLeaveTypeMutation()
  const [adjustBalance] = useAdjustLeaveBalanceMutation()
  const [submitLeave, submitState] = useSubmitLeaveRequestMutation()
  const [approveLeave] = useApproveLeaveRequestMutation()
  const [rejectLeave] = useRejectLeaveRequestMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [requestForm, setRequestForm] = useState({
    employeeId: '',
    leaveTypeId: '',
    startDate: '',
    endDate: '',
    reason: '',
  })
  const [balanceForm, setBalanceForm] = useState({
    employeeId: '',
    leaveTypeId: '',
    periodYear: '2027',
    days: '21.00',
  })

  const typeItems = ((types.data?.items ?? []) as Array<Record<string, unknown>>)
  const employeeOptions = useMemo(() => {
    const rows = employees.data?.items ?? []
    return [
      { value: '', label: t('workforce.leave.selectEmployee') },
      ...rows.map((row) => ({
        value: row.id,
        label: `${row.employeeNumber} — ${[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}`,
      })),
    ]
  }, [employees.data, t])
  const typeOptions = [
    { value: '', label: t('workforce.leave.selectType') },
    ...typeItems.map((row) => ({ value: String(row.id), label: `${row.code} — ${row.name}` })),
  ]
  const typeName = new Map(typeItems.map((row) => [String(row.id), String(row.name)]))
  const employeeName = new Map(
    (employees.data?.items ?? []).map((row) => [
      row.id,
      `${row.employeeNumber} — ${[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}`,
    ]),
  )

  const run = async (action: () => Promise<unknown>) => {
    setFormError(null)
    try {
      await action()
    } catch (error) {
      setFormError(tm(normalizeApiError(error).message))
    }
  }

  return (
    <>
      <PageHeader title={t('workforce.leave.title')} description={t('workforce.leave.description')} />
      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}

      {canManage ? (
        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.leave.types')}</h2>
          <div className="flex flex-wrap gap-2">
            {LEAVE_PRESETS.map((preset) => (
              <Button
                key={preset.code}
                type="button"
                variant="secondary"
                onClick={() =>
                  void run(() =>
                    createType({
                      code: preset.code,
                      name: preset.name,
                      paid: preset.paid,
                      requiresApproval: true,
                      requiresHrApproval: true,
                    }).unwrap(),
                  )
                }
              >
                {preset.name}
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {canAdjust ? (
        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.leave.adjustBalance')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label={t('workforce.leave.employee')}
              value={balanceForm.employeeId}
              onChange={(event) => setBalanceForm((prev) => ({ ...prev, employeeId: event.target.value }))}
              options={employeeOptions}
            />
            <Select
              label={t('workforce.leave.type')}
              value={balanceForm.leaveTypeId}
              onChange={(event) => setBalanceForm((prev) => ({ ...prev, leaveTypeId: event.target.value }))}
              options={typeOptions}
            />
            <Input
              label={t('workforce.leave.year')}
              value={balanceForm.periodYear}
              numeric="integer"
              onChange={(event) => setBalanceForm((prev) => ({ ...prev, periodYear: event.target.value }))}
            />
            <Input
              label={t('workforce.leave.days')}
              value={balanceForm.days}
              numeric="signed-decimal"
              onChange={(event) => setBalanceForm((prev) => ({ ...prev, days: event.target.value }))}
            />
          </div>
          <Button
            className="mt-3"
            type="button"
            onClick={() =>
              void run(() =>
                adjustBalance({
                  employeeId: balanceForm.employeeId,
                  leaveTypeId: balanceForm.leaveTypeId,
                  periodYear: Number(balanceForm.periodYear),
                  days: balanceForm.days,
                }).unwrap(),
              )
            }
          >
            {t('workforce.leave.saveBalance')}
          </Button>
        </section>
      ) : null}

      {canRequest ? (
        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.leave.apply')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              label={t('workforce.leave.employee')}
              value={requestForm.employeeId}
              onChange={(event) => setRequestForm((prev) => ({ ...prev, employeeId: event.target.value }))}
              options={employeeOptions}
            />
            <Select
              label={t('workforce.leave.type')}
              value={requestForm.leaveTypeId}
              onChange={(event) => setRequestForm((prev) => ({ ...prev, leaveTypeId: event.target.value }))}
              options={typeOptions}
            />
            <Input
              label={t('workforce.leave.start')}
              type="date"
              value={requestForm.startDate}
              onChange={(event) => setRequestForm((prev) => ({ ...prev, startDate: event.target.value }))}
            />
            <Input
              label={t('workforce.leave.end')}
              type="date"
              value={requestForm.endDate}
              onChange={(event) => setRequestForm((prev) => ({ ...prev, endDate: event.target.value }))}
            />
            <Input
              label={t('workforce.leave.reason')}
              value={requestForm.reason}
              onChange={(event) => setRequestForm((prev) => ({ ...prev, reason: event.target.value }))}
            />
          </div>
          <Button
            className="mt-3"
            type="button"
            loading={submitState.isLoading}
            onClick={() =>
              void run(() =>
                submitLeave({
                  employeeId: requestForm.employeeId || undefined,
                  leaveTypeId: requestForm.leaveTypeId,
                  startDate: requestForm.startDate,
                  endDate: requestForm.endDate,
                  reason: requestForm.reason || undefined,
                }).unwrap(),
              )
            }
          >
            {t('workforce.leave.submit')}
          </Button>
        </section>
      ) : null}

      <section className="mb-6" aria-labelledby="leave-balances">
        <h2 id="leave-balances" className="mb-2 text-base font-semibold">
          {t('workforce.leave.balances')}
        </h2>
        <QueryState
          data={balances.data}
          isLoading={balances.isLoading}
          isFetching={balances.isFetching && !balances.isLoading}
          error={balances.error}
          onRetry={balances.refetch}
          isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
          emptyTitle={t('workforce.leave.emptyBalancesTitle')}
          emptyDescription={t('workforce.leave.emptyBalancesDescription')}
        >
          {(data) => {
            const items = (data.items ?? []) as Array<Record<string, unknown>>
            return (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="p-3 font-medium">{t('workforce.leave.employee')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.type')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.year')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.used')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.pending')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.available')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={String(row.id)} className="border-t border-border">
                        <td className="p-3">
                          {employeeName.get(String(row.employeeId)) ?? String(row.employeeId ?? '—')}
                        </td>
                        <td className="p-3">{typeName.get(String(row.leaveTypeId)) ?? String(row.leaveTypeId)}</td>
                        <td className="p-3">{String(row.periodYear ?? '—')}</td>
                        <td className="p-3">{String(row.usedDays ?? '—')}</td>
                        <td className="p-3">{String(row.pendingDays ?? '—')}</td>
                        <td className="p-3 font-medium">{String(row.availableDays ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }}
        </QueryState>
      </section>

      <section aria-labelledby="leave-requests">
        <h2 id="leave-requests" className="mb-2 text-base font-semibold">
          {t('workforce.leave.requests')}
        </h2>
        <QueryState
          data={requests.data}
          isLoading={requests.isLoading}
          isFetching={requests.isFetching && !requests.isLoading}
          error={requests.error}
          onRetry={requests.refetch}
          isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
          emptyTitle={t('workforce.leave.emptyRequestsTitle')}
          emptyDescription={t('workforce.leave.emptyRequestsDescription')}
        >
          {(data) => {
            const items = (data.items ?? []) as Array<Record<string, unknown>>
            return (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[56rem] table-auto border-collapse text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="p-3 font-medium">{t('workforce.leave.employee')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.type')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.start')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.end')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.days')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.status')}</th>
                      <th className="p-3 font-medium">{t('workforce.leave.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => {
                      const status = String(row.status ?? '')
                      const pending = status === 'SUBMITTED' || status === 'UNDER_REVIEW'
                      return (
                        <tr key={String(row.id)} className="border-t border-border">
                          <td className="p-3">
                            {employeeName.get(String(row.employeeId)) ?? String(row.employeeId ?? '—')}
                          </td>
                          <td className="p-3">{typeName.get(String(row.leaveTypeId)) ?? String(row.leaveTypeId)}</td>
                          <td className="p-3">{String(row.startDate ?? '—')}</td>
                          <td className="p-3">{String(row.endDate ?? '—')}</td>
                          <td className="p-3">{String(row.daysRequested ?? '—')}</td>
                          <td className="p-3">
                            <span aria-label={status}>{status || '—'}</span>
                          </td>
                          <td className="p-3">
                            {canApprove && pending ? (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => void run(() => approveLeave(String(row.id)).unwrap())}
                                >
                                  {status === 'UNDER_REVIEW'
                                    ? t('workforce.leave.hrApprove')
                                    : t('workforce.leave.managerApprove')}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => void run(() => rejectLeave(String(row.id)).unwrap())}
                                >
                                  {t('workforce.leave.reject')}
                                </Button>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )
          }}
        </QueryState>
      </section>
    </>
  )
}
