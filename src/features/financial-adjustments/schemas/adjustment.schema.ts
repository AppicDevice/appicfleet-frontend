import { z } from 'zod'

const money = z.string()
const iso = z.string()

export const adjustmentSchema = z.object({
  id: z.string(),
  adjustmentNumber: z.string().optional(),
  adjustmentType: z.string(),
  adjustmentDirection: z.string().optional(),
  sourceModule: z.string().optional(),
  sourceType: z.string().optional(),
  sourceId: z.string().optional(),
  originalDocumentId: z.string().optional(),
  originalDocumentNumber: z.string().optional(),
  issuedDocumentType: z.string().optional(),
  issuedDocumentId: z.string().optional(),
  issuedDocumentNumber: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().optional(),
  contractId: z.string().optional(),
  vehicleId: z.string().optional(),
  currency: z.string(),
  reasonCode: z.string().optional(),
  description: z.string(),
  subtotal: money,
  vatAmount: money,
  totalAmount: money,
  allocatedAmount: money,
  remainingAmount: money.default('0.00'),
  status: z.string(),
  approvalStatus: z.string().optional(),
  postingStatus: z.string().optional(),
  aspStatus: z.string().optional(),
  allocationStatus: z.string().optional(),
  accountingJournalId: z.string().optional(),
  refundId: z.string().optional(),
  createdAt: iso,
})

export const adjustmentDetailSchema = adjustmentSchema.extend({
  lines: z
    .array(
      z.object({
        id: z.string(),
        originalInvoiceLineId: z.string().optional(),
        description: z.string(),
        quantity: z.number(),
        unitPrice: money,
        originalLineAmount: money.optional(),
        previouslyCreditedAmount: money.optional(),
        currentCreditAmount: money.optional(),
        taxableAmount: money,
        vatRate: money,
        vatAmount: money,
        totalAmount: money,
      }),
    )
    .default([]),
  approvals: z
    .array(
      z.object({
        id: z.string(),
        approvalLevel: z.number(),
        approvalStatus: z.string(),
        action: z.string().optional(),
        comments: z.string().optional(),
        createdAt: iso.optional(),
      }),
    )
    .default([]),
  allocations: z
    .array(
      z.object({
        id: z.string(),
        targetDocumentType: z.string(),
        targetDocumentId: z.string(),
        targetDocumentNumber: z.string().optional(),
        allocatedAmount: money,
        allocationDate: iso.optional(),
      }),
    )
    .default([]),
  customerCredit: z
    .object({
      availableAmount: money,
      reservedAmount: money,
    })
    .optional(),
})

export const dashboardSchema = z.object({
  stats: z.object({
    totalCreditNotes: z.number(),
    totalDebitNotes: z.number(),
    pending: z.number(),
    approved: z.number(),
    issued: z.number(),
    rejected: z.number(),
    totalCreditAmount: money,
    totalDebitAmount: money,
  }),
  recent: z.array(adjustmentSchema),
})

export const eligibleInvoiceSchema = z.object({
  id: z.string(),
  documentNumber: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  currency: z.string(),
  totalAmount: money,
  paidAmount: money.optional(),
  creditedAmount: money.optional(),
  outstandingAmount: money.optional(),
  remainingCreditable: money,
})

export const eligibleLinesSchema = z.object({
  invoice: z.object({
    id: z.string(),
    documentNumber: z.string().optional(),
    customerId: z.string(),
    customerName: z.string().optional(),
    currency: z.string(),
    remainingCreditable: money,
    totalAmount: money.optional(),
    paidAmount: money.optional(),
    outstandingAmount: money.optional(),
    creditedAmount: money.optional(),
  }),
  lines: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      originalAmount: money,
      previouslyCreditedAmount: money,
      remainingCreditableAmount: money,
      taxRatePercent: money,
      taxTreatment: z.string().optional(),
      taxableAmount: money.optional(),
      taxAmount: money.optional(),
    }),
  ),
})

export type Adjustment = z.infer<typeof adjustmentSchema>
export type AdjustmentDetail = z.infer<typeof adjustmentDetailSchema>
export type AdjustmentDashboard = z.infer<typeof dashboardSchema>
export type EligibleInvoice = z.infer<typeof eligibleInvoiceSchema>
export type EligibleLines = z.infer<typeof eligibleLinesSchema>
