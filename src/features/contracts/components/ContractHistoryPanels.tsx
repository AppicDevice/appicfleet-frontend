import { ContractAgreementHistoryCard } from '@/features/contracts/components/ContractAgreementHistoryCard'
import { ContractReplacementHistoryCard } from '@/features/contracts/components/ContractReplacementHistoryCard'
import type {
  AgreementHistoryEntry,
  ContractDocument,
} from '@/features/contracts/schemas/contract.schema'

type ReplacementRow = {
  id: string
  previousPlate: string
  replacementPlate: string
  reason: string
  occurredAt?: string
  previousMileageKm?: number
  previousFuelPercent?: number
  newMileageKm?: number
  newFuelPercent?: number
}

type Props = {
  agreementHistory: readonly AgreementHistoryEntry[]
  legacyExtensionDocuments?: readonly ContractDocument[]
  replacements: readonly ReplacementRow[]
  formatDateTime: (iso: string) => string
  historyError?: string
  openingHistoryId?: string
  isLoading?: boolean
  onOpenPdf: (historyId: string) => void
  onOpenDocument?: (document: ContractDocument) => void
}

/** Bottom of detail: Contract history | Extended history | Replacement history. */
export function ContractHistoryPanels({
  agreementHistory,
  legacyExtensionDocuments,
  replacements,
  formatDateTime,
  historyError,
  openingHistoryId,
  isLoading,
  onOpenPdf,
  onOpenDocument,
}: Props) {
  return (
    <div className="grid gap-4 xl:grid-cols-3 xl:items-start">
      <ContractAgreementHistoryCard
        variant="contract"
        entries={agreementHistory}
        formatDateTime={formatDateTime}
        historyError={historyError}
        openingHistoryId={openingHistoryId}
        isLoading={isLoading}
        onOpenPdf={onOpenPdf}
      />
      <ContractAgreementHistoryCard
        variant="extended"
        entries={agreementHistory}
        legacyExtensionDocuments={legacyExtensionDocuments}
        formatDateTime={formatDateTime}
        historyError={historyError}
        openingHistoryId={openingHistoryId}
        isLoading={isLoading}
        onOpenPdf={onOpenPdf}
        onOpenDocument={onOpenDocument}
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
