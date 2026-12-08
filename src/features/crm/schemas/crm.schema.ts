import { z } from 'zod'
import type { PageQuery } from '@/types/pagination'

export const leadSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  leadNumber: z.string(),
  stage: z.string(),
  source: z.string(),
  contactName: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  companyName: z.string().optional(),
  customerId: z.string().optional(),
  ownerUserId: z.string().optional(),
  currency: z.string(),
  expectedValue: z.string().optional(),
  notes: z.string().optional(),
  lostReason: z.string().optional(),
  websiteReady: z.boolean(),
  externalReference: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Lead = z.infer<typeof leadSchema>

export const quoteLineSchema = z.object({
  description: z.string(),
  quantity: z.number(),
  unitAmount: z.string(),
  totalAmount: z.string(),
})

export const crmQuoteSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  leadId: z.string(),
  quoteNumber: z.string(),
  status: z.string(),
  currency: z.string(),
  lines: z.array(quoteLineSchema),
  totalAmount: z.string(),
  validUntil: z.string().optional(),
  notes: z.string().optional(),
  postsJournalOnAccept: z.boolean(),
  sentAt: z.string().optional(),
  acceptedAt: z.string().optional(),
  acceptedBy: z.string().optional(),
  rejectedAt: z.string().optional(),
  rejectionReason: z.string().optional(),
  bookingId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type CrmQuote = z.infer<typeof crmQuoteSchema>

export const followupSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  leadId: z.string(),
  status: z.string(),
  dueAt: z.string(),
  notes: z.string(),
  assignedUserId: z.string().optional(),
  completedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Followup = z.infer<typeof followupSchema>

export const commissionSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  leadId: z.string(),
  quoteId: z.string().optional(),
  ownerUserId: z.string(),
  currency: z.string(),
  amount: z.string(),
  status: z.string(),
  notes: z.string().optional(),
  isJournalEntry: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const leadDetailSchema = leadSchema.extend({
  quotes: z.array(crmQuoteSchema).default([]),
  followups: z.array(followupSchema).default([]),
  commissions: z.array(commissionSchema).default([]),
})
export type LeadDetail = z.infer<typeof leadDetailSchema>

export const salesTargetSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  periodKey: z.string(),
  ownerUserId: z.string(),
  currency: z.string(),
  targetAmount: z.string(),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type SalesTarget = z.infer<typeof salesTargetSchema>

export type LeadListQuery = PageQuery & {
  stage?: string
  source?: string
  branchId?: string
  organizationId?: string
  sort?: 'leadNumber' | 'createdAt' | 'stage' | 'contactName' | 'expectedValue'
  order?: 'asc' | 'desc'
}

export type LeadWriteBody = {
  organizationId?: string
  branchId: string
  legalEntityId?: string
  source?: string
  contactName: string
  email?: string
  phone?: string
  companyName?: string
  customerId?: string
  ownerUserId?: string
  currency?: string
  expectedValue?: string
  notes?: string
  websiteReady?: boolean
  externalReference?: string
}

export type QuoteWriteBody = {
  currency?: string
  lines: Array<{ description: string; quantity: number; unitAmount: string }>
  validUntil?: string
  notes?: string
}
