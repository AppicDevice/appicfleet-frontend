import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetBranchesQuery } from '@/features/branches/api/branchesApi'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useAssignScheduleMutation,
  useCreateScheduleMutation,
  useGetEmployeeSchedulesQuery,
  useGetSchedulesQuery,
  useGetShiftsQuery,
} from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const

export function SchedulesPage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.schedules.title'))
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.scheduleManage)
  const query = useGetSchedulesQuery({ page: 1, pageSize: 50 })
  const assignments = useGetEmployeeSchedulesQuery({ page: 1, pageSize: 50 }, { skip: !canManage })
  const shifts = useGetShiftsQuery({ page: 1, pageSize: 50 }, { skip: !canManage })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: !canManage || organizationScope.needsOrganization },
  )
  const branches = useGetBranchesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: !canManage || organizationScope.needsOrganization },
  )
  const [createSchedule, createState] = useCreateScheduleMutation()
  const [assignSchedule, assignState] = useAssignScheduleMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState({
    code: '',
    name: '',
    startTime: '09:00',
    endTime: '18:00',
    branchId: '',
    workingDays: 'MON,TUE,WED,THU,FRI',
  })
  const [assign, setAssign] = useState({
    employeeId: '',
    workScheduleId: '',
    shiftDefinitionId: '',
    rotationShiftIds: '',
    effectiveFrom: '',
  })

  const scheduleItems = (query.data?.items ?? []) as Array<Record<string, unknown>>
  const shiftItems = (shifts.data?.items ?? []) as Array<Record<string, unknown>>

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
      <PageHeader
        title={t('workforce.schedules.title')}
        description={t('workforce.schedules.description')}
      />
      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}
      {canManage ? (
        <>
          <section className="mb-6 rounded-lg border border-border p-4">
            <h2 className="mb-2 text-base font-semibold">{t('workforce.schedules.create')}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label={t('workforce.schedules.code')}
                value={form.code}
                onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
              />
              <Input
                label={t('workforce.schedules.name')}
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              />
              <Input
                label={t('workforce.schedules.start')}
                type="time"
                value={form.startTime}
                onChange={(event) => setForm((prev) => ({ ...prev, startTime: event.target.value }))}
              />
              <Input
                label={t('workforce.schedules.end')}
                type="time"
                value={form.endTime}
                onChange={(event) => setForm((prev) => ({ ...prev, endTime: event.target.value }))}
              />
              <Input
                label={t('workforce.schedules.workingDays')}
                value={form.workingDays}
                onChange={(event) => setForm((prev) => ({ ...prev, workingDays: event.target.value }))}
              />
              <Select
                label={t('workforce.schedules.branch')}
                value={form.branchId}
                onChange={(event) => setForm((prev) => ({ ...prev, branchId: event.target.value }))}
                options={[
                  { value: '', label: t('workforce.schedules.allBranches') },
                  ...(branches.data?.items ?? []).map((row) => ({ value: row.id, label: row.name })),
                ]}
              />
            </div>
            <Button
              className="mt-3"
              type="button"
              loading={createState.isLoading}
              onClick={() =>
                void run(() =>
                  createSchedule({
                    code: form.code,
                    name: form.name,
                    startTime: form.startTime.slice(0, 5),
                    endTime: form.endTime.slice(0, 5),
                    branchId: form.branchId || undefined,
                    workingDays: form.workingDays
                      .split(',')
                      .map((day) => day.trim().toUpperCase())
                      .filter((day) => WEEKDAYS.includes(day as (typeof WEEKDAYS)[number])),
                  }).unwrap(),
                )
              }
            >
              {t('workforce.schedules.save')}
            </Button>
          </section>

          <section className="mb-6 rounded-lg border border-border p-4">
            <h2 className="mb-2 text-base font-semibold">{t('workforce.schedules.assign')}</h2>
            <p className="text-muted mb-3 text-sm">{t('workforce.schedules.rotationHint')}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                label={t('workforce.schedules.employee')}
                value={assign.employeeId}
                onChange={(event) => setAssign((prev) => ({ ...prev, employeeId: event.target.value }))}
                options={[
                  { value: '', label: t('workforce.schedules.selectEmployee') },
                  ...(employees.data?.items ?? []).map((row) => ({
                    value: row.id,
                    label: `${row.employeeNumber} — ${[row.firstName, row.lastName].filter(Boolean).join(' ')}`,
                  })),
                ]}
              />
              <Select
                label={t('workforce.schedules.title')}
                value={assign.workScheduleId}
                onChange={(event) => setAssign((prev) => ({ ...prev, workScheduleId: event.target.value }))}
                options={[
                  { value: '', label: t('workforce.schedules.selectSchedule') },
                  ...scheduleItems.map((row) => ({
                    value: String(row.id),
                    label: `${row.code} — ${row.name}`,
                  })),
                ]}
              />
              <Select
                label={t('workforce.shifts.title')}
                value={assign.shiftDefinitionId}
                onChange={(event) =>
                  setAssign((prev) => ({ ...prev, shiftDefinitionId: event.target.value }))
                }
                options={[
                  { value: '', label: t('workforce.schedules.selectShift') },
                  ...shiftItems.map((row) => ({
                    value: String(row.id),
                    label: `${row.code} — ${row.name}`,
                  })),
                ]}
              />
              <Input
                label={t('workforce.schedules.rotation')}
                value={assign.rotationShiftIds}
                onChange={(event) =>
                  setAssign((prev) => ({ ...prev, rotationShiftIds: event.target.value }))
                }
              />
              <Input
                label={t('workforce.schedules.effectiveFrom')}
                type="datetime-local"
                value={assign.effectiveFrom}
                onChange={(event) => setAssign((prev) => ({ ...prev, effectiveFrom: event.target.value }))}
              />
            </div>
            <Button
              className="mt-3"
              type="button"
              loading={assignState.isLoading}
              onClick={() =>
                void run(() =>
                  assignSchedule({
                    employeeId: assign.employeeId,
                    workScheduleId: assign.workScheduleId || undefined,
                    shiftDefinitionId: assign.shiftDefinitionId || undefined,
                    rotationShiftIds: assign.rotationShiftIds
                      ? assign.rotationShiftIds.split(',').map((id) => id.trim()).filter(Boolean)
                      : undefined,
                    effectiveFrom: new Date(assign.effectiveFrom).toISOString(),
                  }).unwrap(),
                )
              }
            >
              {t('workforce.schedules.saveAssign')}
            </Button>
          </section>
        </>
      ) : null}

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('workforce.schedules.emptyTitle')}
        emptyDescription={t('workforce.schedules.emptyDescription')}
      >
        {(data) => {
          const items = (data.items ?? []) as Array<Record<string, unknown>>
          return (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-3 font-medium">{t('workforce.schedules.code')}</th>
                    <th className="p-3 font-medium">{t('workforce.schedules.name')}</th>
                    <th className="p-3 font-medium">{t('workforce.schedules.hours')}</th>
                    <th className="p-3 font-medium">{t('workforce.schedules.timezone')}</th>
                    <th className="p-3 font-medium">{t('workforce.schedules.branch')}</th>
                    <th className="p-3 font-medium">{t('workforce.schedules.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={String(row.id)} className="border-t border-border">
                      <td className="p-3">{String(row.code ?? '—')}</td>
                      <td className="p-3">{String(row.name ?? '—')}</td>
                      <td className="p-3">
                        {String(row.startTime ?? '')} → {String(row.endTime ?? '')}
                      </td>
                      <td className="p-3">{String(row.timezone ?? '—')}</td>
                      <td className="p-3">{String(row.branchId ?? t('workforce.schedules.allBranches'))}</td>
                      <td className="p-3">{String(row.status ?? '—')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }}
      </QueryState>

      {canManage ? (
        <section className="mt-6">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.schedules.assignments')}</h2>
          <QueryState
            data={assignments.data}
            isLoading={assignments.isLoading}
            isFetching={assignments.isFetching && !assignments.isLoading}
            error={assignments.error}
            onRetry={assignments.refetch}
            isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
            emptyTitle={t('workforce.schedules.emptyAssignTitle')}
            emptyDescription={t('workforce.schedules.emptyAssignDescription')}
          >
            {(data) => {
              const items = (data.items ?? []) as Array<Record<string, unknown>>
              return (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="p-3 font-medium">{t('workforce.schedules.employee')}</th>
                        <th className="p-3 font-medium">{t('workforce.shifts.title')}</th>
                        <th className="p-3 font-medium">{t('workforce.schedules.rotation')}</th>
                        <th className="p-3 font-medium">{t('workforce.schedules.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((row) => (
                        <tr key={String(row.id)} className="border-t border-border">
                          <td className="p-3">{String(row.employeeId ?? '—')}</td>
                          <td className="p-3">{String(row.shiftDefinitionId ?? row.workScheduleId ?? '—')}</td>
                          <td className="p-3">
                            {Array.isArray(row.rotationShiftIds)
                              ? (row.rotationShiftIds as string[]).join(', ') || '—'
                              : '—'}
                          </td>
                          <td className="p-3">{String(row.status ?? '—')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }}
          </QueryState>
        </section>
      ) : null}
    </>
  )
}
