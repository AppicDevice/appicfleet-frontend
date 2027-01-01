import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { InteractiveStatCards } from '@/components/common/InteractiveStatCards'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { AccountingIcon, CheckCircleIcon, PlusIcon } from '@/components/ui/icons'
import { Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { appConfig } from '@/config/app.config'
import {
  useGetChartOfAccountsQuery,
  useRunChartOfAccountsActionMutation,
} from '@/features/accounting/api/accountingApi'
import { AccountFormDialog } from '@/features/accounting/components/accounts/AccountFormDialog'
import { AccountMappingsPanel } from '@/features/accounting/components/accounts/AccountMappingsPanel'
import { ChartAccountsTable } from '@/features/accounting/components/accounts/ChartAccountsTable'
import type { ChartAccount } from '@/features/accounting/schemas/chart-of-accounts.schema'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const PAGE_SIZE = 25
type TabId = 'accounts' | 'mappings'

export function ChartOfAccountsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.accounts.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [tab, setTab] = useState<TabId>('accounts')
  const [accountType, setAccountType] = useState('')
  const [status, setStatus] = useState('')
  const [legalEntityId, setLegalEntityId] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ChartAccount>()
  const [actionError, setActionError] = useState<string>()
  const [runAction, actionState] = useRunChartOfAccountsActionMutation()

  const canManage = can(PERMISSIONS.accountingManageAccounts)
  const query = useGetChartOfAccountsQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      accountType: accountType || undefined,
      status: status || undefined,
      organizationId: organizationScope.organizationId,
      legalEntityId: legalEntityId || undefined,
      sort: 'code',
      order: 'asc',
    },
    { skip: organizationScope.needsOrganization },
  )

  const accounts = query.data?.items ?? []
  const systemCount = accounts.filter((item) => item.isSystem).length
  const postableCount = accounts.filter((item) => item.canPost).length
  const archivedCount = accounts.filter((item) => item.status === 'archived' || !item.isActive).length

  const parentOptions = useMemo(
    () =>
      accounts.map((account) => ({
        value: account.id,
        label: `${account.code} · ${account.name}`,
      })),
    [accounts],
  )

  async function seedChart() {
    if (!legalEntityId) {
      setActionError(t('accounting.accounts.seedEntityRequired'))
      return
    }
    setActionError(undefined)
    try {
      await runAction({
        action: 'seed',
        body: {
          legalEntityId,
          organizationId: organizationScope.organizationId,
        },
      }).unwrap()
    } catch (err) {
      setActionError(normalizeApiError(err).message)
    }
  }

  async function archiveAccount(account: ChartAccount) {
    setActionError(undefined)
    try {
      await runAction({
        action: 'archive',
        body: { accountId: account.id },
      }).unwrap()
    } catch (err) {
      setActionError(normalizeApiError(err).message)
    }
  }

  async function restoreAccount(account: ChartAccount) {
    setActionError(undefined)
    try {
      await runAction({
        action: 'restore',
        body: { accountId: account.id },
      }).unwrap()
    } catch (err) {
      setActionError(normalizeApiError(err).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('accounting.accounts.title')}
        description={t('accounting.accounts.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className={buttonClassName({ variant: 'secondary' })}
              to={appConfig.routes.accountingArchitecture}
            >
              {t('accounting.overview.links.architecture')}
            </Link>
            <Link
              className={buttonClassName({ variant: 'secondary' })}
              to={appConfig.routes.accountingJournals}
            >
              {t('accounting.overview.links.journals')}
            </Link>
            {canManage ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!legalEntityId || actionState.isLoading}
                  onClick={() => void seedChart()}
                >
                  {t('accounting.accounts.seed')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setEditing(undefined)
                    setFormOpen(true)
                  }}
                >
                  <PlusIcon className="size-4" />
                  {t('accounting.accounts.create')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <InteractiveStatCards
        columns={3}
        isLoading={query.isLoading && !query.data}
        items={[
          {
            label: t('accounting.accounts.stats.total'),
            value: query.data?.total ?? 0,
            icon: <AccountingIcon className="size-5" />,
            tone: 'up',
          },
          {
            label: t('accounting.accounts.stats.system'),
            value: systemCount,
            icon: <CheckCircleIcon className="size-5" />,
            tone: 'up',
          },
          {
            label: t('accounting.accounts.stats.postable'),
            value: postableCount,
            icon: <AccountingIcon className="size-5" />,
            tone: archivedCount > 0 ? 'down' : 'up',
          },
        ]}
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['accounts', t('accounting.accounts.tabs.accounts')],
            ['mappings', t('accounting.accounts.tabs.mappings')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={buttonClassName({ variant: tab === id ? 'primary' : 'secondary', size: 'sm' })}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {actionError ? <p className="text-danger text-sm">{actionError}</p> : null}

      {tab === 'mappings' ? (
        <div className="grid gap-4">
          <Select
            label={t('accounting.fields.legalEntity')}
            value={legalEntityId}
            onChange={(event) => setLegalEntityId(event.target.value)}
            options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
          />
          <AccountMappingsPanel legalEntityId={legalEntityId} canManage={canManage} />
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-4">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('accounting.search.accounts')}
              placeholder={t('accounting.search.accounts')}
            />
            <Select
              label={t('accounting.fields.accountType')}
              value={accountType}
              onChange={(event) => {
                setAccountType(event.target.value)
                setPage(1)
              }}
              options={[
                { value: '', label: t('common.all') },
                { value: 'asset', label: t('accounting.accountTypes.asset') },
                { value: 'liability', label: t('accounting.accountTypes.liability') },
                { value: 'equity', label: t('accounting.accountTypes.equity') },
                { value: 'revenue', label: t('accounting.accountTypes.revenue') },
                { value: 'expense', label: t('accounting.accountTypes.expense') },
              ]}
            />
            <Select
              label={t('common.status')}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              options={[
                { value: '', label: t('common.all') },
                { value: 'active', label: t('accounting.accounts.status.active') },
                { value: 'inactive', label: t('accounting.accounts.status.inactive') },
                { value: 'archived', label: t('accounting.accounts.status.archived') },
              ]}
            />
            <Select
              label={t('accounting.fields.legalEntity')}
              value={legalEntityId}
              onChange={(event) => setLegalEntityId(event.target.value)}
              options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
            />
          </div>

          <QueryState
            data={query.data}
            isLoading={query.isLoading}
            isFetching={query.isFetching && !query.isLoading}
            error={query.error}
            onRetry={query.refetch}
            isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
            emptyTitle={t('accounting.accounts.empty')}
            emptyDescription={t('accounting.accounts.emptyDescription')}
          >
            {(data) => (
              <div className="grid min-w-0 gap-3">
                <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
                  <ChartAccountsTable
                    rows={data.items}
                    canManage={canManage}
                    onEdit={(account) => {
                      setEditing(account)
                      setFormOpen(true)
                    }}
                    onArchive={(account) => void archiveAccount(account)}
                    onRestore={(account) => void restoreAccount(account)}
                  />
                </div>
                <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
              </div>
            )}
          </QueryState>
        </>
      )}

      {canManage ? (
        <AccountFormDialog
          open={formOpen}
          account={editing}
          parentOptions={parentOptions}
          legalEntityId={legalEntityId || undefined}
          onClose={() => {
            setFormOpen(false)
            setEditing(undefined)
          }}
        />
      ) : null}
    </>
  )
}
