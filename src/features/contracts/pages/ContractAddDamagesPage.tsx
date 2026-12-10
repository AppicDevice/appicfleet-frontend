import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { appConfig } from '@/config/app.config'
import { useGetContractQuery } from '@/features/contracts/api/contractsApi'
import { DamageCarDiagram } from '@/features/contracts/components/DamageCarDiagram'
import { DamageReportModal } from '@/features/contracts/components/DamageReportModal'
import type { DamagePartType } from '@/features/contracts/constants/damageParts'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation, type MessageKey } from '@/i18n'

export function ContractAddDamagesPage() {
  const { contractId = '' } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const query = useGetContractQuery(contractId, { skip: !contractId })
  const [selectedPart, setSelectedPart] = useState<DamagePartType | null>(null)
  useDocumentTitle(t('contracts.damages.addTitle'))

  const markedParts = useMemo(
    () =>
      [...new Set((query.data?.damages ?? []).map((damage) => damage.partType as DamagePartType))],
    [query.data?.damages],
  )

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('contracts.emptyTitle')}
      emptyDescription={t('contracts.emptyDescription')}
    >
      {(contract) => (
        <section className="grid gap-6">
          <PageHeader
            title={t('contracts.damages.addTitle')}
            description={t('contracts.damages.addDescription', {
              contract: contract.contractNumber,
            })}
            back={{
              to: `${appConfig.routes.contracts}/${encodeURIComponent(contract.id)}`,
              label: t('common.backTo', { name: contract.contractNumber }),
            }}
          />
          <p className="text-muted text-sm">{t('contracts.damages.diagramHint')}</p>
          <DamageCarDiagram
            selectedPart={selectedPart ?? undefined}
            markedParts={markedParts}
            onSelectPart={setSelectedPart}
          />
          {markedParts.length ? (
            <ul className="text-muted grid gap-1 text-sm">
              {markedParts.map((part) => (
                <li key={part}>• {t(`contracts.damages.parts.${part}` as MessageKey)}</li>
              ))}
            </ul>
          ) : null}
          <DamageReportModal
            open={Boolean(selectedPart)}
            contractId={contract.id}
            partType={selectedPart}
            onClose={() => setSelectedPart(null)}
            onSaved={() => {
              void query.refetch()
            }}
          />
        </section>
      )}
    </QueryState>
  )
}
