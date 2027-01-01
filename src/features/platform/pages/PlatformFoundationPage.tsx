import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCompleteOutboxEventMutation,
  useEnqueueOutboxEventMutation,
  useGetIntegrationFailuresQuery,
  useGetIntegrationReconciliationQuery,
  useGetModuleRegistryQuery,
  useGetOutboxEventsQuery,
  useGetTenantRegistryQuery,
  useRetryIntegrationFailureMutation,
} from '@/features/platform/api/platformApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type ModuleRow = { id: string; code: string; name: string; status: string; stackNote: string }
type OutboxRow = { id: string; eventType: string; status: string; aggregateId: string; createdAt: string }
type TenantRow = { id: string; name: string; code: string; isolationMode: string; status: string }
type FailureRow = {
  id: string
  eventType: string
  status: string
  sourceModule: string | null
  workflow: string | null
  lastError: string | null
  recoveryHint: string | null
  correlationId: string | null
  aggregateId: string
}
type ReconRow = { source: string; id: string; number: string; recovery: string }

export function PlatformFoundationPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('platform.foundation.title'))
  const { can, accessAllOrganizations } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.platformManage)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const modulesQuery = useGetModuleRegistryQuery()
  const outboxQuery = useGetOutboxEventsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const tenantsQuery = useGetTenantRegistryQuery(
    { page: 1, pageSize: 50 },
    { skip: !accessAllOrganizations },
  )
  const failuresQuery = useGetIntegrationFailuresQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const reconQuery = useGetIntegrationReconciliationQuery(
    { organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [enqueue] = useEnqueueOutboxEventMutation()
  const [complete] = useCompleteOutboxEventMutation()
  const [retryFailure] = useRetryIntegrationFailureMutation()

  const moduleColumns: DataTableColumn<ModuleRow>[] = [
    { id: 'code', header: t('common.code'), cell: (row) => <span dir="ltr">{row.code}</span> },
    { id: 'name', header: t('common.name'), cell: (row) => row.name },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    { id: 'note', header: t('platform.fields.stackNote'), cell: (row) => row.stackNote },
  ]

  const outboxColumns: DataTableColumn<OutboxRow>[] = [
    { id: 'type', header: t('platform.fields.eventType'), cell: (row) => <span dir="ltr">{row.eventType}</span> },
    { id: 'aggregate', header: t('platform.fields.aggregate'), cell: (row) => <span dir="ltr">{row.aggregateId}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage && row.status === 'pending' ? (
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              try {
                await complete({ id: row.id, ok: true }).unwrap()
                setMessage(t('platform.foundation.outboxProcessed'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('platform.foundation.markProcessed')}
          </Button>
        ) : null,
    },
  ]

  const tenantColumns: DataTableColumn<TenantRow>[] = [
    { id: 'code', header: t('common.code'), cell: (row) => <span dir="ltr">{row.code}</span> },
    { id: 'name', header: t('common.name'), cell: (row) => row.name },
    { id: 'mode', header: t('platform.fields.isolation'), cell: (row) => row.isolationMode },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
  ]

  return (
    <>
      <PageHeader
        title={t('platform.foundation.title')}
        description={t('platform.foundation.description')}
        action={
          canManage ? (
            <Button
              type="button"
              onClick={async () => {
                setError(undefined)
                try {
                  const key = `demo-${Date.now()}`
                  await enqueue({
                    eventType: 'platform.demo.ping',
                    aggregateType: 'platform',
                    aggregateId: 'foundation',
                    idempotencyKey: key,
                    organizationId: organizationScope.organizationId,
                    payload: { source: 'settings' },
                  }).unwrap()
                  setMessage(t('platform.foundation.outboxEnqueued'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('platform.foundation.enqueueDemo')}
            </Button>
          ) : undefined
        }
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <h2 className="text-ink mb-2 text-base font-bold">{t('platform.foundation.modules')}</h2>
      <QueryState
        data={modulesQuery.data ? { items: modulesQuery.data } : undefined}
        isLoading={modulesQuery.isLoading}
        error={modulesQuery.error}
        onRetry={modulesQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.foundation.emptyModules')}
      >
        {(data) => <DataTable columns={moduleColumns} rows={data.items as ModuleRow[]} rowKey={(row) => row.id} />}
      </QueryState>

      <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('platform.foundation.outbox')}</h2>
      <QueryState
        data={outboxQuery.data}
        isLoading={outboxQuery.isLoading}
        error={outboxQuery.error}
        onRetry={outboxQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.foundation.emptyOutbox')}
      >
        {(data) => <DataTable columns={outboxColumns} rows={data.items as OutboxRow[]} rowKey={(row) => row.id} />}
      </QueryState>

      <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('platform.foundation.failures')}</h2>
      <QueryState
        data={failuresQuery.data}
        isLoading={failuresQuery.isLoading}
        error={failuresQuery.error}
        onRetry={failuresQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.foundation.emptyFailures')}
      >
        {(data) => (
          <DataTable
            columns={[
              { id: 'source', header: t('platform.fields.source'), cell: (row: FailureRow) => row.sourceModule ?? row.eventType },
              { id: 'workflow', header: t('platform.fields.workflow'), cell: (row: FailureRow) => row.workflow ?? '—' },
              { id: 'reason', header: t('platform.fields.reason'), cell: (row: FailureRow) => row.lastError ?? '—' },
              { id: 'recovery', header: t('platform.fields.recovery'), cell: (row: FailureRow) => row.recoveryHint ?? '—' },
              {
                id: 'correlation',
                header: t('platform.fields.correlation'),
                cell: (row: FailureRow) => <span dir="ltr">{row.correlationId ?? '—'}</span>,
              },
              {
                id: 'actions',
                header: t('common.actions'),
                cell: (row: FailureRow) =>
                  canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        try {
                          await retryFailure(row.id).unwrap()
                          setMessage(t('platform.foundation.retryQueued'))
                        } catch (err) {
                          setError(normalizeApiError(err).message)
                        }
                      }}
                    >
                      {t('platform.foundation.retry')}
                    </Button>
                  ) : null,
              },
            ]}
            rows={data.items as FailureRow[]}
            rowKey={(row) => row.id}
          />
        )}
      </QueryState>

      <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('platform.foundation.reconciliation')}</h2>
      <QueryState
        data={reconQuery.data}
        isLoading={reconQuery.isLoading}
        error={reconQuery.error}
        onRetry={reconQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.foundation.emptyReconciliation')}
      >
        {(data) => (
          <DataTable
            columns={[
              { id: 'source', header: t('platform.fields.source'), cell: (row: ReconRow) => row.source },
              { id: 'number', header: t('platform.fields.document'), cell: (row: ReconRow) => <span dir="ltr">{row.number}</span> },
              { id: 'recovery', header: t('platform.fields.recovery'), cell: (row: ReconRow) => row.recovery },
            ]}
            rows={data.items as ReconRow[]}
            rowKey={(row) => `${row.source}-${row.id}`}
          />
        )}
      </QueryState>

      {accessAllOrganizations ? (
        <>
          <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('platform.foundation.tenants')}</h2>
          <QueryState
            data={tenantsQuery.data}
            isLoading={tenantsQuery.isLoading}
            error={tenantsQuery.error}
            onRetry={tenantsQuery.refetch}
            isEmpty={(data) => data.items.length === 0}
            emptyTitle={t('platform.foundation.emptyTenants')}
          >
            {(data) => (
              <DataTable columns={tenantColumns} rows={data.items as TenantRow[]} rowKey={(row) => row.id} />
            )}
          </QueryState>
        </>
      ) : null}
    </>
  )
}
