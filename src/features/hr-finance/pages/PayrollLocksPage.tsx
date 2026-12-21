import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetPayrollLocksQuery, useLockPayrollInputsMutation } from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, text } from '@/features/hr-finance/hrFinanceShared'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function PayrollLocksPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.locks.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({ organizationId: organizationScope.organizationId })
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ legalEntityId: '', periodStart: '', periodEnd: '' })
  const query = useGetPayrollLocksQuery()
  const [lockInputs, lockState] = useLockPayrollInputsMutation()
  const entityName = (id: unknown) =>
    legalEntities.options.find((option) => option.value === id)?.label ?? text(id)

  return (
    <>
      <PageHeader
        title={t('hrFinance.locks.title')}
        description={t('hrFinance.locks.description')}
        action={
          can(PERMISSIONS.attendanceApprove) ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t('hrFinance.locks.create')}
            </Button>
          ) : undefined
        }
      />
      {error && !open ? (
        <div className="mb-3">
          <Alert tone="danger">{tm(error)}</Alert>
        </div>
      ) : null}
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => asRows(data).length === 0}
        emptyTitle={t('hrFinance.locks.emptyTitle')}
        emptyDescription={t('hrFinance.locks.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hr.fields.legalEntity')}</TH>
                  <TH>{t('hrFinance.fields.periodStart')}</TH>
                  <TH>{t('hrFinance.fields.periodEnd')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{entityName(row.legalEntityId)}</TD>
                    <TD>{text(row.periodStart)}</TD>
                    <TD>{text(row.periodEnd)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </QueryState>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('hrFinance.locks.create')}
        description={t('hrFinance.locks.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setError(null)
            void lockInputs({ ...form, organizationId: organizationScope.organizationId })
              .unwrap()
              .then(() => setOpen(false))
              .catch((caught) => setError(normalizeApiError(caught).message))
          }}
        >
          <Select
            label={t('hr.fields.legalEntity')}
            required
            value={form.legalEntityId}
            onChange={(e) => setForm((f) => ({ ...f, legalEntityId: e.target.value }))}
            options={[
              { value: '', label: t('hrFinance.fields.select') },
              ...legalEntities.options,
            ]}
          />
          <Input
            label={t('hrFinance.fields.periodStart')}
            type="date"
            value={form.periodStart}
            onChange={(e) => setForm((f) => ({ ...f, periodStart: e.target.value }))}
            required
          />
          <Input
            label={t('hrFinance.fields.periodEnd')}
            type="date"
            value={form.periodEnd}
            onChange={(e) => setForm((f) => ({ ...f, periodEnd: e.target.value }))}
            required
          />
          <p className="text-muted text-sm">{t('hrFinance.locks.notice')}</p>
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={lockState.isLoading}>
              {t('common.save')}
            </Button>
          </ModalActions>
        </form>
      </Modal>
    </>
  )
}
