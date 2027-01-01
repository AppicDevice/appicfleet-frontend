import { z } from 'zod'
import { contractDetailSchema } from '@/features/contracts/schemas/contract.schema'

export const contractAiAssistantOcrPendingSchema = z.object({
  kind: z.enum(['identity', 'license']),
  detectedType: z.string().optional(),
  fullName: z.string().optional(),
  identityDocumentType: z.enum(['emirates_id', 'passport']).optional(),
  identityNumber: z.string().optional(),
  nationality: z.string().optional(),
  dateOfBirth: z.string().optional(),
  identityIssuedOn: z.string().optional(),
  identityExpiresOn: z.string().optional(),
  identityIssuePlace: z.string().optional(),
  licenseNumber: z.string().optional(),
  licenseIssuedOn: z.string().optional(),
  licenseExpiresOn: z.string().optional(),
})

const assistantTypeSchema = z.preprocess((value) => {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  return raw || undefined
}, z.enum(['b2c', 'b2b', 'draft_b2c', 'draft_b2b', 'lpo', 'borrow', 'old_contract', 'non_revenue']).optional())

export const contractAiAssistantDraftSchema = z.object({
  type: assistantTypeSchema,
  emirate: z
    .enum([
      'Abu Dhabi',
      'Ajman',
      'Dubai',
      'Fujairah',
      'Ras Al Khaimah',
      'Sharjah',
      'Umm Al Quwain',
    ])
    .optional()
    .catch(undefined),
  customerId: z.string().optional(),
  customerNumber: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  customerEmail: z.string().optional(),
  customerVerified: z.boolean().optional(),
  companyName: z.string().optional(),
  billingAddress: z.string().optional(),
  vatNumber: z.string().optional(),
  creditLimitAmount: z.string().optional(),
  vehicleId: z.string().optional(),
  vehiclePlate: z.string().optional(),
  vehicleName: z.string().optional(),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleYear: z.coerce.string().optional(),
  vehicleCategory: z.string().optional(),
  vehicleColor: z.string().optional(),
  vehicleTransmission: z.enum(['automatic', 'manual']).optional().catch(undefined),
  vehicleFuelType: z.enum(['petrol', 'diesel', 'hybrid', 'electric']).optional().catch(undefined),
  vehicleSeatingCapacity: z.coerce.string().optional(),
  vehicleVerified: z.boolean().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  timezone: z.string().optional(),
  dailyRate: z.string().optional(),
  rentalPeriod: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'custom']).optional().catch(undefined),
  vatMode: z.enum(['none', 'add', 'included']).optional().catch(undefined),
  discount: z.string().optional(),
  discountConfirmed: z.boolean().optional(),
  driverName: z.string().optional(),
  driverPhone: z.string().optional(),
  hirerActingAsDriver: z.boolean().optional(),
  driverConfirmed: z.boolean().optional(),
  licenseNumber: z.string().optional(),
  licenseIssuedOn: z.string().optional(),
  licenseExpiresOn: z.string().optional(),
  notes: z.string().optional(),
  createNewCustomer: z.boolean().optional(),
  createNewVehicle: z.boolean().optional(),
  identityDocumentType: z.enum(['emirates_id', 'passport']).optional(),
  identityNumber: z.string().optional(),
  nationality: z.string().optional(),
  dateOfBirth: z.string().optional(),
  identityIssuedOn: z.string().optional(),
  identityExpiresOn: z.string().optional(),
  identityIssuePlace: z.string().optional(),
  ocrPending: contractAiAssistantOcrPendingSchema.optional(),
  ocrConfirmed: z.boolean().optional(),
  wantAddons: z.boolean().optional(),
  addonsConfirmed: z.boolean().optional(),
  selectedAddons: z
    .array(
      z.object({
        code: z.string(),
        name: z.string(),
        fee: z.string().optional(),
        qty: z.string().optional(),
      }),
    )
    .optional(),
  advanceMethod: z.string().optional(),
  advanceType: z.enum(['full', 'custom', 'none']).optional(),
  advanceAmount: z.string().optional(),
  depositMethod: z.string().optional(),
  depositAmount: z.string().optional(),
  paymentConfirmed: z.boolean().optional(),
  staffDriverEmployeeId: z.string().optional(),
  staffDriverName: z.string().optional(),
})
export type ContractAiAssistantDraft = z.infer<typeof contractAiAssistantDraftSchema>

export const contractAiAssistantSuggestionSchema = z.object({
  id: z.string(),
  label: z.string(),
})

export const contractAiAssistantAddonSuggestionSchema = z.object({
  id: z.string(),
  label: z.string(),
  fee: z.string().optional(),
  category: z.string().optional(),
})

export const contractAiAssistantPricingSchema = z.object({
  rentalDays: z.number(),
  rentalUnits: z.number(),
  rentalAmount: z.string(),
  extrasTotal: z.string(),
  discount: z.string(),
  netAmount: z.string(),
  vatAmount: z.string(),
  grandTotal: z.string(),
  billingFrequency: z.string(),
})

export const contractAiAssistantCustomerVerificationSchema = z.object({
  id: z.string(),
  customerNumber: z.string().optional(),
  displayName: z.string(),
  phone: z.string().nullish(),
  email: z.string().nullish(),
  billingAddress: z.string().nullish(),
  vatNumber: z.string().nullish(),
  creditLimitAmount: z.string().nullish(),
  companyName: z.string().nullish(),
  type: z.string(),
  status: z.string(),
  blacklisted: z.boolean(),
})

export const contractAiAssistantTurnResultSchema = z.object({
  reply: z.string(),
  draft: contractAiAssistantDraftSchema,
  missingFields: z.array(z.string()),
  readyToCreate: z.boolean(),
  pricing: contractAiAssistantPricingSchema.nullable().optional(),
  customerVerification: contractAiAssistantCustomerVerificationSchema.nullable().optional(),
  suggestions: z.object({
    customers: z.array(contractAiAssistantSuggestionSchema),
    vehicles: z.array(contractAiAssistantSuggestionSchema),
    addons: z.array(contractAiAssistantAddonSuggestionSchema).optional().default([]),
    drivers: z.array(contractAiAssistantSuggestionSchema).optional().default([]),
  }),
  lookup: z
    .object({
      status: z.enum(['ok', 'empty', 'multiple', 'invalid', 'forbidden', 'error', 'timeout']),
      message: z.string().optional(),
      retryable: z.boolean(),
    })
    .optional(),
  checklist: z
    .array(
      z.object({
        key: z.string(),
        complete: z.boolean(),
      }),
    )
    .optional(),
})
export type ContractAiAssistantTurnResult = z.infer<typeof contractAiAssistantTurnResultSchema>

export const contractAiAssistantStatusSchema = z.object({
  configured: z.boolean(),
  model: z.string().nullish(),
})
export type ContractAiAssistantStatus = z.infer<typeof contractAiAssistantStatusSchema>

export const contractAiAssistantCreatedSchema = contractDetailSchema
