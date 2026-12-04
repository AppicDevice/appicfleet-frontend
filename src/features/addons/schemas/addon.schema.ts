import { z } from 'zod'
import { businessCodeSchema, entityNameSchema, entityStatusSchema, type EntityStatus } from '@/schemas/common.schema'
import type { PageQuery } from '@/types/pagination'

export const addonCategories = ['extra', 'protection'] as const
export const addonChargeTypes = ['none', 'fixed', 'per_unit', 'address_fee'] as const

export const addonFormSchema = z.object({
  organizationId: z.string(),
  code: businessCodeSchema,
  name: entityNameSchema,
  nameAr: z.string().trim().max(120, 'validation.tooLong'),
  category: z.enum(addonCategories),
  chargeType: z.enum(addonChargeTypes),
  includesProtection: z.boolean(),
  defaultFee: z.string().trim(),
  showOnContract: z.boolean(),
  sortOrder: z.string().trim(),
  status: entityStatusSchema,
})

export const addonResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  code: z.string(),
  name: z.string(),
  nameAr: z.string().optional(),
  category: z.enum(addonCategories),
  chargeType: z.enum(addonChargeTypes),
  includesProtection: z.boolean(),
  defaultFee: z.number().optional(),
  showOnContract: z.boolean(),
  sortOrder: z.number(),
  isSystem: z.boolean(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
})

export type AddonFormValues = z.infer<typeof addonFormSchema>
export type Addon = z.infer<typeof addonResponseSchema>
export type AddonListQuery = PageQuery & {
  organizationId?: string
  status?: EntityStatus
  category?: (typeof addonCategories)[number]
  showOnContract?: boolean
}

export type AddonCreateBody = {
  organizationId?: string
  code: string
  name: string
  nameAr?: string
  category: (typeof addonCategories)[number]
  chargeType?: (typeof addonChargeTypes)[number]
  includesProtection?: boolean
  defaultFee?: number
  showOnContract?: boolean
  sortOrder?: number
  status?: EntityStatus
}

export type AddonUpdateBody = {
  name?: string
  nameAr?: string | null
  category?: (typeof addonCategories)[number]
  chargeType?: (typeof addonChargeTypes)[number]
  includesProtection?: boolean
  defaultFee?: number | null
  showOnContract?: boolean
  sortOrder?: number
  status?: EntityStatus
}

function parseFee(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const amount = Number(trimmed)
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined
}

function parseSort(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const order = Number(trimmed)
  return Number.isInteger(order) && order >= 0 ? order : undefined
}

export function toAddonCreateBody(values: AddonFormValues): AddonCreateBody {
  return {
    organizationId: values.organizationId || undefined,
    code: values.code,
    name: values.name.trim(),
    nameAr: values.nameAr.trim() || undefined,
    category: values.category,
    chargeType: values.category === 'protection' ? 'none' : values.chargeType,
    includesProtection: values.category === 'extra' ? values.includesProtection : false,
    defaultFee: parseFee(values.defaultFee),
    showOnContract: values.showOnContract,
    sortOrder: parseSort(values.sortOrder),
    status: values.status,
  }
}

export function toAddonUpdateBody(values: AddonFormValues): AddonUpdateBody {
  return {
    name: values.name.trim(),
    nameAr: values.nameAr.trim() || null,
    category: values.category,
    chargeType: values.category === 'protection' ? 'none' : values.chargeType,
    includesProtection: values.category === 'extra' ? values.includesProtection : false,
    defaultFee: parseFee(values.defaultFee) ?? null,
    showOnContract: values.showOnContract,
    sortOrder: parseSort(values.sortOrder),
    status: values.status,
  }
}
