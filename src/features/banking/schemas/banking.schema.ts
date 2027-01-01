import { z } from 'zod'

const money = z.string()
const date = z.string()

export const bankAccountSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  name: z.string(),
  accountNumber: z.string(),
  bankName: z.string(),
  currency: z.string(),
  glAccountId: z.string(),
  glAccountCode: z.string().optional(),
  iban: z.string().optional(),
  swiftCode: z.string().optional(),
  openingBalance: money,
  bookBalance: money.optional(),
  glBalance: money.optional(),
  glAgrees: z.boolean().optional(),
  status: z.string(),
  notes: z.string().optional(),
  createdAt: date,
  updatedAt: date,
})
export type BankAccount = z.infer<typeof bankAccountSchema>

export const bankStatementSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  bankAccountId: z.string(),
  statementDate: date,
  periodStart: date,
  periodEnd: date,
  openingBalance: money,
  closingBalance: money,
  currency: z.string(),
  status: z.string(),
  externalReference: z.string().optional(),
  lineCount: z.number(),
  matchedCount: z.number(),
  createdAt: date,
})
export type BankStatement = z.infer<typeof bankStatementSchema>

export const bankStatementLineSchema = z.object({
  id: z.string(),
  lineDate: date,
  description: z.string(),
  amount: money,
  reference: z.string().optional(),
  counterparty: z.string().optional(),
  bankTransactionId: z.string().optional(),
  matchStatus: z.string(),
  ignoreReason: z.string().optional(),
  unmatchedBucket: z.string().optional(),
  sortOrder: z.number(),
})

export const bankStatementDetailSchema = bankStatementSchema.extend({
  unmatched: z
    .object({
      deposits: z.number(),
      withdrawals: z.number(),
      duplicates: z.number(),
      bankCharges: z.number(),
      timingDifferences: z.number(),
    })
    .optional(),
  lines: z.array(bankStatementLineSchema),
})
export type BankStatementDetail = z.infer<typeof bankStatementDetailSchema>

export const bankTransferSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  transferNumber: z.string(),
  fromBankAccountId: z.string(),
  toBankAccountId: z.string(),
  amount: money,
  currency: z.string(),
  transferDate: date,
  description: z.string().optional(),
  status: z.string(),
  createsRevenue: z.boolean(),
  journalId: z.string().optional(),
  createdAt: date,
})
export type BankTransfer = z.infer<typeof bankTransferSchema>

export const bankChequeSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  bankAccountId: z.string(),
  chequeNumber: z.string(),
  payee: z.string(),
  amount: money,
  currency: z.string(),
  issueDate: date,
  clearDate: date.optional(),
  status: z.string(),
  memo: z.string().optional(),
  createdAt: date,
})
export type BankCheque = z.infer<typeof bankChequeSchema>

export type BankingListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  organizationId?: string
  legalEntityId?: string
  branchId?: string
  bankAccountId?: string
}

export type CreateBankAccountBody = {
  organizationId?: string
  legalEntityId: string
  branchId: string
  name: string
  accountNumber?: string
  bankName: string
  currency: string
  glAccountId?: string
  iban?: string
  swiftCode?: string
  openingBalance?: string
}

export type ImportBankStatementBody = {
  organizationId?: string
  bankAccountId: string
  statementDate: string
  periodStart: string
  periodEnd: string
  openingBalance: string
  closingBalance: string
  externalReference?: string
  lines: Array<{
    lineDate: string
    description: string
    amount: string
    reference?: string
    counterparty?: string
    bankTransactionId?: string
  }>
}

export const bankTransactionSchema = z.object({
  id: z.string(),
  kind: z.string(),
  targetType: z.string(),
  date: date,
  amount: money,
  signedAmount: money,
  reference: z.string().optional(),
  counterparty: z.string().optional(),
  bankTransactionId: z.string().optional(),
  description: z.string(),
})
export type BankTransaction = z.infer<typeof bankTransactionSchema>

export type CreateBankChargeBody = {
  organizationId?: string
  bankAccountId: string
  amount: string
  chargeDate: string
  description: string
  reference?: string
}

export type CreateBankTransferBody = {
  organizationId?: string
  fromBankAccountId: string
  toBankAccountId: string
  amount: string
  transferDate: string
  description?: string
  idempotencyKey: string
}

export type CreateBankChequeBody = {
  organizationId?: string
  bankAccountId: string
  chequeNumber: string
  payee: string
  amount: string
  issueDate: string
  memo?: string
}
