import { z } from 'zod'
import {
  businessCodeSchema,
  entityNameSchema,
  entityStatusSchema,
  entityStatuses,
} from '@/schemas/common.schema'
import type { PageQuery } from '@/types/pagination'

export const organizationPdfBrandingSchema = z.object({
  hasLetterheadImage: z.boolean().optional(),
  termsAndConditions: z.string().optional(),
})

export const organizationFormSchema = z.object({
  name: entityNameSchema,
  code: businessCodeSchema,
  status: entityStatusSchema,
  applyProratedRental: z.enum(['yes', 'no']),
  termsAndConditions: z.string().optional(),
})

export const organizationResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  status: z.string(),
  applyProratedRental: z.boolean().optional(),
  pdfBranding: organizationPdfBrandingSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
})

export type OrganizationFormValues = z.infer<typeof organizationFormSchema>
export type Organization = z.infer<typeof organizationResponseSchema>
export type OrganizationListQuery = PageQuery & { status?: (typeof entityStatuses)[number] }

export type OrganizationBrandingImageUpload = {
  filename: string
  mimeType: 'application/pdf'
  contentBase64: string
}

/** Body for PATCH. The code is immutable; status is only sent when the caller may change it. */
export type OrganizationUpdateBody = {
  name: string
  status?: (typeof entityStatuses)[number]
  applyProratedRental?: boolean
  pdfBranding?: {
    letterheadImage?: OrganizationBrandingImageUpload | null
    termsAndConditions?: string | null
  }
}

export type OrganizationCreateBody = {
  name: string
  code: string
  status: OrganizationFormValues['status']
  applyProratedRental?: boolean
  pdfBranding?: {
    letterheadImage?: OrganizationBrandingImageUpload | null
    termsAndConditions?: string | null
  }
}
