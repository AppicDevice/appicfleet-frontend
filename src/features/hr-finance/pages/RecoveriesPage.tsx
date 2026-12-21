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
  useApproveRecoveryMutation,
  useCancelRecoveryMutation,
  useCreateRecoveryMutation,
  useDisputeRecoveryMutation,
  useGetRecoveriesQuery,
} from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, employeeName, employeeOptions, text } from '@/features/hr-finance/hrFinanceShared'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function RecoveriesPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('hrFinance.recoveries.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    employeeId: '',
    sourceType: 'manual',
    sourceId: '',
    originalAmount: '',
    installmentAmount: '',
    evidenceNote: '',
    employeeAcknowledged: false,
  })
  const query = useGetRecoveriesQuery({ page: 1, pageSize: 50 })
  const employees = useGetEmployeesQuery(
    { page: 1, pageSize: 100, status: 'active', organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )
  const [createRecovery, createState] = useCreateRecoveryMutation()
  const [approveRecovery] = useApproveRecoveryMutation()
  const [disputeRecovery] = useDisputeRecoveryMutation()
  const [cancelRecovery] = useCancelRecoveryMutation()
  const employeeRows = employees.data?.items ?? []

  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('hrFinance.recoveries.title')}
        description={t('hrFinance.recoveries.description')}
        action={
          can(PERMISSIONS.hrRecoveryManage) ? (
            <Button type="button" onClick={() => setOpen(true)}>
              {t('hrFinance.recoveries.create')}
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
        emptyTitle={t('hrFinance.recoveries.emptyTitle')}
        emptyDescription={t('hrFinance.recoveries.emptyDescription')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-hidden rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('hrFinance.columns.number')}</TH>
                  <TH>{t('hrFinance.columns.employee')}</TH>
                  <TH>{t('hrFinance.columns.source')}</TH>
                  <TH>{t('hrFinance.columns.remaining')}</TH>
                  <TH>{t('hrFinance.columns.status')}</TH>
                  <TH>{t('hrFinance.columns.actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {asRows(data).map((row) => (
                  <TR key={String(row.id)}>
                    <TD>{text(row.recoveryNumber)}</TD>
                    <TD>{employeeName(employeeRows, row.employeeId)}</TD>
                    <TD>
                      {text(row.sourceType)} {text(row.sourceReference ?? row.sourceId)}
                    </TD>
                    <TD>
                      {text(row.remainingAmount)} {text(row.currency)}
                    </TD>
                    <TD>{text(row.status)}</TD>
                    <TD>
                      <div className="flex flex-wrap gap-2">
                        {can(PERMISSIONS.hrRecoveryApprove) &&
                        ['pending_approval', 'disputed', 'draft'].includes(String(row.status)) ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              void run(() =>
                                approveRecovery({
                                  id: String(row.id),
                                  body: { resolveDispute: String(row.status) === 'disputed' },
                                }).unwrap(),
                              )
                            }
                          >
                            {t('hrFinance.actions.approve')}
                          </Button>
                        ) : null}
                        {can(PERMISSIONS.hrRecoveryManage) && String(row.status) === 'pending_approval' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void run(() =>
                                disputeRecovery({
                                  id: String(row.id),
                                  body: { disputedAmount: String(row.originalAmount), note: 'Employee dispute' },
                                }).unwrap(),
                              )
                            }
                          >
                            {t('hrFinance.actions.dispute')}
                          </Button>
                        ) : null}
                        {can(PERMISSIONS.hrRecoveryApprove) &&
                        ['pending_approval', 'approved', 'disputed'].includes(String(row.status)) ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void run(() => cancelRecovery(String(row.id)).unwrap())}
                          >
                            {t('hrFinance.actions.cancel')}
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
        title={t('hrFinance.recoveries.create')}
        description={t('hrFinance.recoveries.description')}
        size="medium"
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await createRecovery({
                ...form,
                installmentAmount: form.installmentAmount || form.originalAmount,
                organizationId: organizationScope.organizationId,
              }).unwrap()
              setOpen(false)
            })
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
            label={t('hrFinance.fields.sourceType')}
            value={form.sourceType}
            onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
            options={[
              { value: 'fine', label: t('hrFinance.recoveries.sources.fine') },
              { value: 'toll', label: t('hrFinance.recoveries.sources.toll') },
              { value: 'expense', label: t('hrFinance.recoveries.sources.expense') },
              { value: 'asset', label: t('hrFinance.recoveries.sources.asset') },
              { value: 'manual', label: t('hrFinance.recoveries.sources.manual') },
            ]}
          />
          <Input label={t('hrFinance.fields.sourceId')} value={form.sourceId} onChange={(e) => setForm((f) => ({ ...f, sourceId: e.target.value }))} required />
          <Input label={t('hrFinance.fields.originalAmount')} numeric="decimal" value={form.originalAmount} onChange={(e) => setForm((f) => ({ ...f, originalAmount: e.target.value }))} required />
          <Input label={t('hrFinance.fields.installmentAmount')} numeric="decimal" value={form.installmentAmount} onChange={(e) => setForm((f) => ({ ...f, installmentAmount: e.target.value }))} />
          <Input label={t('hrFinance.fields.evidence')} value={form.evidenceNote} onChange={(e) => setForm((f) => ({ ...f, evidenceNote: e.target.value }))} />
          <label className="text-ink flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.employeeAcknowledged}
              onChange={(e) => setForm((f) => ({ ...f, employeeAcknowledged: e.target.checked }))}
            />
            {t('hrFinance.fields.acknowledged')}
          </label>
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
