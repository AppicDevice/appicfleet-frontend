import { z } from 'zod'

export const fleetCalendarEventKindSchema = z.enum([
  'in_use',
  'available',
  'maintenance',
  'blocked',
])
export type FleetCalendarEventKind = z.infer<typeof fleetCalendarEventKindSchema>

export const fleetCalendarEventSchema = z.object({
  id: z.string(),
  kind: fleetCalendarEventKindSchema,
  vehicleId: z.string(),
  vehicleName: z.string(),
  plateNumber: z.string(),
  category: z.string().optional().default(''),
  vehicleStatus: z.string().optional().default(''),
  year: z.number().optional(),
  hasPhoto: z.boolean().optional().default(false),
  branchId: z.string().optional(),
  branchName: z.string().optional(),
  startsAt: z.string(),
  endsAt: z.string().nullable().optional().default(null),
  openEnded: z.boolean().optional().default(false),
  contractId: z.string().optional(),
  contractNumber: z.string().optional(),
  contractStatus: z.string().optional(),
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  driverName: z.string().optional(),
  dailyRate: z.string().optional(),
  rateAmount: z.string().optional(),
  ratePeriod: z.string().optional(),
  rentalPeriod: z.string().optional(),
  totalAmount: z.string().optional(),
  currency: z.string().optional(),
  assignmentType: z.string().optional(),
  assignmentStatus: z.string().optional(),
  assignmentId: z.string().optional(),
  replacementId: z.string().optional(),
  kmOut: z.number().optional(),
  kmIn: z.number().optional(),
  fuelOut: z.number().optional(),
  fuelIn: z.number().optional(),
  overdue: z.boolean().optional(),
  reason: z.string().optional(),
  serviceReference: z.string().optional(),
  maintenanceCost: z.string().optional(),
  serviceStatus: z.string().optional(),
  title: z.string(),
})
export type FleetCalendarEvent = z.infer<typeof fleetCalendarEventSchema>

export const fleetCalendarSummarySchema = z.object({
  total: z.number(),
  inUse: z.number(),
  available: z.number(),
  maintenance: z.number(),
  upcomingReservations: z.number().optional().default(0),
})
export type FleetCalendarSummary = z.infer<typeof fleetCalendarSummarySchema>

export const fleetCalendarVehicleSchema = z.object({
  id: z.string(),
  name: z.string().optional().default(''),
  plateNumber: z.string().optional().default(''),
  status: z.string().optional().default(''),
  hasPhoto: z.boolean().optional().default(false),
  availableFrom: z.string().optional(),
})
export type FleetCalendarVehicle = z.infer<typeof fleetCalendarVehicleSchema>

export const fleetCalendarResultSchema = z.object({
  from: z.string(),
  to: z.string(),
  timezone: z.string().optional().default('Asia/Dubai'),
  turnaroundBufferMinutes: z.number().optional().default(60),
  summary: fleetCalendarSummarySchema.default({
    total: 0,
    inUse: 0,
    available: 0,
    maintenance: 0,
    upcomingReservations: 0,
  }),
  events: z.array(fleetCalendarEventSchema).default([]),
  vehicles: z.array(fleetCalendarVehicleSchema).optional().default([]),
  items: z.array(z.record(z.string(), z.unknown())).optional(),
})
export type FleetCalendarResult = z.infer<typeof fleetCalendarResultSchema>

export type FleetCalendarQuery = {
  from: string
  to: string
  organizationId?: string
  branchId?: string
  category?: string
  status?: string
  search?: string
}
