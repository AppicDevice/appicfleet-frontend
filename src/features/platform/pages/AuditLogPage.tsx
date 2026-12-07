import { useState } from 'react'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import {
  useGetAuditEventsQuery,
  useLazyVerifyAuditIntegrityQuery,
} from '@/features/platform/api/platformApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type AuditRow = {
  id: string
  action: string
  entityType: string
  result: string
  createdAt: string
  integrityHash?: string | null
}

export function AuditLogPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('platform.audit.title'))
  const organizationScope = useOrganizationScope()
  const [message, setMessage] = useState<string>()
  const [error, setError] = useState<string>()

  const query = useGetAuditEventsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [verifyIntegrity, verifyState] = useLazyVerifyAuditIntegrityQuery()

  const columns: DataTableColumn<AuditRow>[] = [
    { id: 'created', header: t('common.date'), cell: (row) => <span dir="ltr">{row.createdAt.slice(0, 19)}</span> },
    { id: 'action', header: t('platform.fields.action'), cell: (row) => <span dir="ltr">{row.action}</span> },
    { id: 'entity', header: t('platform.fields.entity'), cell: (row) => row.entityType },
    { id: 'result', header: t('common.status'), cell: (row) => row.result },
    {
      id: 'hash',
      header: t('platform.fields.integrity'),
      cell: (row) => <span dir="ltr">{row.integrityHash?.slice(0, 10) ?? '—'}</span>,
    },
  ]

  return (
    <>
      <PageHeader
        title={t('platform.audit.title')}
        description={t('platform.audit.description')}
        action={
          <Button
            type="button"
            variant="secondary"
            loading={verifyState.isFetching}
            onClick={async () => {
              setError(undefined)
              try {
                const result = await verifyIntegrity({
                  organizationId: organizationScope.organizationId,
                }).unwrap()
                setMessage(
                  result.ok
                    ? t('platform.audit.integrityOk', { count: String(result.checked ?? 0) })
                    : t('platform.audit.integrityBroken'),
                )
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('platform.audit.verify')}
          </Button>
        }
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('platform.audit.empty')}
      >
        {(data) => <DataTable columns={columns} rows={data.items as AuditRow[]} rowKey={(row) => row.id} />}
      </QueryState>
    </>
  )
}
