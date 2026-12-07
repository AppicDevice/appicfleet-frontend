import { z } from 'zod'

export const ledgerBranchRowSchema = z.object({
  branchId: z.string(),
  branchName: z.string(),
  branchCode: z.string(),
  dimensionId: z.string().optional(),
  isActive: z.boolean(),
  includeInConsolidation: z.boolean(),
  postedDebit: z.string(),
  postedCredit: z.string(),
})

export const ledgerReconciliationSchema = z.object({
  entityPostedDebit: z.string(),
  entityPostedCredit: z.string(),
  consolidatedPostedDebit: z.string(),
  consolidatedPostedCredit: z.string(),
  balanced: z.boolean(),
  consolidatesToEntity: z.boolean(),
})

export const accountingLedgerSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  legalEntityName: z.string().optional(),
  legalEntityCountry: z.string().optional(),
  code: z.string(),
  name: z.string(),
  baseCurrency: z.string(),
  status: z.string(),
  branchDimensionEnabled: z.boolean(),
  consolidationEnabled: z.boolean(),
  version: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  branches: z.array(ledgerBranchRowSchema).default([]),
  reconciliation: ledgerReconciliationSchema.optional(),
})

export const scopeValidationSchema = z.object({
  allowed: z.boolean(),
  crossEntityRejected: z.boolean(),
  ledgerMissing: z.boolean(),
  ledgerInactive: z.boolean(),
  branchDimensionMissing: z.boolean(),
  legalEntityId: z.string(),
  branchLegalEntityId: z.string(),
  ledgerId: z.string().optional(),
})

export type AccountingLedger = z.infer<typeof accountingLedgerSchema>
export type LedgerBranchRow = z.infer<typeof ledgerBranchRowSchema>
export type ScopeValidation = z.infer<typeof scopeValidationSchema>
