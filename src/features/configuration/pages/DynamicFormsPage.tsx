import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import {
  useActivateFormSchemaMutation,
  useCreateFormSchemaMutation,
  useGetFormSchemasQuery,
} from '@/features/configuration/api/configurationApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type FormRow = {
  id: string
  code: string
  nameEn: string
  nameAr?: string
  moduleKey: string
  version: number
  status: string
  fields: unknown[]
}

export function DynamicFormsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('configuration.forms.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const canManage = can(PERMISSIONS.formsManage)
  const [code, setCode] = useState('CUSTOMER_EXTRA')
  const [nameEn, setNameEn] = useState('Customer extra fields')
  const [nameAr, setNameAr] = useState('حقول عميل إضافية')
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const query = useGetFormSchemasQuery(
    { page: 1, pageSize: 50, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createForm, createState] = useCreateFormSchemaMutation()
  const [activateForm] = useActivateFormSchemaMutation()

  const columns: DataTableColumn<FormRow>[] = [
    { id: 'code', header: t('common.code'), cell: (row) => <span dir="ltr">{row.code}</span> },
    {
      id: 'name',
      header: t('common.name'),
      cell: (row) => (
        <>
          <p>{row.nameEn}</p>
          {row.nameAr ? <p className="text-muted text-xs">{row.nameAr}</p> : null}
        </>
      ),
    },
    { id: 'module', header: t('configuration.fields.module'), cell: (row) => row.moduleKey },
    { id: 'fields', header: t('configuration.fields.fieldCount'), cell: (row) => String(row.fields?.length ?? 0) },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        canManage && row.status !== 'active' ? (
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              try {
                await activateForm(row.id).unwrap()
                setMessage(t('configuration.forms.activated'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.actions.activate')}
          </Button>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader title={t('configuration.forms.title')} description={t('configuration.forms.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {canManage ? (
        <section className="border-line bg-surface mb-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-3">
          <Input label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" />
          <Input label={t('configuration.fields.nameEn')} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          <Input label={t('configuration.fields.nameAr')} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          <Button
            type="button"
            className="md:col-span-3"
            disabled={createState.isLoading}
            onClick={async () => {
              setError(undefined)
              try {
                await createForm({
                  organizationId: organizationScope.organizationId,
                  code,
                  nameEn,
                  nameAr,
                  moduleKey: 'CUSTOMER',
                  fields: [
                    {
                      key: 'trade_name',
                      fieldType: 'text',
                      labelEn: 'Trade name',
                      labelAr: 'الاسم التجاري',
                      required: true,
                    },
                    {
                      key: 'tax_id',
                      fieldType: 'text',
                      labelEn: 'Tax ID',
                      labelAr: 'الرقم الضريبي',
                      statutory: true,
                      required: true,
                    },
                    {
                      key: 'limit',
                      fieldType: 'number',
                      labelEn: 'Credit limit',
                      labelAr: 'حد الائتمان',
                      formula: 'value * 1',
                    },
                  ],
                }).unwrap()
                setMessage(t('configuration.forms.created'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('configuration.forms.create')}
          </Button>
        </section>
      ) : null}

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('configuration.forms.empty')}
      >
        {(data) => <DataTable columns={columns} rows={data.items as FormRow[]} rowKey={(row) => row.id} />}
      </QueryState>
    </>
  )
}
