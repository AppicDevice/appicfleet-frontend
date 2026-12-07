import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useRunAccountingArchitectureActionMutation } from '@/features/accounting/api/accountingApi'
import type { AccountingLedger } from '@/features/accounting/schemas/architecture.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { cn } from '@/utils/cn'
import { useState } from 'react'

type Props = {
  ledger: AccountingLedger
  canManage: boolean
}

export function LedgerArchitectureCard({ ledger, canManage }: Props) {
  const { t } = useTranslation()
  const [error, setError] = useState<string>()
  const [runAction, state] = useRunAccountingArchitectureActionMutation()

  const statusOptions = [
    { value: 'active', label: t('accounting.architecture.ledgerStatus.active'), tone: 'success' as const },
    { value: 'inactive', label: t('accounting.architecture.ledgerStatus.inactive'), tone: 'neutral' as const },
    { value: 'archived', label: t('accounting.architecture.ledgerStatus.archived'), tone: 'warning' as const },
  ]

  async function toggleBranch(branchId: string, isActive: boolean, includeInConsolidation: boolean) {
    setError(undefined)
    try {
      await runAction({
        action: 'set-branch-dimension',
        body: {
          ledgerId: ledger.id,
          branchId,
          isActive,
          includeInConsolidation,
        },
      }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function toggleConsolidation(enabled: boolean) {
    setError(undefined)
    try {
      await runAction({
        action: 'update',
        body: {
          ledgerId: ledger.id,
          expectedVersion: ledger.version,
          consolidationEnabled: enabled,
        },
      }).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  const reconciliation = ledger.reconciliation

  return (
    <article className="border-line bg-surface shadow-card grid gap-4 rounded-2xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-ink text-lg font-semibold">{ledger.name}</p>
          <p className="text-muted text-sm" dir="ltr">
            {ledger.code} · {ledger.baseCurrency}
          </p>
          <p className="text-muted mt-1 text-sm">
            {ledger.legalEntityName ?? ledger.legalEntityId}
            {ledger.legalEntityCountry ? ` · ${ledger.legalEntityCountry}` : null}
          </p>
        </div>
        <StatusBadge value={ledger.status} options={statusOptions} />
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      {reconciliation ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={t('accounting.architecture.reconciliation.entityDebit')}
            value={reconciliation.entityPostedDebit}
          />
          <Metric
            label={t('accounting.architecture.reconciliation.entityCredit')}
            value={reconciliation.entityPostedCredit}
          />
          <Metric
            label={t('accounting.architecture.reconciliation.consolidatedDebit')}
            value={reconciliation.consolidatedPostedDebit}
          />
          <Metric
            label={t('accounting.architecture.reconciliation.consolidatedCredit')}
            value={reconciliation.consolidatedPostedCredit}
          />
          <p
            className={cn(
              'text-sm font-medium sm:col-span-2',
              reconciliation.consolidatesToEntity ? 'text-success' : 'text-warning',
            )}
          >
            {reconciliation.consolidatesToEntity
              ? t('accounting.architecture.reconciliation.ok')
              : t('accounting.architecture.reconciliation.mismatch')}
          </p>
        </div>
      ) : null}

      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={state.isLoading}
            onClick={() => void toggleConsolidation(!ledger.consolidationEnabled)}
          >
            {ledger.consolidationEnabled
              ? t('accounting.architecture.actions.disableConsolidation')
              : t('accounting.architecture.actions.enableConsolidation')}
          </Button>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-start text-sm">
          <thead>
            <tr className="text-muted border-line border-b">
              <th className="px-2 py-2 font-medium">{t('accounting.fields.branch')}</th>
              <th className="px-2 py-2 font-medium">{t('accounting.architecture.columns.dimension')}</th>
              <th className="px-2 py-2 font-medium">{t('accounting.architecture.columns.postedDebit')}</th>
              <th className="px-2 py-2 font-medium">{t('accounting.architecture.columns.postedCredit')}</th>
              {canManage ? (
                <th className="px-2 py-2 font-medium">{t('common.actions')}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {ledger.branches.length === 0 ? (
              <tr>
                <td className="text-muted px-2 py-3" colSpan={canManage ? 5 : 4}>
                  {t('accounting.architecture.emptyBranches')}
                </td>
              </tr>
            ) : (
              ledger.branches.map((branch) => (
                <tr key={branch.branchId} className="border-line border-b last:border-b-0">
                  <td className="px-2 py-2">
                    <p className="text-ink font-medium">{branch.branchName}</p>
                    <p className="text-muted text-xs" dir="ltr">
                      {branch.branchCode}
                    </p>
                  </td>
                  <td className="px-2 py-2">
                    {branch.isActive
                      ? t('accounting.architecture.dimension.active')
                      : t('accounting.architecture.dimension.inactive')}
                    {branch.includeInConsolidation
                      ? ` · ${t('accounting.architecture.dimension.consolidated')}`
                      : ''}
                  </td>
                  <td className="px-2 py-2" dir="ltr">
                    {branch.postedDebit}
                  </td>
                  <td className="px-2 py-2" dir="ltr">
                    {branch.postedCredit}
                  </td>
                  {canManage ? (
                    <td className="px-2 py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={state.isLoading}
                        onClick={() =>
                          void toggleBranch(
                            branch.branchId,
                            !branch.isActive,
                            branch.includeInConsolidation,
                          )
                        }
                      >
                        {branch.isActive
                          ? t('accounting.architecture.actions.disableBranch')
                          : t('accounting.architecture.actions.enableBranch')}
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </article>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line rounded-xl border p-3">
      <p className="text-muted text-xs">{label}</p>
      <p className="text-ink mt-1 text-lg font-semibold tabular-nums" dir="ltr">
        {value}
      </p>
    </div>
  )
}
