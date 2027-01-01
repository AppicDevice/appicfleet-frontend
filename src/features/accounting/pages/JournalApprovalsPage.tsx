import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { useGetJournalApprovalsQuery } from '@/features/accounting/api/accountingApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

type ApprovalRow = {
  id: string
  status: string
  reason?: string
  createdAt?: string
  journal?: { id: string; journalNumber?: string; description?: string; totalDebit?: string; status?: string }
}

export function JournalApprovalsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.approvals.title'))
  const query = useGetJournalApprovalsQuery({ page: 1, pageSize: 50 })

  const columns: DataTableColumn<ApprovalRow>[] = [
    {
      id: 'journal',
      header: t('accounting.fields.journalNumber'),
      cell: (row) =>
        row.journal ? (
          <Link
            to={`${appConfig.routes.accountingJournals}/${row.journal.id}`}
            className="text-brand font-medium"
            dir="ltr"
          >
            {row.journal.journalNumber ?? t('accounting.draftLabel')}
          </Link>
        ) : (
          '—'
        ),
    },
    {
      id: 'description',
      header: t('accounting.fields.description'),
      cell: (row) => row.journal?.description ?? '—',
    },
    {
      id: 'amount',
      header: t('accounting.fields.totalDebit'),
      cell: (row) => <span dir="ltr">{row.journal?.totalDebit ?? '—'}</span>,
    },
    {
      id: 'status',
      header: t('common.status'),
      cell: (row) => (
        <StatusBadge
          value={row.status}
          options={[{ value: 'pending', label: t('accounting.approvals.pending'), tone: 'warning' }]}
        />
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={t('accounting.approvals.title')}
        description={t('accounting.approvals.description')}
        action={
          <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.accountingJournals}>
            {t('accounting.overview.links.journals')}
          </Link>
        }
      />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
        emptyTitle={t('accounting.approvals.empty')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items as ApprovalRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </>
  )
}
