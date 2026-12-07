import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import {
  useApproveConfigVersionMutation,
  useCreateConfigVersionMutation,
  useGetConfigVersionsQuery,
  usePreviewConfigVersionMutation,
  useSubmitConfigVersionMutation,
} from '@/features/configuration/api/configurationApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type ConfigRow = {
  id: string
  key: string
  scope: string
  version: number
  status: string
}

export function BusinessConfigurationPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('configuration.business.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.configManage)
  const [key, setKey] = useState('operations.defaults')
  const [scope, setScope] = useState('organization')
  const [jsonValues, setJsonValues] = useState('{"security.rls_required":true,"feature.demo":true}')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const [preview, setPreview] = useState<string>()

  const query = useGetConfigVersionsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createVersion, createState] = useCreateConfigVersionMutation()
  const [previewVersion] = usePreviewConfigVersionMutation()
  const [submitVersion] = useSubmitConfigVersionMutation()
  const [approveVersion] = useApproveConfigVersionMutation()

  const columns: DataTableColumn<ConfigRow>[] = [
    { id: 'key', header: t('configuration.fields.key'), cell: (row) => row.key },
    { id: 'scope', header: t('configuration.fields.scope'), cell: (row) => row.scope },
    { id: 'version', header: t('configuration.fields.version'), cell: (row) => String(row.version) },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage ? (
          <div className="flex flex-wrap gap-2">
            {row.status === 'draft' ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    await submitVersion(row.id).unwrap()
                    setMessage(t('configuration.business.submitted'))
                  } catch (err) {
                    setError(normalizeApiError(err).message)
                  }
                }}
              >
                {t('configuration.actions.submit')}
              </Button>
            ) : null}
            {row.status === 'draft' || row.status === 'pending_approval' ? (
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  try {
                    await approveVersion(row.id).unwrap()
                    setMessage(t('configuration.business.activated'))
                  } catch (err) {
                    setError(normalizeApiError(err).message)
                  }
                }}
              >
                {t('configuration.actions.activate')}
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader title={t('configuration.business.title')} description={t('configuration.business.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      {preview ? <Alert tone="info">{preview}</Alert> : null}

      {canManage ? (
        <section className="border-line bg-surface mb-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-2">
          <Input label={t('configuration.fields.key')} value={key} onChange={(e) => setKey(e.target.value)} />
          <Select
            label={t('configuration.fields.scope')}
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            options={[
              { value: 'country', label: 'Country' },
              { value: 'organization', label: 'Organization' },
              { value: 'legal_entity', label: 'Legal entity' },
              { value: 'branch', label: 'Branch' },
            ]}
          />
          <div className="md:col-span-2">
            <Input
              label={t('configuration.fields.valuesJson')}
              value={jsonValues}
              onChange={(e) => setJsonValues(e.target.value)}
              dir="ltr"
            />
          </div>
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                setError(undefined)
                try {
                  const values = JSON.parse(jsonValues) as Record<string, unknown>
                  const result = await previewVersion({
                    organizationId: organizationScope.organizationId,
                    key,
                    candidateValues: values,
                  }).unwrap()
                  setPreview(JSON.stringify(result.changes ?? result, null, 2))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('configuration.actions.preview')}
            </Button>
            <Button
              type="button"
              disabled={createState.isLoading}
              onClick={async () => {
                setError(undefined)
                setMessage(undefined)
                try {
                  const values = JSON.parse(jsonValues) as Record<string, unknown>
                  await createVersion({
                    organizationId: organizationScope.organizationId,
                    scope,
                    key,
                    values,
                    effectiveFrom: new Date().toISOString(),
                  }).unwrap()
                  setMessage(t('configuration.business.created'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('configuration.actions.create')}
            </Button>
          </div>
        </section>
      ) : null}

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.business.empty')}
      >
        {(data) => (
          <DataTable
            columns={columns}
            rows={data.items as ConfigRow[]}
            rowKey={(row) => row.id}
          />
        )}
      </QueryState>
    </>
  )
}
