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
import { useCreateHolidayMutation, useGetHolidaysQuery } from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function HolidaysPage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.holidays.title'))
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.holidayManage)
  const query = useGetHolidaysQuery({ page: 1, pageSize: 100 })
  const branches = useGetBranchesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: !canManage || organizationScope.needsOrganization },
  )
  const [createHoliday, createState] = useCreateHolidayMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', date: '', branchId: '' })

  return (
    <>
      <PageHeader
        title={t('workforce.holidays.title')}
        description={t('workforce.holidays.description')}
      />
      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}
      {canManage ? (
        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-2 text-base font-semibold">{t('workforce.holidays.create')}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label={t('workforce.holidays.name')}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            <Input
              label={t('workforce.holidays.date')}
              type="date"
              value={form.date}
              onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
            />
            <Select
              label={t('workforce.holidays.branch')}
              value={form.branchId}
              onChange={(event) => setForm((prev) => ({ ...prev, branchId: event.target.value }))}
              options={[
                { value: '', label: t('workforce.holidays.allBranches') },
                ...(branches.data?.items ?? []).map((row) => ({ value: row.id, label: row.name })),
              ]}
            />
          </div>
          <Button
            className="mt-3"
            type="button"
            loading={createState.isLoading}
            onClick={() => {
              setFormError(null)
              void createHoliday({
                name: form.name,
                date: form.date,
                branchId: form.branchId || undefined,
              })
                .unwrap()
                .catch((error) => setFormError(tm(normalizeApiError(error).message)))
            }}
          >
            {t('workforce.holidays.save')}
          </Button>
        </section>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('workforce.holidays.emptyTitle')}
        emptyDescription={t('workforce.holidays.emptyDescription')}
      >
        {(data) => {
          const items = (data.items ?? []) as Array<Record<string, unknown>>
          return (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-3 font-medium">{t('workforce.holidays.date')}</th>
                    <th className="p-3 font-medium">{t('workforce.holidays.name')}</th>
                    <th className="p-3 font-medium">{t('workforce.holidays.branch')}</th>
                    <th className="p-3 font-medium">{t('workforce.holidays.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={String(row.id)} className="border-t border-border">
                      <td className="p-3">{String(row.date ?? '—')}</td>
                      <td className="p-3">{String(row.name ?? '—')}</td>
                      <td className="p-3">{String(row.branchId ?? t('workforce.holidays.allBranches'))}</td>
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
