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
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import {
  useApproveEncashmentMutation,
  useCreateEncashmentMutation,
  useGetEncashmentsQuery,
} from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, employeeName, employeeOptions, text } from '@/features/hr-finance/hrFinanceShared'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useGetPayrollPeriodsQuery } from '@/features/payroll/api/payrollApi'
import { useGetLeaveTypesQuery } from '@/features/workforce/api/workforceApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function EncashmentsPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.encashments.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    employeeId: '',
    leaveTypeId: '',
    payrollPeriodId: '',
    days: '1.00',
    dailyRate: '',
  })
  const query = useGetEncashmentsQuery({ page: 1, pageSize: 50 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, status: 'active', organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const leaveTypes = useGetLeaveTypesQuery({ page: 1, pageSize: 100 })
  const periods = useGetPayrollPeriodsQuery({ page: 1, pageSize: 100 })
  const [createEncashment, createState] = useCreateEncashmentMutation()
  const [approveEncashment] = useApproveEncashmentMutation()
  const employeeRows = employees.data?.items ?? []

  return (
    <>
      <PageHeader
        title={t('hrFinance.encashments.title')}
        description={t('hrFinance.encashments.description')}
        action={
          can(PERMISSIONS.hrEncashmentManage) ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t('hrFinance.encashments.create')}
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
        emptyTitle={t('hrFinance.encashments.emptyTitle')}
        emptyDescription={t('hrFinance.encashments.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hrFinance.columns.employee')}</TH>
                  <TH>{t('hrFinance.fields.days')}</TH>
                  <TH>{t('hrFinance.columns.amount')}</TH>
                  <TH>{t('hrFinance.columns.status')}</TH>
                  <TH>{t('hrFinance.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{employeeName(employeeRows, row.employeeId)}</TD>
                    <TD>{text(row.days)}</TD>
                    <TD>
                      {text(row.amount)} {text(row.currency)}
                    </TD>
                    <TD>{text(row.status)}</TD>
                    <TD>
                      {can(PERMISSIONS.leaveApprove) && String(row.status) === 'draft' ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void approveEncashment(String(row.id))
                              .unwrap()
                              .catch((caught) => setError(normalizeApiError(caught).message))
                          }
                        >
                          {t('hrFinance.actions.approve')}
                        </Button>
                      ) : (
                        '—'
                      )}
                    </TD>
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
        title={t('hrFinance.encashments.create')}
        description={t('hrFinance.encashments.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setError(null)
            void createEncashment({
              ...form,
              payrollPeriodId: form.payrollPeriodId || undefined,
              organizationId: organizationScope.organizationId,
            })
              .unwrap()
              .then(() => setOpen(false))
              .catch((caught) => setError(normalizeApiError(caught).message))
          }}
        >
          <Select
            label={t('hrFinance.columns.employee')}
            required
            value={form.employeeId}
            onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
            options={employeeOptions(employeeRows, t('hrFinance.fields.select'))}
          />
          <Select
            label={t('hrFinance.fields.leaveType')}
            required
            value={form.leaveTypeId}
            onChange={(e) => setForm((f) => ({ ...f, leaveTypeId: e.target.value }))}
            options={[
              { value: '', label: t('hrFinance.fields.select') },
              ...asRows(leaveTypes.data).map((leaveType) => ({
                value: String(leaveType.id),
                label: text(leaveType.name ?? leaveType.code),
              })),
            ]}
          />
          <Select
            label={t('hrFinance.fields.period')}
            value={form.payrollPeriodId}
            onChange={(e) => setForm((f) => ({ ...f, payrollPeriodId: e.target.value }))}
            options={[
              { value: '', label: t('hrFinance.fields.select') },
              ...asRows(periods.data).map((period) => ({
                value: String(period.id),
                label: text(period.name),
              })),
            ]}
          />
          <Input label={t('hrFinance.fields.days')} numeric="decimal" value={form.days} onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))} required />
          <Input label={t('hrFinance.fields.dailyRate')} numeric="decimal" value={form.dailyRate} onChange={(e) => setForm((f) => ({ ...f, dailyRate: e.target.value }))} required />
          <p className="text-muted text-sm">{t('hrFinance.encashments.manualRate')}</p>
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          <ModalActions>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={createState.isLoading}>
              {t('common.save')}
            </Button>
          </ModalActions>
        </form>
      </Modal>
    </>
  )
}
