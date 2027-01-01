import { z } from 'zod'
import type { CustomerCreatePayload } from '@/features/customers/schemas/customer.schema'
import type { PageQuery } from '@/types/pagination'

export const contractTypes = [
  'b2c',
  'b2b',
  'lpo',
  'borrow',
  'old_contract',
  'draft_b2c',
  'draft_b2b',
  'non_revenue',
] as const
export const contractStatuses = [
  'draft',
  'pending_approval',
  'approved',
  'reserved',
  'active',
  'suspended',
  'completed',
  'cancelled',
  'terminated',
] as const

const chargeSchema = z.object({
  id: z.string(),
  kind: z.string(),
  sourceId: z.string(),
  supersededBy: z.string().optional(),
  currency: z.string(),
  unitAmount: z.string(),
  quantityDays: z.number(),
  totalAmount: z.string(),
  taxAmount: z.string().optional(),
  rateType: z.string(),
  periodStart: z.string().optional(),
  periodEnd: z.string().optional(),
  billingStatus: z.string().optional(),
})

export const contractClosureSchema = z.object({
  operationalStatus: z.string(),
  financialStatus: z.string(),
  depositStatus: z.string(),
  readinessStatus: z.string(),
  operationalClosedAt: z.string().optional(),
  financialSettledAt: z.string().optional(),
  depositClosedAt: z.string().optional(),
  readinessReadyAt: z.string().optional(),
  allClosed: z.boolean().optional(),
})
export type ContractClosure = z.infer<typeof contractClosureSchema>

export const contractSettlementSchema = z.object({
  id: z.string(),
  statementNumber: z.string(),
  kind: z.string(),
  status: z.string(),
  currency: z.string(),
  lines: z.array(
    z.object({
      description: z.string(),
      amount: z.string(),
      sourceKind: z.string().optional(),
      sourceId: z.string().optional(),
    }),
  ),
  totalAmount: z.string(),
  isTaxInvoice: z.boolean(),
  disclaimer: z.string(),
  snapshot: z
    .object({
      customerName: z.string().optional(),
      customerPhone: z.string().optional(),
      contractNumber: z.string().optional(),
      vehiclePlate: z.string().optional(),
      vehicleName: z.string().optional(),
      originalRentalAmount: z.string().optional(),
      extensionAmount: z.string().optional(),
      additionalCharges: z.string().optional(),
      discountAmount: z.string().optional(),
      vatAmount: z.string().optional(),
      totalInvoiceAmount: z.string().optional(),
      paymentsReceived: z.string().optional(),
      creditedAmount: z.string().optional(),
      refunds: z.string().optional(),
      outstandingBalance: z.string().optional(),
      invoices: z
        .array(
          z.object({
            id: z.string(),
            documentNumber: z.string(),
            totalAmount: z.string(),
            taxAmount: z.string(),
            discountTotal: z.string(),
            paidAmount: z.string(),
            creditedAmount: z.string().optional(),
            outstandingAmount: z.string(),
          }),
        )
        .optional(),
      payments: z
        .array(
          z.object({
            id: z.string(),
            paymentNumber: z.string(),
            invoiceNumber: z.string(),
            amount: z.string(),
            paymentDate: z.string(),
            method: z.string(),
          }),
        )
        .optional(),
      refundsList: z
        .array(
          z.object({
            id: z.string(),
            documentNumber: z.string(),
            amount: z.string(),
            sourceKind: z.string(),
            status: z.string(),
          }),
        )
        .optional(),
      source: z.string().optional(),
    })
    .optional(),
  issuedAt: z.string().optional(),
  createdAt: z.string(),
})
export type ContractSettlement = z.infer<typeof contractSettlementSchema>

