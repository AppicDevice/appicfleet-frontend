import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCreateSecurityIncidentMutation,
  useGetSecurityIncidentsQuery,
  useGetSecuritySessionsQuery,
  useRevokeAllSecuritySessionsMutation,
  useRevokeSecuritySessionMutation,
} from '@/features/platform/api/platformApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type SessionRow = { id: string; createdAt: string; expiresAt: string; active: boolean }
type IncidentRow = { id: string; title: string; severity: string; status: string; createdAt: string }

export function SecurityPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('platform.security.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.securityManage)
  const [title, setTitle] = useState('Suspicious access attempt')
  const [severity, setSeverity] = useState('medium')
  const [summary, setSummary] = useState('Investigating unusual session activity.')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const sessionsQuery = useGetSecuritySessionsQuery()
  const incidentsQuery = useGetSecurityIncidentsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization || !can(PERMISSIONS.securityView) },
  )
  const [revokeSession] = useRevokeSecuritySessionMutation()
  const [revokeAll] = useRevokeAllSecuritySessionsMutation()
  const [createIncident] = useCreateSecurityIncidentMutation()

  const sessionColumns: DataTableColumn<SessionRow>[] = [
    { id: 'created', header: t('common.date'), cell: (row) => <span dir="ltr">{row.createdAt.slice(0, 19)}</span> },
    { id: 'expires', header: t('platform.fields.expires'), cell: (row) => <span dir="ltr">{row.expiresAt.slice(0, 19)}</span> },
    { id: 'active', header: t('common.status'), cell: (row) => (row.active ? t('common.active') : t('common.inactive')) },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        row.active ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={async () => {
              try {
                await revokeSession(row.id).unwrap()
                setMessage(t('platform.security.sessionRevoked'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('platform.security.revoke')}
          </Button>
        ) : null,
    },
  ]

  const incidentColumns: DataTableColumn<IncidentRow>[] = [
    { id: 'title', header: t('common.name'), cell: (row) => row.title },
    { id: 'severity', header: t('platform.fields.severity'), cell: (row) => row.severity },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    { id: 'created', header: t('common.date'), cell: (row) => <span dir="ltr">{row.createdAt.slice(0, 10)}</span> },
  ]

  return (
    <>
      <PageHeader title={t('platform.security.title')} description={t('platform.security.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <h2 className="text-ink mb-2 text-base font-bold">{t('platform.security.sessions')}</h2>
      <div className="mb-3 flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            try {
              await revokeAll().unwrap()
              setMessage(t('platform.security.allSessionsRevoked'))
            } catch (err) {
              setError(normalizeApiError(err).message)
            }
          }}
        >
          {t('platform.security.revokeAll')}
        </Button>
      </div>
      <QueryState
        data={sessionsQuery.data ? { items: sessionsQuery.data } : undefined}
        isLoading={sessionsQuery.isLoading}
        error={sessionsQuery.error}
        onRetry={sessionsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.security.emptySessions')}
      >
        {(data) => (
          <DataTable columns={sessionColumns} rows={data.items as SessionRow[]} rowKey={(row) => row.id} />
        )}
      </QueryState>

      {can(PERMISSIONS.securityView) ? (
        <>
          <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('platform.security.incidents')}</h2>
          {canManage ? (
            <section className="border-line bg-surface mb-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-3">
              <Input label={t('common.name')} value={title} onChange={(e) => setTitle(e.target.value)} />
              <Select
                label={t('platform.fields.severity')}
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                options={[
                  { value: 'low', label: 'low' },
                  { value: 'medium', label: 'medium' },
                  { value: 'high', label: 'high' },
                  { value: 'critical', label: 'critical' },
                ]}
              />
              <Input label={t('platform.fields.summary')} value={summary} onChange={(e) => setSummary(e.target.value)} />
              <Button
                type="button"
                className="md:col-span-3"
                onClick={async () => {
                  setError(undefined)
                  try {
                    await createIncident({
                      title,
                      severity,
                      summary,
                      organizationId: organizationScope.organizationId,
                    }).unwrap()
                    setMessage(t('platform.security.incidentCreated'))
                  } catch (err) {
                    setError(normalizeApiError(err).message)
                  }
                }}
              >
                {t('platform.security.reportIncident')}
              </Button>
            </section>
          ) : null}
          <QueryState
            data={incidentsQuery.data}
            isLoading={incidentsQuery.isLoading}
            error={incidentsQuery.error}
            onRetry={incidentsQuery.refetch}
            isEmpty={(data) => data.items.length === 0}
            emptyTitle={t('platform.security.emptyIncidents')}
          >
            {(data) => (
              <DataTable columns={incidentColumns} rows={data.items as IncidentRow[]} rowKey={(row) => row.id} />
            )}
          </QueryState>
        </>
      ) : null}
    </>
  )
}
