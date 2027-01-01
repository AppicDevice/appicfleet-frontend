import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useCreateAccrualScheduleMutation,
  useGetAccrualScheduleQuery,
  useGetAccrualSchedulesQuery,
  useGetRevenueConceptsQuery,
  useLazyPreviewAccrualQuery,
  useRecognizeAccrualMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type ScheduleRow = {
  id: string
  description: string
  totalAmount: string
  recognizedAmount: string
  remainingAmount?: string
  dailyAmount?: string
  totalDays: number
  status: string
  periodStatus?: string
  startDate: string
  endDate: string
}

export function AccrualRevenuePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.accruals.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: Boolean(legalEntityId) && !organizationScope.needsOrganization,
  })
  const [branchId, setBranchId] = useState('')
  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => !legalEntityId || branch.legalEntityId === legalEntityId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, legalEntityId],
  )
  const [selectedId, setSelectedId] = useState('')
  const [fromDay, setFromDay] = useState('1')
  const [toDay, setToDay] = useState('1')
  const [preview, setPreview] = useState<Record<string, unknown>>()
  const [error, setError] = useState<string>()
  const canManage = can(PERMISSIONS.accountingManageAccruals)

  const query = useGetAccrualSchedulesQuery(
    { page: 1, pageSize: 50, legalEntityId: legalEntityId || undefined, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const concepts = useGetRevenueConceptsQuery(
    { legalEntityId, organizationId: organizationScope.organizationId },
    { skip: !legalEntityId || organizationScope.needsOrganization },
  )
  const detail = useGetAccrualScheduleQuery(selectedId, { skip: !selectedId })
  const [createSchedule, createState] = useCreateAccrualScheduleMutation()
  const [recognize, recognizeState] = useRecognizeAccrualMutation()
  const [loadPreview] = useLazyPreviewAccrualQuery()

  const selected = useMemo(
    () => (query.data?.items as ScheduleRow[] | undefined)?.find((row) => row.id === selectedId),
    [query.data, selectedId],
  )

  const columns: DataTableColumn<ScheduleRow>[] = [
    { id: 'description', header: t('accounting.fields.description'), cell: (row) => row.description },
    { id: 'total', header: t('accounting.accruals.total'), cell: (row) => <span dir="ltr">{row.totalAmount}</span> },
    {
      id: 'recognized',
      header: t('accounting.accruals.recognized'),
      cell: (row) => <span dir="ltr">{row.recognizedAmount}</span>,
    },
    { id: 'days', header: t('accounting.accruals.days'), cell: (row) => String(row.totalDays) },
    { id: 'period', header: t('accounting.accruals.periodStatus'), cell: (row) => row.periodStatus ?? row.status },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
          {t('accounting.accruals.select')}
        </Button>
      ),
    },
  ]

  async function createDemoSchedule() {
    if (!legalEntityId || !branchId) {
      setError(t('accounting.accruals.entityBranchRequired'))
      return
    }
    setError(undefined)
    try {
      const created = await createSchedule({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        branchId,
        description: 'QA rental 3000 / 30 days',
        totalAmount: '3000.00',
        startDate: new Date(Date.UTC(2027, 0, 1)).toISOString(),
        endDate: new Date(Date.UTC(2027, 0, 30)).toISOString(),
        activate: true,
      }).unwrap()
      setSelectedId(String(created.id))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPreview() {
    if (!selected) return
    setError(undefined)
    const start = new Date(selected.startDate)
    const from = new Date(start)
    from.setUTCDate(start.getUTCDate() + Number(fromDay) - 1)
    const to = new Date(start)
    to.setUTCDate(start.getUTCDate() + Number(toDay) - 1)
    try {
      const result = await loadPreview({
        id: selected.id,
        from: from.toISOString(),
        to: to.toISOString(),
      }).unwrap()
      setPreview(result)
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runRecognize() {
    if (!selected || !preview) return
    setError(undefined)
    try {
      await recognize({
        id: selected.id,
        body: {
          from: String(preview.periodStart ?? selected.startDate),
          to: String(preview.periodEnd ?? selected.endDate),
          post: true,
        },
      }).unwrap()
      setPreview(undefined)
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('accounting.accruals.title')}
        description={t('accounting.accruals.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.accountingJournals}>
              {t('accounting.overview.links.journals')}
            </Link>
            {canManage ? (
              <Button type="button" disabled={createState.isLoading} onClick={() => void createDemoSchedule()}>
                {t('accounting.accruals.createDemo')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t('accounting.fields.legalEntity')}
          value={legalEntityId}
          onChange={(event) => {
            setLegalEntityId(event.target.value)
            setBranchId('')
          }}
          options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
        />
        <Select
          label={t('accounting.fields.branch')}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[{ value: '', label: t('common.none') }, ...branchOptions]}
        />
      </div>

      {concepts.data ? (
        <dl className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-3" dir="ltr">
          <div>
            <dt>{t('accounting.accruals.invoiceAmount')}</dt>
            <dd>{String(concepts.data.invoiceAmount)}</dd>
          </div>
          <div>
            <dt>{t('accounting.accruals.recognizedRevenue')}</dt>
            <dd>{String(concepts.data.recognizedRevenue)}</dd>
          </div>
          <div>
            <dt>{t('accounting.accruals.cashReceived')}</dt>
            <dd>{String(concepts.data.cashReceived)}</dd>
          </div>
          <div>
            <dt>{t('accounting.accruals.accountsReceivable')}</dt>
            <dd>{String(concepts.data.accountsReceivable)}</dd>
          </div>
          <div>
            <dt>{t('accounting.accruals.depositLiability')}</dt>
            <dd>{String(concepts.data.customerDepositLiability)}</dd>
          </div>
          <div>
            <dt>{t('accounting.accruals.refundPayable')}</dt>
            <dd>{String(concepts.data.refundPayable)}</dd>
          </div>
        </dl>
      ) : null}

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.accruals.empty')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items as ScheduleRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>

      {selected && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-4">
          <p className="text-muted md:col-span-4 text-sm">
            {t('accounting.accruals.selected')}: {selected.description} ({selected.totalAmount} / {selected.totalDays}{' '}
            {t('accounting.accruals.days')}, {t('accounting.accruals.daily')} {selected.dailyAmount ?? '—'})
          </p>
          {detail.data ? (
            <p className="text-muted md:col-span-4 text-sm" dir="ltr">
              {t('accounting.accruals.invoiceAmount')}: {String(detail.data.invoiceAmount ?? '0.00')} ·{' '}
              {t('accounting.accruals.recognizedRevenue')}: {String(detail.data.recognizedAmount ?? selected.recognizedAmount)} ·{' '}
              {t('accounting.accruals.cashReceived')}: {String(detail.data.cashReceived ?? '0.00')} ·{' '}
              {t('accounting.accruals.accountsReceivable')}: {String(detail.data.accountsReceivable ?? '0.00')}
            </p>
          ) : null}
          <Input label={t('accounting.accruals.fromDay')} value={fromDay} onChange={(e) => setFromDay(e.target.value)} dir="ltr" />
          <Input label={t('accounting.accruals.toDay')} value={toDay} onChange={(e) => setToDay(e.target.value)} dir="ltr" />
          <Button type="button" variant="secondary" onClick={() => void runPreview()}>
            {t('accounting.accruals.preview')}
          </Button>
          <Button type="button" disabled={!preview || recognizeState.isLoading} onClick={() => void runRecognize()}>
            {t('accounting.accruals.recognize')}
          </Button>
          {preview ? (
            <Alert tone="info" title={t('accounting.accruals.previewResult')}>
              <span dir="ltr">
                {String(preview.days)} days → {String(preview.amount)}
              </span>
            </Alert>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
