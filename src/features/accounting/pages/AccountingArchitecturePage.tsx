import { useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { InteractiveStatCards } from '@/components/common/InteractiveStatCards'
import { QueryState } from '@/components/feedback/QueryState'
import { SearchField } from '@/components/common/SearchField'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { AccountingIcon, BuildingIcon, CheckCircleIcon, PlusIcon } from '@/components/ui/icons'
import { Pagination } from '@/components/ui/Pagination'
import { appConfig } from '@/config/app.config'
import { useGetAccountingArchitectureQuery } from '@/features/accounting/api/accountingApi'
import { LedgerArchitectureCard } from '@/features/accounting/components/architecture/LedgerArchitectureCard'
import { ProvisionLedgerDialog } from '@/features/accounting/components/architecture/ProvisionLedgerDialog'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 10

export function AccountingArchitecturePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.architecture.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [provisionOpen, setProvisionOpen] = useState(false)

  const canManage = can(PERMISSIONS.accountingManageAccounts)
  const query = useGetAccountingArchitectureQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )

  const ledgers = query.data?.items ?? []
  const activeCount = ledgers.filter((item) => item.status === 'active').length
  const reconciledCount = ledgers.filter((item) => item.reconciliation?.consolidatesToEntity).length

  return (
    <>
      <PageHeader
        title={t('accounting.architecture.title')}
        description={t('accounting.architecture.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className={buttonClassName({ variant: 'secondary' })}
              to={appConfig.routes.accountingAccounts}
            >
              {t('accounting.architecture.links.chartOfAccounts')}
            </Link>
            <Link
              className={buttonClassName({ variant: 'secondary' })}
              to={appConfig.routes.accountingJournals}
            >
              {t('accounting.overview.links.journals')}
            </Link>
            {canManage ? (
              <Button type="button" onClick={() => setProvisionOpen(true)}>
                <PlusIcon className="size-4" />
                {t('accounting.architecture.actions.provision')}
              </Button>
            ) : null}
          </div>
        }
      />

      <InteractiveStatCards
        columns={3}
        isLoading={query.isLoading && !query.data}
        items={[
          {
            label: t('accounting.architecture.stats.ledgers'),
            value: query.data?.total ?? 0,
            icon: <AccountingIcon className="size-5" />,
            tone: 'up',
          },
          {
            label: t('accounting.architecture.stats.active'),
            value: activeCount,
            icon: <CheckCircleIcon className="size-5" />,
            tone: 'up',
          },
          {
            label: t('accounting.architecture.stats.reconciled'),
            value: reconciledCount,
            icon: <BuildingIcon className="size-5" />,
            tone: reconciledCount === ledgers.length ? 'up' : 'down',
          },
        ]}
      />

      <SearchField
        value={searchInput}
        onChange={setSearchInput}
        label={t('accounting.architecture.searchLabel')}
        placeholder={t('accounting.architecture.searchPlaceholder')}
      />

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.architecture.emptyTitle')}
        emptyDescription={
          search
            ? t('accounting.architecture.emptyFiltered')
            : t('accounting.architecture.emptyDescription')
        }
      >
        {(data) => (
          <div className="grid gap-4">
            {data.items.map((ledger) => (
              <LedgerArchitectureCard key={ledger.id} ledger={ledger} canManage={canManage} />
            ))}
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>

      {canManage ? (
        <ProvisionLedgerDialog open={provisionOpen} onClose={() => setProvisionOpen(false)} />
      ) : null}
    </>
  )
}
