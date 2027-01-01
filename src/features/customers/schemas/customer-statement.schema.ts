import { z } from 'zod'

const money = z.union([z.string(), z.number()]).transform((value) => String(value))

export const customerStatementSchema = z.object({
  customerId: z.string(),
  customerName: z.string(),
  currency: z.string(),
  openingBalance: money.optional().default('0.00'),
  closingBalance: money.optional().default('0.00'),
  invoiced: money,
  paid: money,
  outstanding: money,
  customerCredit: money.optional().default('0.00'),
  outstandingBalanced: z.boolean().optional(),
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
      unallocatedAmount: money.optional(),
      accountingJournalId: z.string().optional(),
    }),
  ),
  creditNotes: z
    .array(
      z.object({
        id: z.string(),
        documentNumber: z.string().optional(),
        documentDate: z.string().optional(),
        status: z.string(),
        totalAmount: money,
        invoiceId: z.string().optional(),
        accountingJournalId: z.string().optional(),
      }),
    )
    .default([]),
  debitNotes: z
    .array(
      z.object({
        id: z.string(),
        documentNumber: z.string().optional(),
        documentDate: z.string().optional(),
        status: z.string(),
        totalAmount: money,
        invoiceId: z.string().optional(),
        accountingJournalId: z.string().optional(),
      }),
    )
    .default([]),
  deposits: z
    .array(
      z.object({
        id: z.string(),
        depositNumber: z.string(),
        heldAt: z.string().optional(),
        status: z.string(),
        amount: money,
        appliedAmount: money,
        remainingAmount: money,
        accountingJournalId: z.string().optional(),
      }),
    )
    .default([]),
  statement: z.array(
    z.object({
      kind: z.enum(['invoice', 'payment', 'credit_note', 'debit_note']),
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
