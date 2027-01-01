import { useState } from 'react'
import { PERMISSIONS, taxDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { SearchField } from '@/components/common/SearchField'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useCreateTaxCodeMutation, useGetTaxCodesQuery, useSeedTaxCodesMutation, useUpdateTaxCodeMutation } from '@/features/tax/api/taxApi'
import type { TaxCode } from '@/features/tax/schemas/tax.schema'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSearchPagination } from '@/hooks/useSearchPagination'
import { useTranslation } from '@/i18n'
import { todayDateInput } from '@/utils/dates'

const PAGE_SIZE = 50
const TREATMENTS = ['standard_rated', 'zero_rated', 'exempt', 'out_of_scope', 'reverse_charge', 'other'] as const

export function TaxCodesPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('tax.codes.title'))
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const legalEntities = useLegalEntityOptions()
  const [legalEntityId, setLegalEntityId] = useState('')
  const { searchInput, setSearchInput, search, page, setPage } = useSearchPagination()
  const [seed] = useSeedTaxCodesMutation()
  const [createCode, createState] = useCreateTaxCodeMutation()
  const [updateCode, updateState] = useUpdateTaxCodeMutation()
  const canManage = can(PERMISSIONS.taxManageCodes) || hasAnyRole(roles, taxDirectoryRoles)
  const query = useGetTaxCodesQuery({ page, pageSize: PAGE_SIZE, search: search || undefined, sort: 'code', order: 'asc' })
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<TaxCode | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [treatment, setTreatment] = useState<(typeof TREATMENTS)[number]>('standard_rated')
  const [reportingCategory, setReportingCategory] = useState('standard_rated')
  const [ratePercent, setRatePercent] = useState('5.00')
  const [effectiveFrom, setEffectiveFrom] = useState(todayDateInput())
  const [outputAccountId, setOutputAccountId] = useState('')
  const [inputAccountId, setInputAccountId] = useState('')
  const [isActive, setIsActive] = useState(true)

  const resetForm = (row?: TaxCode) => {
    setEditing(row ?? null)
    setCode(row?.code ?? '')
    setName(row?.name ?? '')
    setTreatment((row?.treatment as (typeof TREATMENTS)[number]) ?? 'standard_rated')
    setReportingCategory(row?.reportingCategory ?? row?.treatment ?? 'standard_rated')
    setRatePercent(row?.currentRatePercent ?? '5.00')
    setEffectiveFrom(row?.currentEffectiveFrom?.slice(0, 10) ?? todayDateInput())
    setOutputAccountId(row?.outputAccountId ?? '')
    setInputAccountId(row?.inputAccountId ?? '')
    setIsActive(row?.isActive ?? true)
    setOpen(true)
  }

  const save = async () => {
    if (editing) {
      await updateCode({
        id: editing.id,
        name,
        reportingCategory,
        outputAccountId: outputAccountId || undefined,
        inputAccountId: inputAccountId || undefined,
        isActive,
      }).unwrap()
    } else {
      await createCode({
        code,
        name,
        treatment,
        reportingCategory,
        ratePercent,
        effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`).toISOString(),
        outputAccountId: outputAccountId || undefined,
        inputAccountId: inputAccountId || undefined,
      }).unwrap()
    }
    setOpen(false)
  }

  const columns: DataTableColumn<TaxCode>[] = [
    { id: 'code', header: t('tax.fields.code'), cell: (row) => <span dir="ltr">{row.code}</span> },
    { id: 'name', header: t('tax.fields.name'), cell: (row) => row.name },
    { id: 'treatment', header: t('tax.fields.treatment'), cell: (row) => row.treatment },
    { id: 'category', header: t('tax.fields.reportingCategory'), cell: (row) => row.reportingCategory ?? row.treatment },
    {
      id: 'rate',
      header: t('tax.fields.rate'),
      cell: (row) => <span dir="ltr">{row.currentRatePercent ? `${row.currentRatePercent}%` : '—'}</span>,
    },
    {
      id: 'effective',
      header: t('tax.fields.effectiveDate'),
      cell: (row) => <span dir="ltr">{row.currentEffectiveFrom?.slice(0, 10) ?? '—'}</span>,
    },
    { id: 'active', header: t('common.status'), cell: (row) => (row.isActive ? t('common.yes') : t('common.no')) },
    ...(canManage
      ? [{
          id: 'edit',
          header: t('common.actions'),
          cell: (row: TaxCode) => (
            <Button variant="ghost" onClick={() => resetForm(row)}>{t('common.edit')}</Button>
          ),
        }]
      : []),
  ]

  return (
    <>
      <PageHeader
        title={t('tax.codes.title')}
        description={t('tax.codes.description')}
        action={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => resetForm()}>{t('tax.codes.create')}</Button>
              <Button variant="ghost" onClick={() => void seed(legalEntityId ? { legalEntityId } : {}).unwrap()}>
                {t('tax.codes.seed')}
              </Button>
            </div>
          ) : undefined
        }
      />
      <p className="text-muted text-sm">{t('tax.codes.adviserNote')}</p>
      <div className="grid items-end gap-3 md:grid-cols-2">
        <SearchField value={searchInput} onChange={setSearchInput} label={t('tax.search.codes')} placeholder={t('tax.search.codes')} />
        <Select label={t('tax.fields.legalEntity')} value={legalEntityId} onChange={(e) => setLegalEntityId(e.target.value)} options={[{ value: '', label: t('common.none') }, ...legalEntities.options]} />
      </div>
      <QueryState data={query.data} isLoading={query.isLoading} error={query.error} onRetry={query.refetch} isEmpty={(d) => d.items.length === 0} emptyTitle={t('tax.codes.empty')}>
        {(data) => (
          <div className="grid min-w-0 gap-3">
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
            </div>
            <Pagination data={data} page={page} onPageChange={setPage} disabled={query.isFetching} />
          </div>
        )}
      </QueryState>
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? t('tax.codes.edit') : t('tax.codes.create')}>
        <div className="grid gap-3 md:grid-cols-2">
          <Input label={t('tax.fields.code')} value={code} onChange={(e) => setCode(e.target.value)} disabled={Boolean(editing)} dir="ltr" />
          <Input label={t('tax.fields.name')} value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label={t('tax.fields.treatment')}
            value={treatment}
            onChange={(e) => {
              const next = e.target.value as (typeof TREATMENTS)[number]
              setTreatment(next)
              if (!editing) setReportingCategory(next)
            }}
            options={TREATMENTS.map((value) => ({ value, label: t(`tax.treatments.${value}` as never) }))}
            disabled={Boolean(editing)}
          />
          <Input label={t('tax.fields.reportingCategory')} value={reportingCategory} onChange={(e) => setReportingCategory(e.target.value)} />
          {!editing ? (
            <>
              <Input label={t('tax.fields.rate')} value={ratePercent} onChange={(e) => setRatePercent(e.target.value)} dir="ltr" />
              <Input label={t('tax.fields.effectiveDate')} type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} dir="ltr" />
            </>
          ) : null}
          <Input label={t('tax.fields.outputAccount')} value={outputAccountId} onChange={(e) => setOutputAccountId(e.target.value)} dir="ltr" />
          <Input label={t('tax.fields.inputAccount')} value={inputAccountId} onChange={(e) => setInputAccountId(e.target.value)} dir="ltr" />
          {editing ? (
            <Select
              label={t('tax.fields.active')}
              value={isActive ? 'yes' : 'no'}
              onChange={(e) => setIsActive(e.target.value === 'yes')}
              options={[{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }]}
            />
          ) : null}
        </div>
        <ModalActions>
          <Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button disabled={createState.isLoading || updateState.isLoading} onClick={() => void save()}>{t('common.save')}</Button>
        </ModalActions>
      </Modal>
    </>
  )
}
