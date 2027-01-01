import { z } from 'zod'

const money = z.string()
const iso = z.string()

export const accountSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string().optional(),
  code: z.string(),
  name: z.string(),
  accountType: z.string(),
  normalBalance: z.string(),
  parentAccountId: z.string().optional(),
  description: z.string().optional(),
  isSystem: z.boolean().optional(),
  systemRole: z.string().optional(),
  isPostable: z.boolean().optional(),
  status: z.string().optional(),
  isActive: z.boolean(),
  version: z.number().optional(),
  childCount: z.number().optional(),
  canPost: z.boolean().optional(),
  isProtected: z.boolean().optional(),
  createdAt: iso,
  updatedAt: iso,
})
export type Account = z.infer<typeof accountSchema>

export const journalLineSchema = z.object({
  id: z.string().optional(),
  lineNumber: z.number().optional(),
  accountId: z.string(),
  accountCode: z.string().optional(),
  accountName: z.string().optional(),
  debit: money,
  credit: money,
  description: z.string().optional(),
  customerId: z.string().optional(),
  vendorId: z.string().optional(),
  invoiceId: z.string().optional(),
  paymentId: z.string().optional(),
})

export const journalSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  journalNumber: z.string().optional(),
  journalType: z.string(),
  accountingDate: iso,
  postingDate: iso.optional(),
  description: z.string(),
  reference: z.string().optional(),
  sourceModule: z.string(),
  sourceType: z.string().optional(),
  sourceId: z.string().optional(),
  sourceIdempotencyKey: z.string().optional(),
  createdBy: z.string().optional(),
  postedBy: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  status: z.string(),
  currency: z.string(),
  totalDebit: money,
  totalCredit: money,
  reversedJournalId: z.string().optional(),
  reversalOfJournalId: z.string().optional(),
  requiresApproval: z.boolean().optional(),
  approvalId: z.string().optional(),
  approvedAt: iso.optional(),
  approvedBy: z.string().optional(),
  rejectionReason: z.string().optional(),
  createdAt: iso,
  updatedAt: iso,
})
export type Journal = z.infer<typeof journalSchema>

export const journalDetailSchema = journalSchema.extend({
  lines: z.array(journalLineSchema).optional(),
  history: z
    .array(
      z.object({
        id: z.string(),
        fromStatus: z.string().optional(),
        toStatus: z.string(),
        reason: z.string().optional(),
        createdAt: iso.optional(),
      }),
    )
    .optional(),
})
export type JournalDetail = z.infer<typeof journalDetailSchema>

export const fiscalPeriodSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  fiscalYearId: z.string(),
  name: z.string(),
  periodNumber: z.number(),
  startDate: iso,
  endDate: iso,
  status: z.string(),
  closeReason: z.string().optional(),
  reopenReason: z.string().optional(),
  createdAt: iso.optional(),
})
export type FiscalPeriod = z.infer<typeof fiscalPeriodSchema>

export const fiscalYearSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  name: z.string(),
  startDate: iso,
  endDate: iso,
  status: z.string(),
  createdAt: iso.optional(),
})
export type FiscalYear = z.infer<typeof fiscalYearSchema>

export const overviewSchema = z.object({
  currentPeriod: z
    .object({
      id: z.string(),
      name: z.string(),
      status: z.string(),
      startDate: iso,
      endDate: iso,
    })
    .nullable(),
  recentJournals: z.array(
    z.object({
      id: z.string(),
      journalNumber: z.string().optional(),
      description: z.string(),
      status: z.string(),
      totalDebit: money,
      totalCredit: money,
      accountingDate: iso,
    }),
  ),
  periodPostedDebit: money,
  periodPostedCredit: money,
  openPeriodCount: z.number(),
  closedPeriodCount: z.number(),
})

export const trialBalanceSchema = z.object({
  fiscalPeriodId: z.string().optional(),
  periodName: z.string().optional(),
  rows: z.array(
    z.object({
      accountId: z.string().optional(),
      accountCode: z.string(),
      accountName: z.string(),
      debitBalance: money,
      creditBalance: money,
    }),
  ),
  totalDebit: money,
  totalCredit: money,
  difference: money,
  balanced: z.boolean(),
})
export type TrialBalance = z.infer<typeof trialBalanceSchema>

export const ledgerReportSchema = z.object({
  account: z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    normalBalance: z.string().optional(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      accountingDate: iso.optional(),
      journalId: z.string().optional(),
      journalNumber: z.string().optional(),
      reference: z.string().optional(),
      description: z.string().optional(),
      debit: money,
      credit: money,
      runningBalance: money,
    }),
  ),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
})
export type LedgerReport = z.infer<typeof ledgerReportSchema>

export type JournalWriteBody = {
  legalEntityId: string
  branchId: string
  journalType: string
  accountingDate: string
  description: string
  reference?: string
  lines: Array<{ accountId: string; debit?: string; credit?: string; description?: string }>
}

export type ListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  accountType?: string
  journalType?: string
  legalEntityId?: string
  organizationId?: string
  fiscalPeriodId?: string
  accountId?: string
  isPostable?: string
  isActive?: string
  includeHistory?: string
  asOf?: string
  sort?: string
  order?: 'asc' | 'desc'
  from?: string
  to?: string
  customerId?: string
  branchId?: string
  sourceType?: string
}
