import { z } from 'zod'

const money = z.string()

export const customerStatementSchema = z.object({
  customerId: z.string(),
  customerName: z.string(),
  currency: z.string(),
  invoiced: money,
  paid: money,
  outstanding: money,
  invoices: z.array(
    z.object({
      id: z.string(),
      documentNumber: z.string().optional(),
      documentDate: z.string().optional(),
      status: z.string(),
      paymentStatus: z.string(),
      totalAmount: money,
      paidAmount: money,
      outstandingAmount: money,
      accountingJournalId: z.string().optional(),
    }),
  ),
  payments: z.array(
    z.object({
      id: z.string(),
      paymentNumber: z.string().optional(),
      paymentDate: z.string().optional(),
      status: z.string(),
      method: z.string(),
      amount: money,
      accountingJournalId: z.string().optional(),
    }),
  ),
  statement: z.array(
    z.object({
      kind: z.enum(['invoice', 'payment']),
      id: z.string(),
      date: z.string().optional(),
      reference: z.string(),
      debit: money,
      credit: money,
      balance: money,
      journalId: z.string().optional(),
    }),
  ),
  ledgerLines: z.array(
    z.object({
      id: z.string(),
      journalId: z.string().optional(),
      journalNumber: z.string().optional(),
      accountingDate: z.string().optional(),
      reference: z.string().optional(),
      description: z.string().optional(),
      debit: money,
      credit: money,
      balance: money,
      invoiceId: z.string().optional(),
      paymentId: z.string().optional(),
    }),
  ),
})

export type CustomerStatement = z.infer<typeof customerStatementSchema>
