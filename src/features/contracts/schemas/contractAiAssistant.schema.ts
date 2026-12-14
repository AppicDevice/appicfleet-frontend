import { z } from 'zod'
import { contractDetailSchema } from '@/features/contracts/schemas/contract.schema'

export const contractAiAssistantDraftSchema = z.object({
  type: z
    .enum(['b2c', 'b2b', 'lpo', 'borrow', 'old_contract', 'draft_b2c', 'draft_b2b', 'non_revenue'])
    .optional(),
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
    .optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  customerEmail: z.string().optional(),
  vehicleId: z.string().optional(),
  vehiclePlate: z.string().optional(),
  vehicleName: z.string().optional(),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleYear: z.string().optional(),
  vehicleCategory: z.string().optional(),
  vehicleColor: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  dailyRate: z.string().optional(),
  rentalPeriod: z.enum(['daily', 'weekly', 'monthly']).optional(),
  vatMode: z.enum(['none', 'add', 'included']).optional(),
  driverName: z.string().optional(),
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

export const contractAiAssistantTurnResultSchema = z.object({
  reply: z.string(),
  draft: contractAiAssistantDraftSchema,
  missingFields: z.array(z.string()),
  readyToCreate: z.boolean(),
  suggestions: z.object({
    customers: z.array(contractAiAssistantSuggestionSchema),
    vehicles: z.array(contractAiAssistantSuggestionSchema),
    addons: z.array(contractAiAssistantAddonSuggestionSchema).optional().default([]),
  }),
})
export type ContractAiAssistantTurnResult = z.infer<typeof contractAiAssistantTurnResultSchema>

export const contractAiAssistantStatusSchema = z.object({
  configured: z.boolean(),
  model: z.string().nullish(),
})
export type ContractAiAssistantStatus = z.infer<typeof contractAiAssistantStatusSchema>

export const contractAiAssistantCreatedSchema = contractDetailSchema
