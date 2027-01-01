import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { appConfig } from '@/config/app.config'
import { useGetCustomerStatementQuery } from '@/features/customers/api/customersApi'
import type { CustomerStatement } from '@/features/customers/schemas/customer-statement.schema'
import { useTranslation } from '@/i18n'

export function CustomerStatementSection({ customerId }: { customerId: string }) {
  const { t } = useTranslation()
  const query = useGetCustomerStatementQuery(customerId)

  const statementColumns: DataTableColumn<CustomerStatement['statement'][number]>[] = [
    { id: 'date', header: t('customers.statement.date'), cell: (row) => <span dir="ltr">{row.date ?? '—'}</span> },
    {
      id: 'reference',
      header: t('customers.statement.reference'),
      cell: (row) => {
        const to =
          row.kind === 'invoice'
            ? `${appConfig.routes.invoices}/${row.id}`
            : row.kind === 'payment'
              ? `${appConfig.routes.payments}/${row.id}`
              : row.kind === 'credit_note'
                ? `${appConfig.routes.creditNotes}/${row.id}`
                : `${appConfig.routes.debitNotes}/${row.id}`
        return (
          <Link to={to} className="text-brand" dir="ltr">
            {row.reference}
          </Link>
        )
      },
    },
    { id: 'debit', header: t('accounting.fields.debit'), cell: (row) => <span dir="ltr">{row.debit}</span> },
    { id: 'credit', header: t('accounting.fields.credit'), cell: (row) => <span dir="ltr">{row.credit}</span> },
    { id: 'balance', header: t('customers.statement.balance'), cell: (row) => <span dir="ltr">{row.balance}</span> },
    {
      id: 'journal',
      header: t('accounting.fields.journalNumber'),
      cell: (row) =>
        row.journalId ? (
          <Link to={`${appConfig.routes.accountingJournals}/${row.journalId}`} className="text-brand" dir="ltr">
            {t('accounting.journals.title')}
          </Link>
        ) : (
          '—'
        ),
    },
  ]

  const invoiceColumns: DataTableColumn<CustomerStatement['invoices'][number]>[] = [
    {
      id: 'number',
      header: t('customers.statement.invoiceNumber'),
      cell: (row) => (
        <Link to={`${appConfig.routes.invoices}/${row.id}`} className="text-brand" dir="ltr">
          {row.documentNumber ?? row.id}
        </Link>
      ),
    },
    { id: 'date', header: t('customers.statement.invoiceDate'), cell: (row) => <span dir="ltr">{row.documentDate ?? '—'}</span> },
    { id: 'amount', header: t('customers.statement.invoiceAmount'), cell: (row) => <span dir="ltr">{row.totalAmount}</span> },
    { id: 'paid', header: t('customers.statement.paidAmount'), cell: (row) => <span dir="ltr">{row.paidAmount}</span> },
    { id: 'outstanding', header: t('customers.statement.remaining'), cell: (row) => <span dir="ltr">{row.outstandingAmount}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => row.paymentStatus },
  ]

  const paymentColumns: DataTableColumn<CustomerStatement['payments'][number]>[] = [
    {
      id: 'number',
      header: t('customers.statement.paymentReference'),
      cell: (row) => (
        <Link to={`${appConfig.routes.payments}/${row.id}`} className="text-brand" dir="ltr">
          {row.paymentNumber ?? row.id}
        </Link>
      ),
    },
    { id: 'date', header: t('customers.statement.paymentDate'), cell: (row) => <span dir="ltr">{row.paymentDate ?? '—'}</span> },
    { id: 'amount', header: t('customers.statement.amountReceived'), cell: (row) => <span dir="ltr">{row.amount}</span> },
    { id: 'method', header: t('customers.statement.method'), cell: (row) => row.method },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
  ]

  const ledgerColumns: DataTableColumn<CustomerStatement['ledgerLines'][number]>[] = [
    { id: 'date', header: t('customers.statement.date'), cell: (row) => <span dir="ltr">{row.accountingDate ?? '—'}</span> },
    {
      id: 'journal',
      header: t('accounting.fields.journalNumber'),
      cell: (row) =>
        row.journalId ? (
          <Link to={`${appConfig.routes.accountingJournals}/${row.journalId}`} className="text-brand" dir="ltr">
            {row.journalNumber ?? row.journalId}
          </Link>
        ) : (
          '—'
        ),
    },
    { id: 'debit', header: t('accounting.fields.debit'), cell: (row) => <span dir="ltr">{row.debit}</span> },
    { id: 'credit', header: t('accounting.fields.credit'), cell: (row) => <span dir="ltr">{row.credit}</span> },
    { id: 'balance', header: t('customers.statement.balance'), cell: (row) => <span dir="ltr">{row.balance}</span> },
  ]

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={() => false}
      emptyTitle={t('customers.statement.empty')}
    >
      {(data) => (
        <div className="grid min-w-0 gap-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <p className="text-muted text-sm">{t('customers.statement.openingBalance')}</p>
              <p dir="ltr">{data.openingBalance}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.invoiced')}</p>
              <p dir="ltr">{data.invoiced}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.paid')}</p>
              <p dir="ltr">{data.paid}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.outstanding')}</p>
              <p dir="ltr">{data.outstanding}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.customerCredit')}</p>
              <p dir="ltr">{data.customerCredit}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.closingBalance')}</p>
              <p dir="ltr">{data.closingBalance}</p>
            </div>
            <div>
              <p className="text-muted text-sm">{t('customers.statement.currency')}</p>
              <p dir="ltr">{data.currency}</p>
            </div>
          </div>
          <p className="text-muted text-sm">{t('customers.statement.outstandingHint')}</p>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.invoices')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={invoiceColumns} rows={data.invoices} rowKey={(row) => row.id} />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.payments')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={paymentColumns} rows={data.payments} rowKey={(row) => row.id} />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.creditNotes')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable
                columns={[
                  {
                    id: 'number',
                    header: t('customers.statement.reference'),
                    cell: (row) => (
                      <Link to={`${appConfig.routes.creditNotes}/${row.id}`} className="text-brand" dir="ltr">
                        {row.documentNumber ?? row.id}
                      </Link>
                    ),
                  },
                  { id: 'date', header: t('customers.statement.date'), cell: (row) => <span dir="ltr">{row.documentDate ?? '—'}</span> },
                  { id: 'amount', header: t('customers.statement.invoiceAmount'), cell: (row) => <span dir="ltr">{row.totalAmount}</span> },
                  { id: 'status', header: t('common.status'), cell: (row) => row.status },
                ]}
                rows={data.creditNotes}
                rowKey={(row) => row.id}
              />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.debitNotes')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable
                columns={[
                  {
                    id: 'number',
                    header: t('customers.statement.reference'),
                    cell: (row) => (
                      <Link to={`${appConfig.routes.debitNotes}/${row.id}`} className="text-brand" dir="ltr">
                        {row.documentNumber ?? row.id}
                      </Link>
                    ),
                  },
                  { id: 'date', header: t('customers.statement.date'), cell: (row) => <span dir="ltr">{row.documentDate ?? '—'}</span> },
                  { id: 'amount', header: t('customers.statement.invoiceAmount'), cell: (row) => <span dir="ltr">{row.totalAmount}</span> },
                  { id: 'status', header: t('common.status'), cell: (row) => row.status },
                ]}
                rows={data.debitNotes}
                rowKey={(row) => row.id}
              />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.deposits')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable
                columns={[
                  {
                    id: 'number',
                    header: t('customers.statement.reference'),
                    cell: (row) => (
                      <Link to={`${appConfig.routes.deposits}/${row.id}`} className="text-brand" dir="ltr">
                        {row.depositNumber}
                      </Link>
                    ),
                  },
                  { id: 'date', header: t('customers.statement.date'), cell: (row) => <span dir="ltr">{row.heldAt ?? '—'}</span> },
                  { id: 'amount', header: t('customers.statement.invoiceAmount'), cell: (row) => <span dir="ltr">{row.amount}</span> },
                  { id: 'remaining', header: t('customers.statement.remaining'), cell: (row) => <span dir="ltr">{row.remainingAmount}</span> },
                  { id: 'status', header: t('common.status'), cell: (row) => row.status },
                ]}
                rows={data.deposits}
                rowKey={(row) => row.id}
              />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.activity')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={statementColumns} rows={data.statement} rowKey={(row) => `${row.kind}-${row.id}`} />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('customers.statement.ledger')}</h2>
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={ledgerColumns} rows={data.ledgerLines} rowKey={(row) => row.id} />
            </div>
          </section>
        </div>
      )}
    </QueryState>
  )
}