export const contractSchema = z.object({
  id: z.string(),
  contractNumber: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  type: z.string(),
  status: z.string(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  customerType: z.string().optional(),
  companyName: z.string().optional(),
  bookingId: z.string().optional(),
  currentVehicleId: z.string().optional(),
  currentPlate: z.string().optional(),
  vehicleName: z.string().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  timezone: z.string().optional(),
  originalEndsAt: z.string().optional(),
  driverName: z.string().optional(),
  authorizedContactName: z.string().optional(),
  additionalDriverCustomerId: z.string().optional(),
  staffDriverEmployeeId: z.string().optional(),
  lenderName: z.string().optional(),
  borrowCost: z.string().optional(),
  notes: z.string().optional(),
  /** Extra form fields (see ContractDetails in contractFormState.ts). */
  details: z.record(z.string(), z.unknown()).optional(),
  acceptedTermsVersionId: z.string().optional(),
  closure: contractClosureSchema.optional(),
  deletedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Contract = z.infer<typeof contractSchema>

export const contractStatsSchema = z.object({
  total: z.number(),
  active: z.number(),
  inactive: z.number().default(0),
  inactiveToday: z.number().default(0),
  inactiveTomorrow: z.number().default(0),
  inactiveUpcoming: z.number().default(0),
  b2c: z.number().optional(),
  b2b: z.number().optional(),
})
export type ContractStats = z.infer<typeof contractStatsSchema>

export const contractDocumentSchema = z.object({
  id: z.string(),
  documentType: z.string(),
  originalFilename: z.string(),
  byteSize: z.number(),
  mimeType: z.string(),
  createdAt: z.string(),
})
export type ContractDocument = z.infer<typeof contractDocumentSchema>

export const contractDamageSchema = z.object({
  id: z.string(),
  direction: z.string(),
  partType: z.string(),
  description: z.string(),
  originalFilename: z.string(),
  byteSize: z.number(),
  mimeType: z.string(),
  createdAt: z.string(),
})
export type ContractDamage = z.infer<typeof contractDamageSchema>

export const agreementHistorySchema = z.object({
  id: z.string(),
  reason: z.string(),
  originalFilename: z.string(),
  byteSize: z.number(),
  mimeType: z.string(),
  createdAt: z.string(),
})
export type AgreementHistoryEntry = z.infer<typeof agreementHistorySchema>

const assignmentSchema = z.object({
  id: z.string(),
  vehicleId: z.string(),
  vehiclePlate: z.string().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  closedAt: z.string().optional(),
  status: z.string(),
  assignmentType: z.string().optional(),
  sourceAssignmentId: z.string().optional(),
  reason: z.string(),
  kmOut: z.number().optional(),
  kmIn: z.number().optional(),
  fuelOut: z.number().optional(),
  fuelIn: z.number().optional(),
  damageNotes: z.string().optional(),
  inspectionNotes: z.string().optional(),
  condition: z.string().optional(),
  handoverAt: z.string().optional(),
  returnAt: z.string().optional(),
  dailyRate: z.string().optional(),
  rateAmount: z.string().optional(),
  ratePeriod: z.string().optional(),
  rentalPeriod: z.string().optional(),
  rentalAmount: z.string().optional(),
  currency: z.string().optional(),
  replacementId: z.string().optional(),
})

export const contractFinancialsSchema = z.object({
  originalContractAmount: z.string(),
  originalVatAmount: z.string(),
  additionalRentalCharges: z.string(),
  replacementRentalAdjustments: z.string(),
  extensionRentalCharges: z.string(),
  creditNotes: z.string(),
  debitNotes: z.string(),
  postedInvoiceTotals: z.string(),
  pendingAdjustments: z.string(),
  outstandingBalance: z.string(),
  contractNet: z.string(),
  contractVat: z.string(),
  contractGrandTotal: z.string(),
  paidAmount: z.string(),
  draftInvoiceTotals: z.string().optional(),
  draftCreditNotes: z.string().optional(),
  draftDebitNotes: z.string().optional(),
  pendingChargeTotals: z.string().optional(),
  originalRentalRewritten: z.boolean().optional(),
  correctionPlan: z.array(z.string()).optional(),
  reconciliation: z
    .object({
      totalInvoiced: z.string(),
      outstandingBalance: z.string(),
      paymentsReceived: z.string(),
      postedCreditNotes: z.string(),
      postedDebitNotes: z.string(),
      journalsBalanced: z.boolean(),
      invoicesMatchJournals: z.boolean(),
      outstandingMatchesPosted: z.boolean(),
      mismatches: z.array(
        z.object({
          code: z.string(),
          documentId: z.string().optional(),
          documentNumber: z.string().optional(),
          expected: z.string(),
          actual: z.string(),
        }),
      ),
      historicalInvoicesUnchanged: z.literal(true),
    })
    .optional(),
})
export type ContractFinancials = z.infer<typeof contractFinancialsSchema>

export const contractDetailSchema = contractSchema.extend({
  financials: contractFinancialsSchema.optional(),
  replacementPricing: z
    .object({
      obligationNet: z.string(),
      originalUnitRate: z.string(),
      currentUnitRate: z.string(),
      originalEndsAt: z.string().optional(),
      segments: z.array(
        z.object({
          startsAt: z.string(),
          endsAt: z.string(),
          unitRate: z.string(),
          rentalPeriod: z.string().optional(),
          agreedAmount: z.string().optional(),
          source: z.string().optional(),
        }),
      ),
    })
    .optional(),
  documents: z.array(contractDocumentSchema).default([]),
  damages: z.array(contractDamageSchema).default([]),
  agreementHistory: z.array(agreementHistorySchema).default([]),
  settlements: z.array(contractSettlementSchema).default([]),
  assignments: z.array(assignmentSchema),
  charges: z.array(chargeSchema),
  billableCharges: z.array(chargeSchema),
  terms: z.array(z.object({
    id: z.string(),
    version: z.number(),
    content: z.string(),
    status: z.string(),
    createdAt: z.string().optional(),
  })),
  signatures: z.array(z.object({
    id: z.string(),
    termsVersionId: z.string(),
    signerName: z.string(),
    status: z.string(),
    provider: z.string(),
    signedAt: z.string().optional(),
  })),
  extensions: z.array(z.object({
    id: z.string(),
    extensionReference: z.string().optional(),
    previousEndsAt: z.string().optional(),
    newEndsAt: z.string().optional(),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    totalAmount: z.string(),
    currency: z.string(),
    quantityDays: z.number(),
    unitAmount: z.string().optional(),
    rentalPeriod: z.string().optional(),
    pricingPolicy: z.string().optional(),
    discountAmount: z.string().optional(),
    netAmount: z.string().optional(),
    vatCode: z.string().optional(),
    vatAmount: z.string().optional(),
    grossAmount: z.string().optional(),
    invoiceId: z.string().optional(),
    financialEventId: z.string().optional(),
  })),
  replacements: z.array(z.object({
    id: z.string(),
    previousPlate: z.string(),
    replacementPlate: z.string(),
    previousVehicleId: z.string(),
    replacementVehicleId: z.string(),
    reason: z.string(),
    status: z.string(),
    occurredAt: z.string().optional(),
    replacementKind: z.string().optional(),
    billingMethod: z.string().optional(),
    billingSnapshot: z.record(z.string(), z.unknown()).optional(),
    expectedReturnAt: z.string().optional(),
    restoredAt: z.string().optional(),
    previousVehicleStatus: z.string().optional(),
    previousMileageKm: z.number().optional(),
    previousFuelPercent: z.number().optional(),
    newMileageKm: z.number().optional(),
    newFuelPercent: z.number().optional(),
  })),
  amendments: z.array(z.object({
    id: z.string(),
    previousTotal: z.string(),
    newTotal: z.string(),
    newUnitAmount: z.string(),
    currency: z.string(),
    reason: z.string(),
    effectiveAt: z.string().optional(),
  })),
  handover: z.object({
    occurredAt: z.string().optional(),
    mileageKm: z.number(),
    fuelPercent: z.number(),
    condition: z.string(),
    notes: z.string().optional(),
    acknowledged: z.boolean(),
  }).optional(),
  vehicleReturn: z.object({
    occurredAt: z.string().optional(),
    mileageKm: z.number(),
    fuelPercent: z.number(),
    condition: z.string(),
    damageNotes: z.string().optional(),
    acknowledged: z.boolean(),
  }).optional(),
  currentMileageKm: z.number().optional(),
  currentFuelPercent: z.number().optional(),
  history: z.array(z.object({
    id: z.string(),
    fromStatus: z.string().optional(),
    toStatus: z.string(),
    reason: z.string().optional(),
    createdAt: z.string().optional(),
  })),
})
export type ContractDetail = z.infer<typeof contractDetailSchema>

export const contractClosureBundleSchema = z.object({
  closure: contractClosureSchema,
  settlements: z.array(contractSettlementSchema),
})
export type ContractClosureBundle = z.infer<typeof contractClosureBundleSchema>

export const quoteSchema = z.object({
  currency: z.string(),
  unitAmount: z.string(),
  quantityDays: z.number(),
  totalAmount: z.string(),
  rateType: z.string(),
  kind: z.string(),
}).nullable()

export type ContractListQuery = PageQuery & {
  status?: string
  type?: string
  branchId?: string
  organizationId?: string
  customerId?: string
  vehicleId?: string
  plate?: string
  deletedScope?: 'active' | 'trash'
  sort?: 'contractNumber' | 'startsAt' | 'endsAt' | 'createdAt' | 'status'
  order?: 'asc' | 'desc'
  activeOnly?: 'true' | 'false'
}

export type ContractStatsQuery = {
  organizationId?: string
  type?: string
  branchId?: string
  search?: string
}

export type ContractWriteBody = {
  organizationId?: string
  type?: string
  customerId?: string
  newCustomer?: CustomerCreatePayload
  vehicleId?: string
  startsAt?: string
  endsAt?: string
  terms?: string
  signerName?: string
  driverName?: string
  authorizedContactName?: string
  lenderName?: string
  borrowCost?: string
  notes?: string
  /** Emirate, customer ID data, pricing, payments, add-ons ... */
  details?: Record<string, unknown>
  /** Client create attempt. A failed submit rolls the contract back by this key. */
  createKey?: string
}