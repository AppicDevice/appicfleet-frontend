import { z } from 'zod'

export const fleetAssistantStatusSchema = z.object({
  configured: z.boolean(),
  model: z.string().nullish(),
})

export const fleetAssistantPendingWriteSchema = z.object({
  name: z.enum(['update_customer', 'update_vehicle']),
  arguments: z.record(z.string(), z.unknown()),
  summary: z.string(),
})

export const fleetAssistantTurnResultSchema = z.object({
  reply: z.string(),
  pendingWrite: fleetAssistantPendingWriteSchema.nullable(),
})

export type FleetAssistantStatus = z.infer<typeof fleetAssistantStatusSchema>
export type FleetAssistantPendingWrite = z.infer<typeof fleetAssistantPendingWriteSchema>
export type FleetAssistantTurnResult = z.infer<typeof fleetAssistantTurnResultSchema>
