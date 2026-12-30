import { z } from 'zod'

export const financialOperationSchema = z.object({
  id: z.string().optional(),
  operationType: z.string(),
  sourceId: z.string(),
  status: z.string(),
  documentId: z.string().optional(),
  documentNumber: z.string().optional(),
  documentStatus: z.string().optional(),
  journalId: z.string().optional(),
  journalNumber: z.string().optional(),
  journalStatus: z.string().optional(),
  recoverable: z.boolean().optional(),
  errorMessage: z.string().optional(),
})

export type FinancialOperation = z.infer<typeof financialOperationSchema>
