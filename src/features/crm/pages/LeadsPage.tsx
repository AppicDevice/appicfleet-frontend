import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PERMISSIONS, crmDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useCreateLeadMutation, useGetLeadsQuery } from '@/features/crm/api/crmApi'
import { LeadFormDialog } from '@/features/crm/components/LeadFormDialog'
import { useCrmOptions } from '@/features/crm/hooks/useCrmOptions'
import type { Lead } from '@/features/crm/schemas/crm.schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'

const PAGE_SIZE = 20

export function LeadsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('crm.leads.title'))
  const navigate = useNavigate()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useCrmOptions()
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [stage, setStage] = useState('')
  const [creating, setCreating] = useState(false)
  const [createLead] = useCreateLeadMutation()
  const canCreate = can(PERMISSIONS.crmLeadCreate) || hasAnyRole(roles, crmDirectoryRoles)
  const query = useGetLeadsQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    stage: stage || undefined,
    sort: 'createdAt',
    order: 'desc',
  })

  const columns: DataTableColumn<Lead>[] = [
    {
      id: 'number',
      header: t('crm.columns.lead'),
      className: 'w-[14%]',
      cell: (row) => (
        <Link to={`${appConfig.routes.crmLeads}/${row.id}`} className="text-brand font-medium" dir="ltr">
          {row.leadNumber}
        </Link>
      ),
    },
    { id: 'contact', header: t('crm.columns.contact'), className: 'w-[20%]', cell: (row) => row.contactName },
    {
      id: 'company',
      header: t('crm.columns.company'),
      className: 'w-[18%]',
      cell: (row) => row.companyName || '—',
    },
    {
      id: 'stage',
      header: t('common.status'),
      className: 'w-[16%]',
      cell: (row) => <StatusBadge value={row.stage} options={options.stageOptions} />,
    },
    {
      id: 'value',
      header: t('crm.columns.expectedValue'),
      className: 'w-[16%]',
      cell: (row) =>
        row.expectedValue ? (
          <span dir="ltr">
            {row.currency} {row.expectedValue}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'source',
      header: t('crm.columns.source'),
      className: 'w-[16%]',
      cell: (row) => options.sourceOptions.find((item) => item.value === row.source)?.label ?? row.source,
    },
  ]

  return (
    <>
      <PageHeader
        title={t('crm.leads.title')}
        description={t('crm.leads.description')}
        action={
          canCreate ? (
            <Button type="button" onClick={() => setCreating(true)}>
              {t('crm.leads.create')}
            </Button>
          ) : undefined
        }
      />
      <div className="grid items-end gap-3 md:grid-cols-2">
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          label={t('crm.search.leads')}
          placeholder={t('crm.search.leads')}
        />
        <Select
          label={t('crm.fields.stage')}
          value={stage}
          onChange={(event) => {
            setStage(event.target.value)
            setPage(1)
          }}
          options={[{ value: '', label: t('common.all') }, ...options.stageOptions]}
        />
      </div>
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('crm.leads.empty')}
        emptyDescription={t('crm.leads.emptyDescription')}
      >
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>
      <LeadFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (body) => {
          const created = await createLead(body).unwrap()
          navigate(`${appConfig.routes.crmLeads}/${created.id}`)
        }}
      />
    </>
  )
}
