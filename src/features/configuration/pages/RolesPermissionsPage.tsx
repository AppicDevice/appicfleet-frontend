import { useMemo, useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import {
  useApproveAccessGrantMutation,
  useCreateAccessGrantMutation,
  useCreateRoleMutation,
  useGetAccessGrantsQuery,
  useGetPermissionCatalogQuery,
  useGetRolesQuery,
  useRevokeAccessGrantMutation,
} from '@/features/configuration/api/configurationApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useGetUsersQuery } from '@/features/users/api/usersApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type RoleRow = {
  id: string
  code: string
  name: string
  isSystem: boolean
  permissionKeys: string[]
  status: string
}

type GrantRow = {
  id: string
  granteeUserId: string
  status: string
  permissionKeys: string[]
  endsAt?: string
}

export function RolesPermissionsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('configuration.roles.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.rolesManage)
  const [roleName, setRoleName] = useState('Operations clerk')
  const [roleCode, setRoleCode] = useState('OPS_CLERK')
  const [granteeUserId, setGranteeUserId] = useState('')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const rolesQuery = useGetRolesQuery(
    { organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const grantsQuery = useGetAccessGrantsQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const usersQuery = useGetUsersQuery(
    {
      page: 1,
      pageSize: 100,
      status: 'active',
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const catalogQuery = useGetPermissionCatalogQuery()
  const [createRole, createRoleState] = useCreateRoleMutation()
  const [createGrant] = useCreateAccessGrantMutation()
  const [approveGrant] = useApproveAccessGrantMutation()
  const [revokeGrant] = useRevokeAccessGrantMutation()

  const samplePermission = useMemo(
    () => catalogQuery.data?.items?.[0]?.key ?? 'profile.view',
    [catalogQuery.data],
  )

  const userById = useMemo(() => {
    const map = new Map<string, string>()
    for (const user of usersQuery.data?.items ?? []) {
      map.set(user.id, `${user.name} (${user.email})`)
    }
    return map
  }, [usersQuery.data])

  const granteeOptions = useMemo(
    () => [
      { value: '', label: t('configuration.fields.selectGrantee') },
      ...(usersQuery.data?.items ?? []).map((user) => ({
        value: user.id,
        label: `${user.name} (${user.email})`,
      })),
    ],
    [t, usersQuery.data],
  )

  const roleColumns: DataTableColumn<RoleRow>[] = [
    { id: 'code', header: t('common.code'), cell: (row) => <span dir="ltr">{row.code}</span> },
    { id: 'name', header: t('common.name'), cell: (row) => row.name },
    {
      id: 'perms',
      header: t('configuration.fields.permissions'),
      cell: (row) => String(row.permissionKeys?.length ?? 0),
    },
    { id: 'type', header: t('configuration.fields.system'), cell: (row) => (row.isSystem ? t('common.yes') : t('common.no')) },
  ]

  const grantColumns: DataTableColumn<GrantRow>[] = [
    {
      id: 'user',
      header: t('configuration.fields.grantee'),
      cell: (row) => (
        <span dir="ltr">{userById.get(row.granteeUserId) ?? row.granteeUserId}</span>
      ),
    },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'ends',
      header: t('configuration.fields.endsAt'),
      cell: (row) => <span dir="ltr">{row.endsAt?.slice(0, 10) ?? t('common.never')}</span>,
    },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage ? (
          <div className="flex flex-wrap gap-2">
            {row.status === 'pending_approval' ? (
              <Button type="button" size="sm" onClick={async () => {
                try {
                  await approveGrant(row.id).unwrap()
                  setMessage(t('configuration.roles.grantApproved'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}>
                {t('configuration.actions.approve')}
              </Button>
            ) : null}
            {row.status === 'active' || row.status === 'pending_approval' ? (
              <Button type="button" size="sm" variant="ghost" onClick={async () => {
                try {
                  await revokeGrant({ id: row.id, reason: 'Revoked from console' }).unwrap()
                  setMessage(t('configuration.roles.grantRevoked'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}>
                {t('configuration.actions.revoke')}
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader title={t('configuration.roles.title')} description={t('configuration.roles.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {canManage ? (
        <section className="border-line bg-surface mb-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-3">
          <Input label={t('configuration.fields.roleCode')} value={roleCode} onChange={(e) => setRoleCode(e.target.value)} dir="ltr" />
          <Input label={t('configuration.fields.roleName')} value={roleName} onChange={(e) => setRoleName(e.target.value)} />
          <Button
            type="button"
            disabled={createRoleState.isLoading}
            onClick={async () => {
              setError(undefined)
              try {
                await createRole({
                  organizationId: organizationScope.organizationId,
                  code: roleCode,
                  name: roleName,
                  permissionKeys: [samplePermission],
                }).unwrap()
                setMessage(t('configuration.roles.roleCreated'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.roles.createRole')}
          </Button>
          <Select
            label={t('configuration.fields.grantee')}
            value={granteeUserId}
            onChange={(e) => setGranteeUserId(e.target.value)}
            options={granteeOptions}
          />
          <Button
            type="button"
            variant="secondary"
            className="md:col-span-2"
            disabled={!granteeUserId}
            onClick={async () => {
              setError(undefined)
              try {
                const ends = new Date()
                ends.setUTCDate(ends.getUTCDate() + 7)
                await createGrant({
                  organizationId: organizationScope.organizationId,
                  granteeUserId,
                  permissionKeys: [samplePermission],
                  startsAt: new Date().toISOString(),
                  endsAt: ends.toISOString(),
                  reason: 'Temporary support access',
                }).unwrap()
                setGranteeUserId('')
                setMessage(t('configuration.roles.grantCreated'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.roles.createGrant')}
          </Button>
        </section>
      ) : null}

      <h2 className="text-ink mb-2 text-base font-bold">{t('configuration.roles.rolesList')}</h2>
      <QueryState
        data={rolesQuery.data ? { items: rolesQuery.data } : undefined}
        isLoading={rolesQuery.isLoading}
        error={rolesQuery.error}
        onRetry={rolesQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.roles.emptyRoles')}
      >
        {(data) => <DataTable columns={roleColumns} rows={data.items as RoleRow[]} rowKey={(row) => row.id} />}
      </QueryState>

      <h2 className="text-ink mb-2 mt-6 text-base font-bold">{t('configuration.roles.grantsList')}</h2>
      <QueryState
        data={grantsQuery.data}
        isLoading={grantsQuery.isLoading}
        error={grantsQuery.error}
        onRetry={grantsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.roles.emptyGrants')}
      >
        {(data) => <DataTable columns={grantColumns} rows={data.items as GrantRow[]} rowKey={(row) => row.id} />}
      </QueryState>
    </>
  )
}
