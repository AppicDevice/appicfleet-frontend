import { z } from 'zod'

export const fleetAssistantWriteNameSchema = z.enum([
  'create_customer',
  'update_customer',
  'create_vehicle',
  'update_vehicle',
  'create_booking',
  'update_booking',
  'confirm_booking',
  'cancel_booking',
  'create_contract',
  'create_employee',
  'update_employee',
  'create_invoice',
  'create_payment',
  'create_vendor',
  'create_expense',
  'create_work_order',
  'create_addon',
])

export const fleetAssistantStatusSchema = z.object({
  configured: z.boolean(),
  model: z.string().nullish(),
})

export const fleetAssistantPendingWriteSchema = z.object({
  name: fleetAssistantWriteNameSchema,
  arguments: z.record(z.string(), z.unknown()),
  summary: z.string(),
})

export const fleetAssistantFormFieldSchema = z.object({
  name: z.string(),
  label: z.string(),
  required: z.boolean(),
  type: z.enum(['text', 'number', 'email', 'phone', 'money', 'datetime', 'textarea', 'select', 'multiselect']),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  hint: z.string().optional(),
})

export const fleetAssistantPendingFormSchema = z.object({
  name: fleetAssistantWriteNameSchema,
  title: z.string(),
  submitLabel: z.string(),
  fields: z.array(fleetAssistantFormFieldSchema),
  values: z.record(z.string(), z.string()),
  error: z.string().optional(),
  fieldSets: z.record(z.string(), z.array(fleetAssistantFormFieldSchema)).optional(),
})

export const fleetAssistantTurnResultSchema = z.object({
  reply: z.string(),
  pendingWrite: fleetAssistantPendingWriteSchema.nullable(),
  pendingForm: fleetAssistantPendingFormSchema.nullable(),
})

export type FleetAssistantStatus = z.infer<typeof fleetAssistantStatusSchema>
export type FleetAssistantPendingWrite = z.infer<typeof fleetAssistantPendingWriteSchema>
export type FleetAssistantPendingForm = z.infer<typeof fleetAssistantPendingFormSchema>
export type FleetAssistantTurnResult = z.infer<typeof fleetAssistantTurnResultSchema>
