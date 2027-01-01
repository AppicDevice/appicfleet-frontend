import { z } from 'zod'

const money = z.union([z.string(), z.number()]).transform((value) => String(value))
const iso = z.string()

export const invoiceSchema = z.object({
  id: z.string(),
  documentNumber: z.string().optional(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  customerId: z.string(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  customerTrn: z.string().optional(),
  contractId: z.string().optional(),
  contractNumber: z.string().optional(),
  vehiclePlate: z.string().optional(),
  vehicleName: z.string().optional(),
  rentalStartsAt: iso.optional(),
  rentalEndsAt: iso.optional(),
  rentalDays: z.coerce.number().optional().nullable(),
  finesTotal: money.optional().nullable(),
  source: z.string().optional(),
  kind: z.string().optional(),
  currency: z.string(),
  documentDate: iso,
  dueDate: iso,
  status: z.string(),
  collectionStatus: z.string().optional(),
  paymentStatus: z.string().optional(),
  subtotal: money,
  discountTotal: money,
  taxableAmount: money,
  taxAmount: money,
  totalAmount: money,
  paidAmount: money,
  creditedAmount: money.optional(),
  outstandingAmount: money,
  notes: z.string().optional(),
  postedAt: iso.optional(),
  accountingJournalId: z.string().optional(),
  createdAt: iso,
  updatedAt: iso,
})

export const invoiceLineSchema = z.object({
  id: z.string(),
  description: z.string(),
  quantity: z.coerce.number(),
  unitPrice: money,
  discountAmount: money,
  taxRatePercent: money,
  taxCode: z.string().optional(),
  taxCodeId: z.string().optional(),
  taxCodeName: z.string().optional(),
  taxDescription: z.string().optional(),
  taxTreatment: z.string().optional(),
  taxCategory: z.string().optional(),
  taxRuleVersion: z.string().optional(),
  pricingMode: z.string().optional(),
  lineSubtotal: money,
  taxableAmount: money,
  taxAmount: money,
  lineTotal: money,
  sourceType: z.string().optional(),
  sourceId: z.string().optional(),
  sortOrder: z.coerce.number(),
})

export const taxSummaryRowSchema = z.object({
  taxCode: z.string(),
  taxRatePercent: money,
  taxTreatment: z.string().optional(),
  taxableAmount: money,
  taxAmount: money,
})

export const invoicePdfHistorySchema = z.object({
  id: z.string(),
  reason: z.string(),
  originalFilename: z.string(),
  byteSize: z.number(),
  mimeType: z.string(),
  createdAt: iso,
})

export type InvoicePdfHistoryEntry = z.infer<typeof invoicePdfHistorySchema>

export const invoiceDetailSchema = invoiceSchema.extend({
  lines: z.array(invoiceLineSchema).default([]),
  taxSummary: z.array(taxSummaryRowSchema).default([]),
  allocations: z
    .array(z.object({ id: z.string(), paymentId: z.string(), amount: money, createdAt: iso.optional() }))
    .default([]),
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
    .default([]),
  pdfHistory: z.array(invoicePdfHistorySchema).default([]),
})

const optionalText = z.string().nullish()
const optionalIso = iso.nullish()

export const paymentSchema = z.object({
  id: z.string(),
  paymentNumber: optionalText,
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  customerId: z.string(),
  customerName: optionalText,
  currency: z.string(),
  amount: money,
  allocatedAmount: money,
  unallocatedAmount: money,
  method: z.string(),
  paymentDate: iso,
  status: z.string(),
  externalReference: optionalText,
  notes: optionalText,
  completedAt: optionalIso,
  accountingJournalId: optionalText,
  createdAt: iso,
  updatedAt: iso,
})

export const paymentDetailSchema = paymentSchema.extend({
  allocations: z
    .array(
      z.object({
        id: z.string(),
        invoiceId: z.string(),
        invoiceNumber: z.string().optional(),
        amount: money,
        createdAt: iso.optional(),
      }),
    )
    .default([]),
  receipt: z
    .object({
      id: z.string(),
      receiptNumber: z.string(),
      amount: money,
      status: z.string(),
    })
    .nullable()
    .optional(),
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
    .default([]),
})

export const receiptSchema = z.object({
  id: z.string(),
  receiptNumber: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  paymentId: z.string(),
  customerId: z.string(),
  customerName: z.string().optional(),
  currency: z.string(),
  amount: money,
  method: z.string(),
  issuedAt: iso,
  status: z.string(),
  notes: z.string().optional(),
  createdAt: iso,
  updatedAt: iso,
  paymentNumber: z.string().optional(),
  paymentDate: iso.optional(),
  paymentStatus: z.string().optional(),
  allocatedAmount: money.optional(),
  unallocatedAmount: money.optional(),
  remainingBalance: money.optional(),
  externalReference: z.string().optional(),
  allocations: z
    .array(
      z.object({
        id: z.string(),
        invoiceId: z.string(),
        invoiceNumber: z.string().optional(),
        amount: money,
        remainingBalance: money.optional(),
        createdAt: iso.optional(),
      }),
    )
    .default([]),
})

export const noteSchema = z.object({
  id: z.string(),
  documentNumber: z.string().optional(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  customerId: z.string(),
  customerName: z.string().optional(),
  invoiceId: z.string().optional(),
  contractId: z.string().optional(),
  currency: z.string(),
  documentDate: iso,
  reason: z.string(),
  status: z.string(),
  subtotal: money,
  discountTotal: money,
  taxableAmount: money,
  taxAmount: money,
  totalAmount: money,
  notes: z.string().optional(),
  postedAt: iso.optional(),
  accountingJournalId: z.string().optional(),
  createdAt: iso,
  updatedAt: iso,
})

export const noteDetailSchema = noteSchema.extend({
  lines: z.array(invoiceLineSchema).default([]),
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
    .default([]),
})

export const depositSchema = z.object({
  id: z.string(),
  depositNumber: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  customerId: z.string(),
  customerName: z.string().optional(),
  contractId: z.string(),
  currency: z.string(),
  amount: money,
  appliedAmount: money,
  releasedAmount: money,
  remainingAmount: money,
  refundableAmount: money.optional(),
  deductions: money.optional(),
  refundAmount: money.optional(),
  outstandingLiability: money.optional(),
  contractNumber: z.string().optional(),
  status: z.string(),
  liabilityKind: z.string().optional().default('security'),
  paymentId: z.string().optional(),
  heldAt: iso,
  releasedAt: iso.optional(),
  notes: z.string().optional(),
  accountingJournalId: z.string().optional(),
  createdAt: iso,
  updatedAt: iso,
})

export const depositDetailSchema = depositSchema.extend({
  events: z
    .array(
      z.object({
        id: z.string(),
        kind: z.string(),
        amount: money,
        invoiceId: z.string().optional(),
        reason: z.string().optional(),
        createdAt: iso.optional(),
      }),
    )
    .default([]),
})

export const invoiceStatsSchema = z.object({
  total: z.number(),
  draft: z.number(),
  posted: z.number(),
  overdue: z.number(),
})

export type Invoice = z.infer<typeof invoiceSchema>
export type InvoiceDetail = z.infer<typeof invoiceDetailSchema>
export type InvoiceStats = z.infer<typeof invoiceStatsSchema>
export type Payment = z.infer<typeof paymentSchema>
export type PaymentDetail = z.infer<typeof paymentDetailSchema>
export type Receipt = z.infer<typeof receiptSchema>
export type CreditNote = z.infer<typeof noteSchema>
export type DebitNote = z.infer<typeof noteSchema>
export type NoteDetail = z.infer<typeof noteDetailSchema>
export type Deposit = z.infer<typeof depositSchema>
export type DepositDetail = z.infer<typeof depositDetailSchema>

export type InvoiceListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  paymentStatus?: string
  branchId?: string
  customerId?: string
  contractId?: string
  organizationId?: string
  sort?: string
  order?: 'asc' | 'desc'
}

export type PaymentListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  method?: string
  branchId?: string
  customerId?: string
  invoiceId?: string
  organizationId?: string
  sort?: string
  order?: 'asc' | 'desc'
}

export type DepositListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  branchId?: string
  customerId?: string
  contractId?: string
  sort?: string
  order?: 'asc' | 'desc'
}

export type InvoiceWriteBody = {
  customerId: string
  contractId?: string
  currency?: string
  documentDate: string
  dueDate: string
  notes?: string
  lines: Array<{
    description: string
    quantity: number
    unitPrice: string
    discountAmount?: string
    taxRatePercent?: string
  }>
  chargeIds?: string[]
  kind?: string
}

export type PaymentWriteBody = {
  organizationId?: string
  customerId: string
  currency?: string
  amount: string
  method: string
  paymentDate: string
  externalReference?: string
  notes?: string
  idempotencyKey: string
  treatAsCredit?: boolean
  allocations?: Array<{ invoiceId: string; amount: string }>
}
