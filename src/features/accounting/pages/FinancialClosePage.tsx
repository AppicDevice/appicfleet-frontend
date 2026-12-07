import { useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useCloseRunActionMutation,
  useGetCloseRunQuery,
  useGetCloseRunsQuery,
  useGetFiscalPeriodsQuery,
  useStartCloseRunMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type CloseRunRow = {
  id: string
  status: string
  fiscalPeriodId: string
  checklistComplete?: boolean
  lockedPeriod?: boolean
}

export function FinancialClosePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.close.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState<string>()
  const canManage = can(PERMISSIONS.accountingManageClose)

  const periodsQuery = useGetFiscalPeriodsQuery(
    { legalEntityId },
    { skip: !legalEntityId },
  )
  const listQuery = useGetCloseRunsQuery(
    {
      page: 1,
      pageSize: 50,
      legalEntityId: legalEntityId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const detailQuery = useGetCloseRunQuery(selectedId, { skip: !selectedId })
  const [startClose] = useStartCloseRunMutation()
  const [closeAction, actionState] = useCloseRunActionMutation()

  const columns: DataTableColumn<CloseRunRow>[] = [
    { id: 'id', header: 'ID', cell: (row) => <span dir="ltr">{row.id.slice(-8)}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'locked',
      header: t('accounting.close.locked'),
      cell: (row) => (row.lockedPeriod ? t('common.yes') : t('common.no')),
    },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
          {t('common.edit')}
        </Button>
      ),
    },
  ]

  async function createRun() {
    if (!legalEntityId || !fiscalPeriodId) {
      setError(t('accounting.close.periodRequired'))
      return
    }
    setError(undefined)
    try {
      const run = await startClose({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        fiscalPeriodId,
      }).unwrap()
      setSelectedId(String(run.id))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runAction(action: string, body?: Record<string, unknown>) {
    if (!selectedId) return
    setError(undefined)
    try {
      await closeAction({ id: selectedId, action, body }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  const detail = detailQuery.data as
    | {
        id: string
        status: string
        checklist?: Array<{ code: string; label: string; done: boolean }>
        reconciliations?: Array<{ type: string; label: string; variance: string; status: string }>
        checklistComplete?: boolean
      }
    | undefined

  return (
    <>
      <PageHeader
        title={t('accounting.close.title')}
        description={t('accounting.close.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.accountingPeriods}>
              {t('navigation.fiscalPeriods')}
            </Link>
            {canManage ? (
              <Button type="button" onClick={() => void createRun()}>
                {t('accounting.close.start')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t('accounting.fields.legalEntity')}
          value={legalEntityId}
          onChange={(e) => {
            setLegalEntityId(e.target.value)
            setFiscalPeriodId('')
          }}
          options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
        />
        <Select
          label={t('accounting.fields.fiscalPeriod')}
          value={fiscalPeriodId}
          onChange={(e) => setFiscalPeriodId(e.target.value)}
          options={[
            { value: '', label: t('common.none') },
            ...(periodsQuery.data ?? []).map((period) => ({
              value: period.id,
              label: `${period.name} (${period.status})`,
            })),
          ]}
        />
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <QueryState
        data={listQuery.data}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        onRetry={listQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.close.empty')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items as CloseRunRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>

      {detail ? (
        <section className="border-line bg-surface grid gap-4 rounded-xl border p-4">
          <h2 className="text-lg font-semibold">
            {t('accounting.close.selected')} · {detail.status}
          </h2>
          <ul className="space-y-2 text-sm">
            {(detail.checklist ?? []).map((item) => (
              <li key={item.code} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {item.label} {item.done ? '✓' : '○'}
                </span>
                {canManage && !item.done ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={actionState.isLoading}
                    onClick={() => void runAction('checklist', { code: item.code, done: true })}
                  >
                    {t('accounting.close.markDone')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="text-sm">
            <p className="font-medium">{t('accounting.close.reconciliations')}</p>
            {(detail.reconciliations ?? []).length === 0 ? (
              canManage ? (
                <Button
                  type="button"
                  className="mt-2"
                  variant="secondary"
                  onClick={() =>
                    void runAction('reconciliations', {
                      type: 'bank',
                      label: 'Manual bank reconciliation',
                      expectedBalance: '0.00',
                      actualBalance: '0.00',
                    })
                  }
                >
                  {t('accounting.close.addReconciliation')}
                </Button>
              ) : (
                <p className="text-muted">{t('common.none')}</p>
              )
            ) : (
              <ul className="mt-2 space-y-1">
                {detail.reconciliations?.map((row) => (
                  <li key={`${row.type}-${row.label}`}>
                    {row.label}: {row.status} (var {row.variance})
                  </li>
                ))}
              </ul>
            )}
          </div>
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={actionState.isLoading}
                onClick={() => void runAction('submit')}
              >
                {t('accounting.close.submit')}
              </Button>
              <Button type="button" disabled={actionState.isLoading} onClick={() => void runAction('approve')}>
                {t('accounting.close.approve')}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
