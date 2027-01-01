import { useEffect, useState } from 'react'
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
  useApproveSettlementMutation,
  useCreateSettlementMutation,
  useGetSettlementPreviewQuery,
  useGetSettlementsQuery,
  usePostSettlementMutation,
} from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, employeeName, employeeOptions, text } from '@/features/hr-finance/hrFinanceShared'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

const EMPTY = {
  employeeId: '',
  reason: 'resignation',
  lastWorkingDate: '',
  outstandingSalary: '0.00',
  eligibleCommission: '0.00',
  approvedReimbursements: '0.00',
  leaveEncashment: '0.00',
  gratuityAmount: '0.00',
  outstandingAdvances: '0.00',
  authorizedRecoveries: '0.00',
  assetClearance: false,
  cashierClearance: false,
  payrollAlreadySettled: false,
  notes: '',
}

export function SettlementsPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.settlements.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const query = useGetSettlementsQuery({ page: 1, pageSize: 50 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createSettlement, createState] = useCreateSettlementMutation()
  const [approveSettlement] = useApproveSettlementMutation()
  const [postSettlement] = usePostSettlementMutation()
  const employeeRows = employees.data?.items ?? []
  const preview = useGetSettlementPreviewQuery(
    {
      employeeId: form.employeeId,
      payrollAlreadySettled: form.payrollAlreadySettled,
      organizationId: organizationScope.organizationId,
      lastWorkingDate: form.lastWorkingDate || undefined,
    },
    { skip: !open || !form.employeeId },
  )

  useEffect(() => {
    if (!preview.data) return
    setForm((current) => ({
      ...current,
      outstandingSalary: String(preview.data?.outstandingSalary ?? current.outstandingSalary),
      eligibleCommission: String(preview.data?.eligibleCommission ?? current.eligibleCommission),
      approvedReimbursements: String(
        preview.data?.approvedReimbursements ?? current.approvedReimbursements,
      ),
      leaveEncashment: String(preview.data?.leaveEncashment ?? current.leaveEncashment),
      outstandingAdvances: String(preview.data?.outstandingAdvances ?? current.outstandingAdvances),
      authorizedRecoveries: String(
        preview.data?.authorizedRecoveries ?? current.authorizedRecoveries,
      ),
      gratuityAmount: String(preview.data?.gratuityAmount ?? current.gratuityAmount),
    }))
  }, [preview.data])

  const moneyField = (key: keyof typeof EMPTY, label: string, readOnly = false) => (
    <Input
      label={label}
      numeric="decimal"
      value={String(form[key])}
      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      required
      readOnly={readOnly}
    />
  )

  return (
    <>
      <PageHeader
        title={t('hrFinance.settlements.title')}
        description={t('hrFinance.settlements.description')}
        action={
          can(PERMISSIONS.hrSettlementManage) ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t('hrFinance.settlements.create')}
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
        emptyTitle={t('hrFinance.settlements.emptyTitle')}
        emptyDescription={t('hrFinance.settlements.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hrFinance.columns.number')}</TH>
                  <TH>{t('hrFinance.columns.employee')}</TH>
                  <TH>{t('hrFinance.columns.amount')}</TH>
                  <TH>{t('hrFinance.columns.status')}</TH>
                  <TH>{t('hrFinance.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{text(row.settlementNumber)}</TD>
                    <TD>{employeeName(employeeRows, row.employeeId)}</TD>
                    <TD>
                      {text(row.netPayable)} {text(row.currency)}
                    </TD>
                    <TD>{text(row.status)}</TD>
                    <TD>
                      <div className="flex flex-wrap gap-2">
                        {can(PERMISSIONS.hrSettlementApprove) &&
                        (String(row.status) === 'draft' || String(row.status) === 'hr_approved') ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              void approveSettlement(String(row.id))
                                .unwrap()
                                .catch((caught) => setError(normalizeApiError(caught).message))
                            }
                          >
                            {String(row.status) === 'hr_approved'
                              ? t('hrFinance.settlements.legalApprove')
                              : t('hrFinance.settlements.hrApprove')}
                          </Button>
                        ) : null}
                        {can(PERMISSIONS.hrSettlementApprove) && String(row.status) === 'approved' ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              void postSettlement(String(row.id))
                                .unwrap()
                                .catch((caught) => setError(normalizeApiError(caught).message))
                            }
                          >
                            {t('hrFinance.actions.post')}
                          </Button>
                        ) : null}
                      </div>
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
        title={t('hrFinance.settlements.create')}
        description={t('hrFinance.settlements.description')}
        size="wide"
      >
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            setError(null)
            void createSettlement({
              ...form,
              lastWorkingDate: `${form.lastWorkingDate}T00:00:00.000Z`,
              organizationId: organizationScope.organizationId,
            })
              .unwrap()
              .then(() => {
                setOpen(false)
                setForm(EMPTY)
              })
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
            label={t('hrFinance.fields.reason')}
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            options={[
              { value: 'resignation', label: t('hrFinance.settlements.reasons.resignation') },
              { value: 'termination', label: t('hrFinance.settlements.reasons.termination') },
              { value: 'expiry', label: t('hrFinance.settlements.reasons.expiry') },
            ]}
          />
          <Input
            label={t('hrFinance.fields.lastWorkingDate')}
            type="date"
            value={form.lastWorkingDate}
            onChange={(e) => setForm((f) => ({ ...f, lastWorkingDate: e.target.value }))}
            required
          />
          {moneyField('outstandingSalary', t('hrFinance.fields.outstandingSalary'), true)}
          {moneyField('eligibleCommission', t('hrFinance.fields.eligibleCommission'), true)}
          {moneyField('approvedReimbursements', t('hrFinance.fields.approvedReimbursements'), true)}
          {moneyField('leaveEncashment', t('hrFinance.fields.leaveEncashment'), true)}
          {moneyField('gratuityAmount', t('hrFinance.fields.gratuityAmount'))}
          {moneyField('outstandingAdvances', t('hrFinance.fields.outstandingAdvances'), true)}
          {moneyField('authorizedRecoveries', t('hrFinance.fields.authorizedRecoveries'), true)}
          <label className="text-ink flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.assetClearance} onChange={(e) => setForm((f) => ({ ...f, assetClearance: e.target.checked }))} />
            {t('hrFinance.fields.assetClearance')}
          </label>
          <label className="text-ink flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.cashierClearance} onChange={(e) => setForm((f) => ({ ...f, cashierClearance: e.target.checked }))} />
            {t('hrFinance.fields.cashierClearance')}
          </label>
          <label className="text-ink flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={form.payrollAlreadySettled} onChange={(e) => setForm((f) => ({ ...f, payrollAlreadySettled: e.target.checked }))} />
            {t('hrFinance.fields.payrollAlreadySettled')}
          </label>
          <p className="text-muted text-sm sm:col-span-2">{t('hrFinance.settlements.manualNotice')}</p>
          {preview.error ? (
            <div className="sm:col-span-2">
              <Alert tone="danger">{tm(normalizeApiError(preview.error).message)}</Alert>
            </div>
          ) : null}
          {error ? (
            <div className="sm:col-span-2">
              <Alert tone="danger">{tm(error)}</Alert>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <ModalActions>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={createState.isLoading}>
                {t('common.save')}
              </Button>
            </ModalActions>
          </div>
        </form>
      </Modal>
    </>
  )
}
