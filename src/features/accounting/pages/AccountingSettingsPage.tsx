import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useCreateOpeningBalanceMutation,
  useCreateRecurringJournalMutation,
  useGetAccountsQuery,
  useGetFiscalYearsQuery,
  useGetRecurringJournalsQuery,
  useRunRecurringJournalMutation,
  useSetRecurringJournalStatusMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type RecurringRow = {
  id: string
  name: string
  frequency: string
  nextRunDate: string
  status: string
  autoPost: boolean
  lastJournalId?: string
}

export function AccountingSettingsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.settings.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: Boolean(legalEntityId) && !organizationScope.needsOrganization,
  })
  const [branchId, setBranchId] = useState('')
  const years = useGetFiscalYearsQuery(
    { legalEntityId, organizationId: organizationScope.organizationId },
    { skip: !legalEntityId || organizationScope.needsOrganization },
  )
  const [fiscalYearId, setFiscalYearId] = useState('')
  const accounts = useGetAccountsQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId, isPostable: 'true' },
    { skip: organizationScope.needsOrganization },
  )
  const [debitAccountId, setDebitAccountId] = useState('')
  const [creditAccountId, setCreditAccountId] = useState('')
  const [amount, setAmount] = useState('1000.00')
  const [recurringName, setRecurringName] = useState('Monthly accrual template')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const canAdjust = can(PERMISSIONS.accountingAdjust)
  const canCreate = can(PERMISSIONS.accountingCreate)

  const recurringQuery = useGetRecurringJournalsQuery(
    { page: 1, pageSize: 50, legalEntityId: legalEntityId || undefined, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createOpeningBalance, openingState] = useCreateOpeningBalanceMutation()
  const [createRecurring, recurringCreateState] = useCreateRecurringJournalMutation()
  const [runRecurring, runState] = useRunRecurringJournalMutation()
  const [setStatus, statusState] = useSetRecurringJournalStatusMutation()

  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => !legalEntityId || branch.legalEntityId === legalEntityId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, legalEntityId],
  )
  const yearOptions = useMemo(
    () => (years.data ?? []).map((year) => ({ value: year.id, label: year.name })),
    [years.data],
  )
  const accountOptions = useMemo(
    () =>
      (accounts.data?.items ?? []).map((account) => ({
        value: account.id,
        label: `${account.code} — ${account.name}`,
      })),
    [accounts.data],
  )

  const columns: DataTableColumn<RecurringRow>[] = [
    { id: 'name', header: t('accounting.settings.recurring.name'), cell: (row) => row.name },
    { id: 'frequency', header: t('accounting.settings.recurring.frequency'), cell: (row) => row.frequency },
    {
      id: 'next',
      header: t('accounting.settings.recurring.nextRun'),
      cell: (row) => <span dir="ltr">{row.nextRunDate.slice(0, 10)}</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <div className="flex flex-wrap gap-2">
          {canCreate ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={runState.isLoading}
              onClick={async () => {
                setError(undefined)
                try {
                  await runRecurring({ id: row.id }).unwrap()
                  setMessage(t('accounting.settings.recurring.runSuccess'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('accounting.settings.recurring.run')}
            </Button>
          ) : null}
          {row.status === 'active' ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={statusState.isLoading}
              onClick={async () => {
                try {
                  await setStatus({ id: row.id, status: 'paused' }).unwrap()
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('accounting.settings.recurring.pause')}
            </Button>
          ) : null}
          {row.lastJournalId ? (
            <Link className="text-brand text-sm font-medium" to={`${appConfig.routes.accountingJournals}/${row.lastJournalId}`}>
              {t('accounting.settings.recurring.lastJournal')}
            </Link>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('accounting.settings.title')}
        description={t('accounting.settings.description')}
      />

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      <section className="border-line bg-surface mb-6 space-y-3 rounded-2xl border p-4">
        <h2 className="text-ink text-base font-bold">{t('accounting.settings.controlHub')}</h2>
        <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <li>
            <Link className="text-brand font-medium" to={appConfig.routes.accountingAccounts}>
              {t('accounting.settings.seedChart')}
            </Link>
            <p className="text-muted">{t('accounting.settings.seedChartHelp')}</p>
          </li>
          <li>
            <Link className="text-brand font-medium" to={appConfig.routes.accountingPeriods}>
              {t('accounting.settings.periods')}
            </Link>
            <p className="text-muted">{t('accounting.settings.periodsHelp')}</p>
          </li>
          <li>
            <Link className="text-brand font-medium" to={appConfig.routes.accountingApprovals}>
              {t('navigation.journalApprovals')}
            </Link>
            <p className="text-muted">{t('accounting.settings.approvalsHelp')}</p>
          </li>
          <li>
            <Link className="text-brand font-medium" to={appConfig.routes.accountingClose}>
              {t('navigation.financialClose')}
            </Link>
            <p className="text-muted">{t('accounting.settings.locksHelp')}</p>
          </li>
          <li>
            <Link className="text-brand font-medium" to={appConfig.routes.accountingArchitecture}>
              {t('navigation.accountingArchitecture')}
            </Link>
            <p className="text-muted">{t('accounting.settings.dimensionsHelp')}</p>
          </li>
        </ul>
      </section>

      <section className="border-line bg-surface mb-6 space-y-3 rounded-2xl border p-4">
        <h2 className="text-ink text-base font-bold">{t('accounting.settings.openingBalance.title')}</h2>
        <p className="text-muted text-sm">{t('accounting.settings.openingBalance.help')}</p>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <Select
            label={t('accounting.fields.legalEntity')}
            value={legalEntityId}
            onChange={(e) => {
              setLegalEntityId(e.target.value)
              setBranchId('')
              setFiscalYearId('')
            }}
            options={[
              { value: '', label: t('common.none') },
              ...legalEntities.options,
            ]}
          />
          <Select
            label={t('accounting.fields.branch')}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            options={[{ value: '', label: t('common.none') }, ...branchOptions]}
          />
          <Select
            label={t('accounting.settings.openingBalance.fiscalYear')}
            value={fiscalYearId}
            onChange={(e) => setFiscalYearId(e.target.value)}
            options={[{ value: '', label: t('common.none') }, ...yearOptions]}
          />
          <Select
            label={t('accounting.settings.openingBalance.debitAccount')}
            value={debitAccountId}
            onChange={(e) => setDebitAccountId(e.target.value)}
            options={[{ value: '', label: t('common.none') }, ...accountOptions]}
          />
          <Select
            label={t('accounting.settings.openingBalance.creditAccount')}
            value={creditAccountId}
            onChange={(e) => setCreditAccountId(e.target.value)}
            options={[{ value: '', label: t('common.none') }, ...accountOptions]}
          />
          <Input
            label={t('accounting.settings.openingBalance.amount')}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            dir="ltr"
          />
        </div>
        {canAdjust ? (
          <Button
            type="button"
            disabled={openingState.isLoading}
            onClick={async () => {
              setError(undefined)
              setMessage(undefined)
              if (!legalEntityId || !branchId || !fiscalYearId || !debitAccountId || !creditAccountId) {
                setError(t('accounting.settings.openingBalance.required'))
                return
              }
              try {
                const journal = await createOpeningBalance({
                  organizationId: organizationScope.organizationId,
                  legalEntityId,
                  branchId,
                  fiscalYearId,
                  lines: [
                    { accountId: debitAccountId, debit: amount },
                    { accountId: creditAccountId, credit: amount },
                  ],
                }).unwrap()
                setMessage(t('accounting.settings.openingBalance.success'))
                if (journal && typeof journal === 'object' && 'id' in journal) {
                  setMessage(
                    `${t('accounting.settings.openingBalance.success')} (${String((journal as { id: string }).id)})`,
                  )
                }
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('accounting.settings.openingBalance.create')}
          </Button>
        ) : null}
      </section>

      <section className="border-line bg-surface space-y-3 rounded-2xl border p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-ink text-base font-bold">{t('accounting.settings.recurring.title')}</h2>
            <p className="text-muted text-sm">{t('accounting.settings.recurring.help')}</p>
          </div>
          {canCreate ? (
            <Button
              type="button"
              disabled={recurringCreateState.isLoading}
              onClick={async () => {
                setError(undefined)
                setMessage(undefined)
                if (!legalEntityId || !branchId || !debitAccountId || !creditAccountId) {
                  setError(t('accounting.settings.recurring.required'))
                  return
                }
                try {
                  await createRecurring({
                    organizationId: organizationScope.organizationId,
                    legalEntityId,
                    branchId,
                    name: recurringName,
                    description: recurringName,
                    frequency: 'monthly',
                    dayOfMonth: 1,
                    nextRunDate: new Date().toISOString(),
                    autoPost: false,
                    lines: [
                      { accountId: debitAccountId, debit: amount },
                      { accountId: creditAccountId, credit: amount },
                    ],
                  }).unwrap()
                  setMessage(t('accounting.settings.recurring.createSuccess'))
                } catch (err) {
                  setError(normalizeApiError(err).message)
                }
              }}
            >
              {t('accounting.settings.recurring.create')}
            </Button>
          ) : null}
        </div>
        <Input
          label={t('accounting.settings.recurring.name')}
          value={recurringName}
          onChange={(e) => setRecurringName(e.target.value)}
        />
        <QueryState
          data={recurringQuery.data}
          isLoading={recurringQuery.isLoading}
          isFetching={recurringQuery.isFetching && !recurringQuery.isLoading}
          error={recurringQuery.error}
          onRetry={recurringQuery.refetch}
          isEmpty={(data) => data.items.length === 0}
          emptyTitle={t('accounting.settings.recurring.empty')}
        >
          {(data) => (
            <DataTable
              columns={columns}
              rows={(data.items as RecurringRow[]).map((row) => ({ ...row, id: String(row.id) }))}
              rowKey={(row) => row.id}
            />
          )}
        </QueryState>
      </section>
    </>
  )
}
