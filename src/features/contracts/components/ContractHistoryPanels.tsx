import { ContractAgreementHistoryCard } from '@/features/contracts/components/ContractAgreementHistoryCard'
import { ContractReplacementHistoryCard } from '@/features/contracts/components/ContractReplacementHistoryCard'
import type { AgreementHistoryEntry } from '@/features/contracts/schemas/contract.schema'

type ReplacementRow = {
  id: string
  previousPlate: string
  replacementPlate: string
  reason: string
  occurredAt?: string
}

type Props = {
  agreementHistory: readonly AgreementHistoryEntry[]
  replacements: readonly ReplacementRow[]
  formatDateTime: (iso: string) => string
  historyError?: string
  openingHistoryId?: string
  isLoading?: boolean
  onOpenPdf: (historyId: string) => void
}

/** End-of-detail layout: rental agreement history | replacement history (side by side). */
export function ContractHistoryPanels({
  agreementHistory,
  replacements,
  formatDateTime,
  historyError,
  openingHistoryId,
  isLoading,
  onOpenPdf,
}: Props) {
  return (
    <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
      <ContractAgreementHistoryCard
        entries={agreementHistory}
        formatDateTime={formatDateTime}
        historyError={historyError}
        openingHistoryId={openingHistoryId}
        isLoading={isLoading}
        onOpenPdf={onOpenPdf}
      />
      <ContractReplacementHistoryCard
        replacements={replacements}
        agreementHistory={agreementHistory}
        formatDateTime={formatDateTime}
        historyError={historyError}
        openingHistoryId={openingHistoryId}
        isLoading={isLoading}
        onOpenPdf={onOpenPdf}
      />
    </div>
  )
}
