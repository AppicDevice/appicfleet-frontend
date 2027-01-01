import { useMemo, useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { PermissionDeniedState } from '@/components/feedback/PermissionDeniedState'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useClockInMutation,
  useClockOutMutation,
  useGetAttendanceListQuery,
  useGetTodayAttendanceQuery,
  useMarkAbsentMutation,
} from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

function formatMinutes(value: unknown) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '—'
  const h = Math.floor(n / 60)
  const m = n % 60
  return `${h}h ${m}m`
}

function formatClock(value: unknown) {
  return value ? new Date(String(value)).toLocaleString() : '—'
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : undefined
}

export function AttendancePage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.attendance.title'))
  const organizationScope = useOrganizationScope()
  const canClock = can(PERMISSIONS.attendanceClock) || can(PERMISSIONS.attendanceManage)
  const canManage = can(PERMISSIONS.attendanceManage)
  const canViewTeam = can(PERMISSIONS.attendanceView) || canManage
  const today = useGetTodayAttendanceQuery(undefined, { skip: !canClock && !canViewTeam })
  const [employeeId, setEmployeeId] = useState('')
  const [at, setAt] = useState('')
  const [absentDate, setAbsentDate] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const list = useGetAttendanceListQuery(
    { page: 1, pageSize: 50, employeeId: employeeId || undefined },
    { skip: !canViewTeam && !canClock },
  )
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: !canManage || organizationScope.needsOrganization },
  )
  const [clockIn, clockInState] = useClockInMutation()
  const [clockOut, clockOutState] = useClockOutMutation()
  const [markAbsent, markAbsentState] = useMarkAbsentMutation()

  const todayRecord = today.data
  const personalAttendance =
    todayRecord?.personalAttendance !== false && Boolean(todayRecord?.employeeId ?? todayRecord?.id)
  const queriesSkipped = !canClock && !canViewTeam

  const employeeOptions = useMemo(() => {
    const rows = employees.data?.items ?? []
    return [
      { value: '', label: t('workforce.attendance.self') },
      ...rows.map((row) => ({
        value: row.id,
        label: `${row.employeeNumber} — ${[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}`,
      })),
    ]
  }, [employees.data, t])

  const employeeName = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of employees.data?.items ?? []) {
      map.set(
        row.id,
        `${row.employeeNumber} — ${[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}`,
      )
    }
    return map
  }, [employees.data])

  const payload = () => ({
    employeeId: employeeId || undefined,
    at: toIso(at),
  })

  const run = async (action: () => Promise<unknown>) => {
    setFormError(null)
    try {
      await action()
    } catch (error) {
      setFormError(tm(normalizeApiError(error).message))
    }
  }

  if (queriesSkipped) {
    return (
      <>
        <PageHeader title={t('workforce.attendance.title')} description={t('workforce.attendance.description')} />
        <PermissionDeniedState />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('workforce.attendance.title')}
        description={
          canViewTeam ? t('workforce.attendance.teamDescription') : t('workforce.attendance.description')
        }
        action={
          canClock && personalAttendance && !canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={clockInState.isLoading || Boolean(todayRecord?.clockInAt)}
                onClick={() => void clockIn({})}
              >
                {t('workforce.attendance.clockIn')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={
                  clockOutState.isLoading || !todayRecord?.clockInAt || Boolean(todayRecord?.clockOutAt)
                }
                onClick={() => void clockOut({})}
              >
                {t('workforce.attendance.clockOut')}
              </Button>
            </div>
          ) : undefined
        }
      />

      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}

      {canManage ? (
        <section className="mb-6 rounded-lg border border-border bg-surface p-4" aria-labelledby="admin-clock">
          <h2 id="admin-clock" className="text-base font-semibold text-fg">
            {t('workforce.attendance.recordTitle')}
          </h2>
          <p className="text-muted mt-1 text-sm">{t('workforce.attendance.recordHint')}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label={t('workforce.attendance.employee')}
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              options={employeeOptions}
            />
            <Input
              label={t('workforce.attendance.clockAt')}
              type="datetime-local"
              value={at}
              onChange={(event) => setAt(event.target.value)}
            />
            <Input
              label={t('workforce.attendance.absentDate')}
              type="date"
              value={absentDate}
              onChange={(event) => setAbsentDate(event.target.value)}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              loading={clockInState.isLoading}
              onClick={() => void run(() => clockIn(payload()).unwrap())}
            >
              {t('workforce.attendance.clockIn')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={clockOutState.isLoading}
              onClick={() => void run(() => clockOut(payload()).unwrap())}
            >
              {t('workforce.attendance.clockOut')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={markAbsentState.isLoading}
              disabled={!employeeId || !absentDate}
              onClick={() =>
                void run(() =>
                  markAbsent({ employeeId, businessDate: absentDate }).unwrap(),
                )
              }
            >
              {t('workforce.attendance.markAbsent')}
            </Button>
          </div>
        </section>
      ) : null}

      {canClock || personalAttendance ? (
        <section className="mb-6 rounded-lg border border-border bg-surface p-4" aria-labelledby="today-att">
          <h2 id="today-att" className="text-base font-semibold text-fg">
            {t('workforce.attendance.today')}
          </h2>
          {!personalAttendance && !today.isLoading ? (
            <p className="text-muted mt-3 text-sm">{t('workforce.attendance.noPersonalProfile')}</p>
          ) : (
            <QueryState
              data={today.data}
              isLoading={today.isLoading}
              isFetching={today.isFetching && !today.isLoading}
              error={today.error}
              onRetry={today.refetch}
              isEmpty={() => false}
              emptyTitle={t('workforce.emptyTitle')}
              emptyDescription={t('workforce.emptyDescription')}
            >
              {(data) => (
                <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.status')}</dt>
                    <dd className="font-medium">{String(data.status ?? '—')}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.businessDate')}</dt>
                    <dd className="font-medium">{String(data.businessDate ?? '—')}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.clockInAt')}</dt>
                    <dd className="font-medium">{formatClock(data.clockInAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.clockOutAt')}</dt>
                    <dd className="font-medium">{formatClock(data.clockOutAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.worked')}</dt>
                    <dd className="font-medium">{formatMinutes(data.workedDurationMinutes)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.late')}</dt>
                    <dd className="font-medium">{formatMinutes(data.lateDurationMinutes)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.early')}</dt>
                    <dd className="font-medium">{formatMinutes(data.earlyLeaveDurationMinutes)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.overtime')}</dt>
                    <dd className="font-medium">{formatMinutes(data.overtimeDurationMinutes)}</dd>
                  </div>
                </dl>
              )}
            </QueryState>
          )}
        </section>
      ) : null}

      <h2 className="mb-3 text-base font-semibold text-fg">
        {canViewTeam ? t('workforce.attendance.teamTitle') : t('workforce.attendance.title')}
      </h2>
      <QueryState
        data={list.data}
        isLoading={list.isLoading}
        isFetching={list.isFetching && !list.isLoading}
        error={list.error}
        onRetry={list.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('workforce.attendance.emptyTitle')}
        emptyDescription={t('workforce.attendance.emptyDescription')}
      >
        {(data) => {
          const items = (data.items ?? []) as Array<Record<string, unknown>>
          return (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[64rem] table-auto border-collapse text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-3 font-medium">{t('workforce.attendance.employee')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.businessDate')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.shift')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.clockInAt')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.clockOutAt')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.worked')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.late')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.early')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.overtime')}</th>
                    <th className="p-3 font-medium">{t('workforce.attendance.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={String(row.id)} className="border-t border-border">
                      <td className="p-3">
                        {employeeName.get(String(row.employeeId)) ?? String(row.employeeId ?? '—')}
                      </td>
                      <td className="p-3">{String(row.businessDate ?? '—')}</td>
                      <td className="p-3">{String(row.shiftDefinitionId ?? row.workScheduleId ?? '—')}</td>
                      <td className="p-3">{formatClock(row.clockInAt)}</td>
                      <td className="p-3">{formatClock(row.clockOutAt)}</td>
                      <td className="p-3">{formatMinutes(row.workedDurationMinutes)}</td>
                      <td className="p-3">{formatMinutes(row.lateDurationMinutes)}</td>
                      <td className="p-3">{formatMinutes(row.earlyLeaveDurationMinutes)}</td>
                      <td className="p-3">{formatMinutes(row.overtimeDurationMinutes)}</td>
                      <td className="p-3">
                        <span aria-label={String(row.status)}>{String(row.status ?? '—')}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
