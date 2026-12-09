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
  iban: z.string().optional(),
  swiftCode: z.string().optional(),
  openingBalance: money,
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
  matchStatus: z.string(),
  sortOrder: z.number(),
})

export const bankStatementDetailSchema = bankStatementSchema.extend({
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
  accountNumber: string
  bankName: string
  currency: string
  glAccountId: string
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
  }>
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
