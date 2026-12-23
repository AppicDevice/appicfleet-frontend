import { z } from 'zod'

const looseRecord = z.record(z.string(), z.unknown())

export const salikSnapshotSchema = z.object({
  id: z.string(),
  client_id: z.string(),
  account_name: z.string(),
  available_balance: z.string(),
  last_updated: z.string(),
  toll_trips: z.array(looseRecord),
  parking: z.array(looseRecord),
  parking_pending_amount: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})

export const rtaSnapshotSchema = z.object({
  id: z.string(),
  client_id: z.string(),
  traffic_file_no: z.string(),
  total_tickets: z.number(),
  total_amount: z.union([z.string(), z.number()]).transform(String),
  fines: z.array(looseRecord),
  created_at: z.string(),
  updated_at: z.string(),
})

export const integrationCredentialSchema = z.object({
  organizationId: z.string(),
  hasApiKey: z.boolean(),
  keyPrefix: z.string().nullable(),
  salikClientId: z.string().nullable(),
  rtaClientId: z.string().nullable(),
})

export const issuedApiKeySchema = integrationCredentialSchema.extend({
  apiKey: z.string(),
})

export type SalikSnapshot = z.infer<typeof salikSnapshotSchema>
export type RtaSnapshot = z.infer<typeof rtaSnapshotSchema>
export type IntegrationCredential = z.infer<typeof integrationCredentialSchema>
export type IssuedApiKey = z.infer<typeof issuedApiKeySchema>
