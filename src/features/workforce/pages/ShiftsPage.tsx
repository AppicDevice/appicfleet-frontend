import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetBranchesQuery } from '@/features/branches/api/branchesApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useCreateShiftMutation, useGetShiftsQuery } from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function ShiftsPage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.shifts.title'))
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.shiftManage)
  const query = useGetShiftsQuery({ page: 1, pageSize: 50 })
  const branches = useGetBranchesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: !canManage || organizationScope.needsOrganization },
  )
  const [createShift, createState] = useCreateShiftMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState({
    code: '',
    name: '',
    startTime: '09:00',
    endTime: '18:00',
    branchId: '',
  })

  return (
    <>
      <PageHeader title={t('workforce.shifts.title')} description={t('workforce.shifts.description')} />
      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}
      {canManage ? (
        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.shifts.create')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label={t('workforce.shifts.code')}
              value={form.code}
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
            <Input
              label={t('workforce.shifts.name')}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            <Input
              label={t('workforce.shifts.start')}
              type="time"
              value={form.startTime}
              onChange={(event) => setForm((prev) => ({ ...prev, startTime: event.target.value }))}
            />
            <Input
              label={t('workforce.shifts.end')}
              type="time"
              value={form.endTime}
              onChange={(event) => setForm((prev) => ({ ...prev, endTime: event.target.value }))}
            />
            <Select
              label={t('workforce.shifts.branch')}
              value={form.branchId}
              onChange={(event) => setForm((prev) => ({ ...prev, branchId: event.target.value }))}
              options={[
                { value: '', label: t('workforce.shifts.allBranches') },
                ...(branches.data?.items ?? []).map((row) => ({ value: row.id, label: row.name })),
              ]}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setForm((prev) => ({ ...prev, startTime: '22:00', endTime: '06:00' }))}
            >
              {t('workforce.shifts.nightPreset')}
            </Button>
            <Button
              type="button"
              loading={createState.isLoading}
              onClick={() => {
                setFormError(null)
                void createShift({
                  code: form.code,
                  name: form.name,
                  startTime: form.startTime.slice(0, 5),
                  endTime: form.endTime.slice(0, 5),
                  branchId: form.branchId || undefined,
                })
                  .unwrap()
                  .catch((error) => setFormError(tm(normalizeApiError(error).message)))
              }}
            >
              {t('workforce.shifts.save')}
            </Button>
          </div>
        </section>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('workforce.shifts.emptyTitle')}
        emptyDescription={t('workforce.shifts.emptyDescription')}
      >
        {(data) => {
          const items = (data.items ?? []) as Array<Record<string, unknown>>
          return (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-3 font-medium">ID</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.code')}</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.name')}</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.hours')}</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.overnight')}</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.branch')}</th>
                    <th className="p-3 font-medium">{t('workforce.shifts.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={String(row.id)} className="border-t border-border">
                      <td className="p-3 font-mono text-xs">{String(row.id ?? '—')}</td>
                      <td className="p-3">{String(row.code ?? '—')}</td>
                      <td className="p-3">{String(row.name ?? '—')}</td>
                      <td className="p-3">
                        {String(row.startTime ?? '')} → {String(row.endTime ?? '')}
                      </td>
                      <td className="p-3">
                        {row.crossesMidnight
                          ? t('workforce.shifts.overnightYes')
                          : t('workforce.shifts.overnightNo')}
                      </td>
                      <td className="p-3">{String(row.branchId ?? t('workforce.shifts.allBranches'))}</td>
                      <td className="p-3">{String(row.status ?? '—')}</td>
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
