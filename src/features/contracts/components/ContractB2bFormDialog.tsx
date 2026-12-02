import type { ContractDetail, ContractWriteBody } from '@/features/contracts/schemas/contract.schema'
import { contractTypes } from '@/features/contracts/schemas/contract.schema'
import { ContractLeaseFormDialog } from '@/features/contracts/components/ContractLeaseFormDialog'

type Props = {
  open: boolean
  contract?: ContractDetail
  organizationId?: string
  /** Contract type chosen from the register before the dialog opens. */
  initialType?: (typeof contractTypes)[number]
  onClose: () => void
  onSubmit: (body: ContractWriteBody, contractId?: string) => Promise<ContractDetail>
}

/** B2B / Draft B2B contract modal — same lease UI as B2C, plus business information. */
export function ContractB2bFormDialog(props: Props) {
  return <ContractLeaseFormDialog {...props} variant="b2b" />
}
