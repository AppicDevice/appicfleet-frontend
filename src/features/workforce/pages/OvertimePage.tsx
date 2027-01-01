import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useApproveOvertimeMutation, useGetOvertimeQuery } from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function OvertimePage() {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  useDocumentTitle(t('workforce.overtime.title'))
  const canApprove = can(PERMISSIONS.overtimeApprove)
  const query = useGetOvertimeQuery({ page: 1, pageSize: 50 })
  const [approveOvertime] = useApproveOvertimeMutation()
  const [formError, setFormError] = useState<string | null>(null)

  return (
    <>
      <PageHeader
        title={t('workforce.overtime.title')}
        description={t('workforce.overtime.description')}
      />
      {formError ? (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('workforce.overtime.emptyTitle')}
        emptyDescription={t('workforce.overtime.emptyDescription')}
      >
        {(data) => {
          const items = (data.items ?? []) as Array<Record<string, unknown>>
          return (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[48rem] table-auto border-collapse text-sm">
                <thead className="bg-muted/40 text-left">
                  <tr>
                    <th className="p-3 font-medium">{t('workforce.overtime.date')}</th>
                    <th className="p-3 font-medium">{t('workforce.overtime.hours')}</th>
                    <th className="p-3 font-medium">{t('workforce.overtime.status')}</th>
                    <th className="p-3 font-medium">{t('workforce.overtime.reason')}</th>
                    <th className="p-3 font-medium">{t('workforce.overtime.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={String(row.id)} className="border-t border-border">
                      <td className="p-3">{String(row.workDate ?? '—')}</td>
                      <td className="p-3">{String(row.hours ?? '—')}</td>
                      <td className="p-3">
                        <span aria-label={String(row.status)}>{String(row.status ?? '—')}</span>
                      </td>
                      <td className="p-3">{String(row.reason ?? '—')}</td>
                      <td className="p-3">
                        {canApprove && String(row.status) === 'PENDING_APPROVAL' ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setFormError(null)
                              void approveOvertime(String(row.id))
                                .unwrap()
                                .catch((error) => setFormError(tm(normalizeApiError(error).message)))
                            }}
                          >
                            {t('workforce.overtime.approve')}
                          </Button>
                        ) : (
                          '—'
                        )}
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
