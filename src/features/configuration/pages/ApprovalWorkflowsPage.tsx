import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import {
  useActivateWorkflowMutation,
  useCreateWorkflowMutation,
  useDecideApprovalInstanceMutation,
  useGetApprovalInstancesQuery,
  useGetWorkflowsQuery,
  useStartApprovalInstanceMutation,
} from '@/features/configuration/api/configurationApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type WorkflowRow = {
  id: string
  name: string
  moduleKey: string
  version: number
  status: string
  steps: unknown[]
}

type ApprovalRow = {
  id: string
  moduleKey: string
  entityType: string
  entityId: string
  status: string
  idempotencyKey: string
}

export function ApprovalWorkflowsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('configuration.workflows.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.workflowsManage)
  const [moduleKey, setModuleKey] = useState('generic')
  const [name, setName] = useState('Generic dual approval')
  const [entityId, setEntityId] = useState('')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const workflowsQuery = useGetWorkflowsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const approvalsQuery = useGetApprovalInstancesQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createWorkflow, createState] = useCreateWorkflowMutation()
  const [activateWorkflow] = useActivateWorkflowMutation()
  const [startApproval] = useStartApprovalInstanceMutation()
  const [decideApproval] = useDecideApprovalInstanceMutation()

  const workflowColumns: DataTableColumn<WorkflowRow>[] = [
    { id: 'name', header: t('common.name'), cell: (row) => row.name },
    { id: 'module', header: t('configuration.fields.module'), cell: (row) => row.moduleKey },
    { id: 'version', header: t('configuration.fields.version'), cell: (row) => String(row.version) },
    { id: 'steps', header: t('configuration.fields.steps'), cell: (row) => String(row.steps?.length ?? 0) },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage && row.status !== 'active' ? (
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              try {
                await activateWorkflow(row.id).unwrap()
                setMessage(t('configuration.workflows.activated'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.actions.activate')}
          </Button>
        ) : null,
    },
  ]

  const approvalColumns: DataTableColumn<ApprovalRow>[] = [
    { id: 'module', header: t('configuration.fields.module'), cell: (row) => row.moduleKey },
    { id: 'entity', header: t('configuration.fields.entity'), cell: (row) => `${row.entityType}:${row.entityId}` },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage && (row.status === 'pending' || row.status === 'revalidation_required') ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={async () => {
                try {
                  await decideApproval({ id: row.id, decision: 'approve' }).unwrap()
                  setMessage(t('configuration.workflows.approved'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('configuration.actions.approve')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={async () => {
                try {
                  await decideApproval({ id: row.id, decision: 'reject', reason: 'Rejected from console' }).unwrap()
                  setMessage(t('configuration.workflows.rejected'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('configuration.actions.reject')}
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader title={t('configuration.workflows.title')} description={t('configuration.workflows.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {canManage ? (
        <section className="border-line bg-surface mb-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-3">
          <Select
            label={t('configuration.fields.module')}
            value={moduleKey}
            onChange={(e) => setModuleKey(e.target.value)}
            options={[
              { value: 'generic', label: 'Generic' },
              { value: 'journal', label: 'Journal' },
              { value: 'lpo', label: 'LPO' },
              { value: 'contract', label: 'Contract' },
              { value: 'config', label: 'Config' },
              { value: 'access_grant', label: 'Access grant' },
            ]}
          />
          <Input label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} />
          <Button
            type="button"
            disabled={createState.isLoading}
            onClick={async () => {
              setError(undefined)
              try {
                await createWorkflow({
                  organizationId: organizationScope.organizationId,
                  moduleKey,
                  name,
                  steps: [
                    {
                      stepKey: 'manager',
                      name: 'Manager approval',
                      mode: 'single',
                      approverRoleCodes: ['ADMIN', 'MANAGER'],
                      minApprovals: 1,
                    },
                    {
                      stepKey: 'finance',
                      name: 'Finance approval',
                      mode: 'sequential',
                      approverRoleCodes: ['ADMIN'],
                      minApprovals: 1,
                    },
                  ],
                }).unwrap()
                setMessage(t('configuration.workflows.created'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.workflows.create')}
          </Button>
          <Input
            label={t('configuration.fields.entityId')}
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            dir="ltr"
          />
          <Button
            type="button"
            variant="secondary"
            className="md:col-span-2"
            onClick={async () => {
              setError(undefined)
              try {
                await startApproval({
                  organizationId: organizationScope.organizationId,
                  moduleKey,
                  entityType: 'demo',
                  entityId,
                  idempotencyKey: `demo:${entityId}:${Date.now()}`,
                  payloadSnapshot: { amount: '100.00' },
                }).unwrap()
                setMessage(t('configuration.workflows.started'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.workflows.startInstance')}
          </Button>
        </section>
      ) : null}

      <h2 className="text-ink mb-2 text-base font-bold">{t('configuration.workflows.definitions')}</h2>
      <QueryState
        data={workflowsQuery.data}
        isLoading={workflowsQuery.isLoading}
        error={workflowsQuery.error}
        onRetry={workflowsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.workflows.emptyWorkflows')}
      >
        {(data) => <DataTable columns={workflowColumns} rows={data.items as WorkflowRow[]} rowKey={(row) => row.id} />}
      </QueryState>

      <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('configuration.workflows.instances')}</h2>
      <QueryState
        data={approvalsQuery.data}
        isLoading={approvalsQuery.isLoading}
        error={approvalsQuery.error}
        onRetry={approvalsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.workflows.emptyApprovals')}
      >
        {(data) => <DataTable columns={approvalColumns} rows={data.items as ApprovalRow[]} rowKey={(row) => row.id} />}
      </QueryState>
    </>
  )
}
