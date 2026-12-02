import { contractTypes } from '@/features/contracts/schemas/contract.schema'

/** Contract types that use ContractFormDialog (B2C flow). */
export const B2C_FORM_CONTRACT_TYPES = ['b2c', 'draft_b2c'] as const

/** Contract types that use ContractB2bFormDialog (B2B flow). */
export const B2B_FORM_CONTRACT_TYPES = ['b2b', 'draft_b2b'] as const

export type B2cFormContractType = (typeof B2C_FORM_CONTRACT_TYPES)[number]
export type B2bFormContractType = (typeof B2B_FORM_CONTRACT_TYPES)[number]
export type LeaseFormContractType = B2cFormContractType | B2bFormContractType

export function isB2cFormContractType(
  value: string | undefined | null,
): value is B2cFormContractType {
  return value === 'b2c' || value === 'draft_b2c'
}

export function isB2bFormContractType(
  value: string | undefined | null,
): value is B2bFormContractType {
  return value === 'b2b' || value === 'draft_b2b'
}

export function isLeaseFormContractType(
  value: string | undefined | null,
): value is LeaseFormContractType {
  return isB2cFormContractType(value) || isB2bFormContractType(value)
}

export function isKnownContractType(value: string): value is (typeof contractTypes)[number] {
  return (contractTypes as readonly string[]).includes(value)
}
