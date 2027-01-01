import { z } from 'zod'

const iso = z.string()

export const chartAccountSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string().optional(),
  branchId: z.string().optional(),
  code: z.string(),
  name: z.string(),
  accountType: z.string(),
  normalBalance: z.string(),
  parentAccountId: z.string().optional(),
  description: z.string().optional(),
  isSystem: z.boolean().optional(),
  systemRole: z.string().optional(),
  isPostable: z.boolean().optional().default(true),
  status: z.string().optional().default('active'),
  isActive: z.boolean().optional().default(true),
  openingBalance: z.string().optional(),
  allowOpeningBalance: z.boolean().optional(),
  version: z.number().optional(),
  childCount: z.number().optional(),
  canPost: z.boolean().optional(),
  isProtected: z.boolean().optional(),
  createdAt: iso.optional().default(''),
  updatedAt: iso.optional().default(''),
})
export type ChartAccount = z.infer<typeof chartAccountSchema>

export const accountMappingSchema = z.object({
  id: z.string(),
  organizationId: z.string().optional(),
  legalEntityId: z.string().optional(),
  role: z.string(),
  accountId: z.string(),
  accountCode: z.string().optional(),
  accountName: z.string().optional(),
  accountStatus: z.string().optional(),
  effectiveFrom: iso,
  effectiveTo: iso.optional(),
  version: z.number().optional(),
  isCurrent: z.boolean().optional(),
  createdAt: iso.optional(),
  updatedAt: iso.optional(),
})
export type AccountMapping = z.infer<typeof accountMappingSchema>

export const accountFormSchema = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(200),
  accountType: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']),
  parentAccountId: z.string().optional(),
  description: z.string().optional(),
  legalEntityId: z.string().optional(),
})
export type AccountFormValues = z.infer<typeof accountFormSchema>

export const mappingFormSchema = z.object({
  role: z.string().trim().min(1),
  accountId: z.string().trim().min(1),
  effectiveFrom: z.string().optional(),
})
export type MappingFormValues = z.infer<typeof mappingFormSchema>

export const ACCOUNT_ROLE_OPTIONS = [
  'cash',
  'bank',
  'accounts_receivable',
  'accounts_payable',
  'rental_revenue',
  'other_revenue',
  'output_vat',
  'input_vat',
  'card_clearing',
  'online_payment_clearing',
  'cheques_receivable',
  'rental_expense',
  'customer_deposits',
  'refund_liability',
  'fine_recovery_receivable',
  'fine_recovery_revenue',
  'toll_recovery_receivable',
  'toll_recovery_revenue',
  'suspense',
  'salary_expense',
  'employer_contribution_expense',
  'payroll_payable',
  'maintenance_expense',
  'fuel_expense',
  'insurance_expense',
  'deferred_revenue',
  'investor_payable',
  'investor_settlement_expense',
  'finance_liability',
  'interest_expense',
  'depreciation_expense',
  'vehicle_asset',
  'accumulated_depreciation',
] as const
