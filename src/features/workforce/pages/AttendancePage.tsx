import { PERMISSIONS } from '@/app/router/access'
import { PermissionDeniedState } from '@/components/feedback/PermissionDeniedState'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useClockInMutation,
  useClockOutMutation,
  useGetAttendanceListQuery,
  useGetTodayAttendanceQuery,
} from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

function formatMinutes(value: unknown) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '—'
  const h = Math.floor(n / 60)
  const m = n % 60
  return `${h}h ${m}m`
}

export function AttendancePage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.attendance.title'))
  const canClock = can(PERMISSIONS.attendanceClock)
  const canViewTeam = can(PERMISSIONS.attendanceView) || can(PERMISSIONS.attendanceManage)
  const today = useGetTodayAttendanceQuery(undefined, { skip: !canClock && !canViewTeam })
  const list = useGetAttendanceListQuery({ page: 1, pageSize: 20 }, { skip: !canViewTeam && !canClock })
  const [clockIn, clockInState] = useClockInMutation()
  const [clockOut, clockOutState] = useClockOutMutation()

  const todayRecord = today.data
  const personalAttendance = todayRecord?.personalAttendance !== false && Boolean(todayRecord?.employeeId ?? todayRecord?.id)
  const queriesSkipped = !canClock && !canViewTeam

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
          canViewTeam
            ? t('workforce.attendance.teamDescription')
            : t('workforce.attendance.description')
        }
        action={
          canClock && personalAttendance ? (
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
                    <dd className="font-medium">
                      {data.clockInAt ? new Date(String(data.clockInAt)).toLocaleString() : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.clockOutAt')}</dt>
                    <dd className="font-medium">
                      {data.clockOutAt ? new Date(String(data.clockOutAt)).toLocaleString() : '—'}
                    </dd>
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
                    <dt className="text-muted">{t('workforce.attendance.overtime')}</dt>
                    <dd className="font-medium">{formatMinutes(data.overtimeDurationMinutes)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{t('workforce.attendance.timezone')}</dt>
                    <dd className="font-medium">{String(data.timezone ?? '—')}</dd>
                  </div>
                </dl>
              )}
            </QueryState>
          )}
        </section>
      ) : null}

      {canViewTeam ? (
        <>
          <h2 className="mb-3 text-base font-semibold text-fg">{t('workforce.attendance.teamTitle')}</h2>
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
                  <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="p-3 font-medium">{t('workforce.attendance.businessDate')}</th>
                        <th className="p-3 font-medium">{t('workforce.attendance.status')}</th>
                        <th className="p-3 font-medium">{t('workforce.attendance.worked')}</th>
                        <th className="p-3 font-medium">{t('workforce.attendance.source')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((row) => (
                        <tr key={String(row.id)} className="border-t border-border">
                          <td className="p-3">{String(row.businessDate ?? '—')}</td>
                          <td className="p-3">
                            <span aria-label={String(row.status)}>{String(row.status ?? '—')}</span>
                          </td>
                          <td className="p-3">{formatMinutes(row.workedDurationMinutes)}</td>
                          <td className="p-3">{String(row.source ?? '—')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }}
          </QueryState>
        </>
      ) : (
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
                <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="p-3 font-medium">{t('workforce.attendance.businessDate')}</th>
                      <th className="p-3 font-medium">{t('workforce.attendance.status')}</th>
                      <th className="p-3 font-medium">{t('workforce.attendance.worked')}</th>
                      <th className="p-3 font-medium">{t('workforce.attendance.source')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={String(row.id)} className="border-t border-border">
                        <td className="p-3">{String(row.businessDate ?? '—')}</td>
                        <td className="p-3">
                          <span aria-label={String(row.status)}>{String(row.status ?? '—')}</span>
                        </td>
                        <td className="p-3">{formatMinutes(row.workedDurationMinutes)}</td>
                        <td className="p-3">{String(row.source ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }}
        </QueryState>
      )}
    </>
  )
}
