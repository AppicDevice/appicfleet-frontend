import { z } from 'zod'
import { businessCodeSchema, entityNameSchema, entityStatusSchema, type EntityStatus } from '@/schemas/common.schema'
import type { PageQuery } from '@/types/pagination'

export const addonCategories = ['extra', 'protection'] as const
export const addonChargeTypes = ['none', 'fixed', 'per_unit', 'address_fee'] as const
export const addonLiabilityKinds = ['none', 'waiver', 'security_deposit'] as const

export const addonFormSchema = z.object({
  organizationId: z.string(),
  code: businessCodeSchema,
  name: entityNameSchema,
  nameAr: z.string().trim().max(120, 'validation.tooLong'),
  category: z.enum(addonCategories),
  chargeType: z.enum(addonChargeTypes),
  liabilityKind: z.enum(addonLiabilityKinds),
  includesProtection: z.boolean(),
  dailyFee: z.string().trim(),
  weeklyFee: z.string().trim(),
  monthlyFee: z.string().trim(),
  vehicleTypes: z.array(z.string().trim().min(1).max(60)).max(40),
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
  liabilityKind: z.enum(addonLiabilityKinds).optional().default('none'),
  includesProtection: z.boolean(),
  defaultFee: z.number().optional(),
  dailyFee: z.number().optional(),
  weeklyFee: z.number().optional(),
  monthlyFee: z.number().optional(),
  vehicleTypes: z.array(z.string()).optional().default([]),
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
  liabilityKind?: (typeof addonLiabilityKinds)[number]
  includesProtection?: boolean
  defaultFee?: number
  dailyFee?: number
  weeklyFee?: number
  monthlyFee?: number
  vehicleTypes?: string[]
  showOnContract?: boolean
  sortOrder?: number
  status?: EntityStatus
}

export type AddonUpdateBody = {
  name?: string
  nameAr?: string | null
  category?: (typeof addonCategories)[number]
  chargeType?: (typeof addonChargeTypes)[number]
  liabilityKind?: (typeof addonLiabilityKinds)[number]
  includesProtection?: boolean
  defaultFee?: number | null
  dailyFee?: number | null
  weeklyFee?: number | null
  monthlyFee?: number | null
  vehicleTypes?: string[] | null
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

/** Empty vehicleTypes = applies to no vehicle types. */
export function addonAppliesToVehicleType(addon: Addon, vehicleCategory?: string | null): boolean {
  const types = addon.vehicleTypes ?? []
  if (types.length === 0) return false
  const category = vehicleCategory?.trim().toLowerCase()
  if (!category) return false
  return types.some((type) => type.trim().toLowerCase() === category)
}

export function toAddonCreateBody(values: AddonFormValues): AddonCreateBody {
  const dailyFee = parseFee(values.dailyFee)
  const weeklyFee = parseFee(values.weeklyFee)
  const monthlyFee = parseFee(values.monthlyFee)
  return {
    organizationId: values.organizationId || undefined,
    code: values.code,
    name: values.name.trim(),
    nameAr: values.nameAr.trim() || undefined,
    category: values.category,
    chargeType: values.category === 'protection'
      ? values.chargeType === 'none'
        ? 'none'
        : 'fixed'
      : values.chargeType,
    liabilityKind:
      values.category === 'protection'
        ? 'waiver'
        : values.liabilityKind === 'security_deposit'
          ? 'security_deposit'
          : values.liabilityKind,
    includesProtection: values.category === 'extra' ? values.includesProtection : false,
    dailyFee,
    weeklyFee,
    monthlyFee,
    defaultFee: dailyFee,
    vehicleTypes: values.vehicleTypes,
    showOnContract: values.showOnContract,
    sortOrder: parseSort(values.sortOrder),
    status: values.status,
  }
}

export function toAddonUpdateBody(values: AddonFormValues): AddonUpdateBody {
  const dailyFee = parseFee(values.dailyFee) ?? null
  const weeklyFee = parseFee(values.weeklyFee) ?? null
  const monthlyFee = parseFee(values.monthlyFee) ?? null
  return {
    name: values.name.trim(),
    nameAr: values.nameAr.trim() || null,
    category: values.category,
    chargeType: values.category === 'protection'
      ? values.chargeType === 'none'
        ? 'none'
        : 'fixed'
      : values.chargeType,
    liabilityKind:
      values.category === 'protection'
        ? 'waiver'
        : values.liabilityKind === 'security_deposit'
          ? 'security_deposit'
          : values.liabilityKind,
    includesProtection: values.category === 'extra' ? values.includesProtection : false,
    dailyFee,
    weeklyFee,
    monthlyFee,
    defaultFee: dailyFee,
    vehicleTypes: values.vehicleTypes,
    showOnContract: values.showOnContract,
    sortOrder: parseSort(values.sortOrder),
    status: values.status,
  }
}
