import { useMemo, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { QueryState } from '@/components/feedback/QueryState'
import {
  useGetAccountMappingsQuery,
  useGetChartOfAccountsQuery,
  useRunChartOfAccountsActionMutation,
} from '@/features/accounting/api/accountingApi'
import {
  ACCOUNT_ROLE_OPTIONS,
  type AccountMapping,
  type ChartAccount,
} from '@/features/accounting/schemas/chart-of-accounts.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  legalEntityId: string
  canManage: boolean
}

export function AccountMappingsPanel({ legalEntityId, canManage }: Props) {
  const { t } = useTranslation()
  const organizationScope = useOrganizationScope()
  const [role, setRole] = useState('')
  const [accountId, setAccountId] = useState('')
  const [error, setError] = useState<string>()
  const [includeHistory, setIncludeHistory] = useState(false)
  const [runAction, actionState] = useRunChartOfAccountsActionMutation()

  const mappingsQuery = useGetAccountMappingsQuery(
    {
      legalEntityId,
      organizationId: organizationScope.organizationId,
      includeHistory,
    },
    { skip: !legalEntityId || organizationScope.needsOrganization },
  )

  const accountsQuery = useGetChartOfAccountsQuery(
    {
      page: 1,
      pageSize: 200,
      organizationId: organizationScope.organizationId,
      isActive: 'true',
      sort: 'code',
      order: 'asc',
    },
    { skip: organizationScope.needsOrganization },
  )

  const postableAccounts = useMemo(
    () => (accountsQuery.data?.items ?? []).filter((account) => account.canPost !== false && account.isPostable),
    [accountsQuery.data?.items],
  )

  const columns: DataTableColumn<AccountMapping>[] = [
    {
      id: 'role',
      header: t('accounting.accounts.mappings.role'),
      cell: (row) => <span dir="ltr">{row.role}</span>,
    },
    {
      id: 'account',
      header: t('accounting.fields.account'),
      cell: (row) => (
        <span>
          <span dir="ltr">{row.accountCode}</span>
          {row.accountName ? ` · ${row.accountName}` : ''}
        </span>
      ),
    },
    {
      id: 'effectiveFrom',
      header: t('accounting.accounts.mappings.effectiveFrom'),
      cell: (row) => (
        <span dir="ltr">{new Date(row.effectiveFrom).toLocaleString()}</span>
      ),
    },
    {
      id: 'effectiveTo',
      header: t('accounting.accounts.mappings.effectiveTo'),
      cell: (row) =>
        row.effectiveTo ? (
          <span dir="ltr">{new Date(row.effectiveTo).toLocaleString()}</span>
        ) : (
          t('accounting.accounts.mappings.openEnded')
        ),
    },
    {
      id: 'current',
      header: t('accounting.accounts.mappings.current'),
      cell: (row) => (row.isCurrent ? t('common.yes') : t('common.no')),
    },
  ]

  async function saveMapping() {
    if (!role || !accountId) {
      setError(t('accounting.accounts.mappings.required'))
      return
    }
    setError(undefined)
    try {
      await runAction({
        action: 'upsert-mapping',
        body: {
          organizationId: organizationScope.organizationId,
          legalEntityId,
          role,
          accountId,
        },
      }).unwrap()
      setRole('')
      setAccountId('')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  if (!legalEntityId) {
    return <p className="text-muted text-sm">{t('accounting.accounts.mappings.selectEntity')}</p>
  }

  return (
    <div className="grid gap-4">
      {canManage ? (
        <div className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-3">
          {error ? <div className="md:col-span-3"><Alert tone="danger">{error}</Alert></div> : null}
          <Select
            label={t('accounting.accounts.mappings.role')}
            value={role}
            onChange={(event) => setRole(event.target.value)}
            options={[
              { value: '', label: t('accounting.accounts.mappings.rolePlaceholder') },
              ...ACCOUNT_ROLE_OPTIONS.map((value) => ({
                value,
                label: t(`accounting.accounts.roles.${value}` as 'accounting.accounts.roles.cash'),
              })),
            ]}
          />
          <Select
            label={t('accounting.fields.account')}
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            options={[
              { value: '', label: t('accounting.accounts.mappings.accountPlaceholder') },
              ...postableAccounts.map((account: ChartAccount) => ({
                value: account.id,
                label: `${account.code} · ${account.name}`,
              })),
            ]}
          />
          <div className="flex items-end">
            <Button type="button" onClick={() => void saveMapping()} disabled={actionState.isLoading}>
              {t('accounting.accounts.mappings.save')}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm flex items-center gap-2">
          <input
            type="checkbox"
            checked={includeHistory}
            onChange={(event) => setIncludeHistory(event.target.checked)}
          />
          {t('accounting.accounts.mappings.includeHistory')}
        </label>
      </div>

      <QueryState
        data={mappingsQuery.data}
        isLoading={mappingsQuery.isLoading}
        isFetching={mappingsQuery.isFetching && !mappingsQuery.isLoading}
        error={mappingsQuery.error}
        onRetry={mappingsQuery.refetch}
        isEmpty={(data) => !Array.isArray(data) || data.length === 0}
        emptyTitle={t('accounting.accounts.mappings.empty')}
      >
        {(data) => (
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </div>
  )
}
