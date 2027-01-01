import { useParams } from 'react-router'
import { appConfig } from '@/config/app.config'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { PERMISSIONS } from '@/app/router/access'
import { Input, Select } from '@/components/ui/Input'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useChangeEmployeeStatusMutation,
  useGetEmployeeDocumentsQuery,
  useGetEmployeeQuery,
  useLinkEmployeeUserMutation,
  useUnlinkEmployeeUserMutation,
  useUpdateEmployeeMutation,
} from '@/features/hr/api/hrApi'
import { employmentStatusOptions, hrDocumentStatusOptions } from '@/features/hr/statusOptions'
import { useGetUsersQuery } from '@/features/users/api/usersApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { useState } from 'react'

export function EmployeeDetailsPage() {
  const { t } = useTranslation()
  const { employeeId = '' } = useParams()
  const { can } = usePermissions()
  const query = useGetEmployeeQuery(employeeId, { skip: !employeeId })
  const documents = useGetEmployeeDocumentsQuery(
    { employeeId },
    { skip: !employeeId || !can(PERMISSIONS.hrEmployeeDocumentView) },
  )
  const [changeStatus] = useChangeEmployeeStatusMutation()
  const [updateEmployee] = useUpdateEmployeeMutation()
  const [linkEmployeeUser] = useLinkEmployeeUserMutation()
  const [unlinkEmployeeUser] = useUnlinkEmployeeUserMutation()
  const [error, setError] = useState<string | undefined>()
  const [terminationOpen, setTerminationOpen] = useState(false)
  const [terminationError, setTerminationError] = useState<string | undefined>()
  const [terminating, setTerminating] = useState(false)
  const [linkUserId, setLinkUserId] = useState('')
  const [createLoginEmail, setCreateLoginEmail] = useState('')
  const [createLoginPassword, setCreateLoginPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const canLinkLogin = can(PERMISSIONS.hrEmployeeUpdate) && can(PERMISSIONS.usersView) && can(PERMISSIONS.usersUpdate)
  const canCreateLogin = can(PERMISSIONS.hrEmployeeUpdate) && can(PERMISSIONS.usersCreate)
  const usersQuery = useGetUsersQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE },
    { skip: !canLinkLogin || Boolean(query.data?.userId) },
  )

  useDocumentTitle(
    query.data
      ? [query.data.firstName, query.data.middleName, query.data.lastName].filter(Boolean).join(' ')
      : t('hr.employees.title'),
  )

  const terminateEmployee = async () => {
    setTerminationError(undefined)
    setTerminating(true)
    try {
      await changeStatus({ id: employeeId, status: 'terminated' }).unwrap()
      setTerminationOpen(false)
    } catch (caught) {
      setTerminationError(normalizeApiError(caught).message)
    } finally {
      setTerminating(false)
    }
  }

  return (
    <>
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={() => false}
        emptyTitle={t('hr.employees.emptyTitle')}
        emptyDescription={t('hr.employees.emptyDescription')}
      >
        {(employee) => (
          <div className="grid gap-6">
            <PageHeader
              title={[employee.firstName, employee.middleName, employee.lastName]
                .filter(Boolean)
                .join(' ')}
              description={employee.employeeNumber}
              back={{
                to: appConfig.routes.hrEmployees,
                label: t('common.backTo', { name: t('navigation.hrEmployees') }),
              }}
              action={
                can(PERMISSIONS.hrEmployeeStatusManage) ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        void changeStatus({ id: employee.id, status: 'on_leave' })
                          .unwrap()
                          .catch((err) => setError(normalizeApiError(err).message))
                      }
                    >
                      {t('hr.employees.markOnLeave')}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        void changeStatus({ id: employee.id, status: 'active' })
                          .unwrap()
                          .catch((err) => setError(normalizeApiError(err).message))
                      }
                    >
                      {t('hr.employees.markActive')}
                    </Button>
                    {!['TERMINATED', 'RESIGNED', 'RETIRED'].includes(String(employee.status ?? '').toUpperCase()) &&
                    (!employee.userId || can(PERMISSIONS.usersDeactivate)) ? (
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => {
                          setTerminationError(undefined)
                          setTerminationOpen(true)
                        }}
                      >
                        {t('hr.employees.terminate')}
                      </Button>
                    ) : null}
                  </div>
                ) : undefined
              }
            />
            <div className="border-line bg-surface grid gap-3 rounded-lg border p-5 sm:grid-cols-2">
              <p>
                <span className="text-muted text-sm">{t('common.status')}</span>
                <br />
                <StatusBadge value={employee.status} options={employmentStatusOptions} />
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.employmentType')}</span>
                <br />
                {employee.employmentType}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.workEmail')}</span>
                <br />
                <span dir="ltr">{employee.workEmail ?? '—'}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.employees.sections.login')}</span>
                <br />
                {employee.userId
                  ? t('hr.employees.linkedLoginNotice')
                  : t('hr.employees.noLoginNotice')}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.workPhone')}</span>
                <br />
                <span dir="ltr">{employee.workPhone ?? '—'}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.personalEmail')}</span>
                <br />
                <span dir="ltr">{String(employee.personalEmail ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.hireDate')}</span>
                <br />
                <span dir="ltr">{employee.hireDate ?? '—'}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.department')}</span>
                <br />
                {employee.departmentId ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.position')}</span>
                <br />
                {employee.positionId ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.manager')}</span>
                <br />
                {employee.managerEmployeeId ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.costCenter')}</span>
                <br />
                {employee.costCenter ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.employmentContractNumber')}</span>
                <br />
                {employee.employmentContractNumber ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.contractExpiryDate')}</span>
                <br />
                <span dir="ltr">{employee.contractExpiryDate ?? '—'}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.probationEndsAt')}</span>
                <br />
                <span dir="ltr">{employee.probationEndsAt?.slice(0, 10) ?? '—'}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.basicSalary')}</span>
                <br />
                <span dir="ltr">{String(employee.basicSalary ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.allowanceAmount')}</span>
                <br />
                <span dir="ltr">{String(employee.allowanceAmount ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.paymentFrequency')}</span>
                <br />
                {employee.paymentFrequency ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.commissionPlan')}</span>
                <br />
                {employee.commissionPlanId ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.leavePolicy')}</span>
                <br />
                {employee.leavePolicyId ?? '—'}
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.passportNumber')}</span>
                <br />
                <span dir="ltr">{String(employee.passportNumber ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.visaNumber')}</span>
                <br />
                <span dir="ltr">{String(employee.visaNumber ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.bankName')}</span>
                <br />
                <span dir="ltr">{String(employee.bankName ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.iban')}</span>
                <br />
                <span dir="ltr">{String(employee.iban ?? '—')}</span>
              </p>
              <p>
                <span className="text-muted text-sm">{t('hr.fields.wpsPersonId')}</span>
                <br />
                <span dir="ltr">{String(employee.wpsPersonId ?? '—')}</span>
              </p>
            </div>
            {!employee.userId && (canCreateLogin || canLinkLogin) ? (
              <section className="border-line bg-surface grid gap-3 rounded-lg border p-5">
                <h2 className="text-ink text-lg font-semibold">{t('hr.employees.sections.login')}</h2>
                <p className="text-muted text-sm">{t('hr.employees.createLoginLaterHint')}</p>
                {canCreateLogin ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label={t('hr.fields.workEmail')}
                      type="email"
                      value={createLoginEmail || employee.workEmail || ''}
                      onChange={(event) => setCreateLoginEmail(event.target.value)}
                    />
                    <Input
                      label={t('hr.fields.password')}
                      type="password"
                      autoComplete="new-password"
                      value={createLoginPassword}
                      onChange={(event) => setCreateLoginPassword(event.target.value)}
                      hint={t('hr.employees.passwordHint')}
                    />
                    <div>
                      <Button
                        type="button"
                        loading={loginBusy}
                        onClick={() => {
                          const email = (createLoginEmail || employee.workEmail || '').trim()
                          if (!email || !createLoginPassword) {
                            setError(t('hr.employees.validation.loginRequired'))
                            return
                          }
                          setError(undefined)
                          setLoginBusy(true)
                          void updateEmployee({
                            id: employee.id,
                            body: {
                              workEmail: email,
                              createLoginAccount: true,
                              password: createLoginPassword,
                            },
                          })
                            .unwrap()
                            .then(() => {
                              setCreateLoginPassword('')
                            })
                            .catch((caught) => setError(normalizeApiError(caught).message))
                            .finally(() => setLoginBusy(false))
                        }}
                      >
                        {t('hr.employees.createLoginAccount')}
                      </Button>
                    </div>
                  </div>
                ) : null}
                {canLinkLogin ? (
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <Select
                      label={t('hr.employees.linkExistingAccount')}
                      value={linkUserId}
                      onChange={(event) => setLinkUserId(event.target.value)}
                      options={[
                        { value: '', label: t('hr.employees.selectUserAccount') },
                        ...(usersQuery.data?.items ?? []).map((user) => ({
                          value: user.id,
                          label: `${user.name} (${user.email})`,
                        })),
                      ]}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      loading={loginBusy}
                      onClick={() => {
                        if (!linkUserId) {
                          setError(t('hr.employees.validation.linkUserRequired'))
                          return
                        }
                        setError(undefined)
                        setLoginBusy(true)
                        void linkEmployeeUser({ id: employee.id, userId: linkUserId })
                          .unwrap()
                          .then(() => setLinkUserId(''))
                          .catch((caught) => setError(normalizeApiError(caught).message))
                          .finally(() => setLoginBusy(false))
                      }}
                    >
                      {t('hr.employees.linkAccount')}
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}
            {employee.userId && can(PERMISSIONS.hrEmployeeUpdate) ? (
              <section className="border-line bg-surface grid gap-3 rounded-lg border p-5">
                <h2 className="text-ink text-lg font-semibold">{t('hr.employees.sections.login')}</h2>
                <p className="text-muted text-sm">{t('hr.employees.unlinkAccountHint')}</p>
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={loginBusy}
                    onClick={() => {
                      setError(undefined)
                      setLoginBusy(true)
                      void unlinkEmployeeUser(employee.id)
                        .unwrap()
                        .catch((caught) => setError(normalizeApiError(caught).message))
                        .finally(() => setLoginBusy(false))
                    }}
                  >
                    {t('hr.employees.unlinkAccount')}
                  </Button>
                </div>
              </section>
            ) : null}
            {error ? (
              <p role="alert" className="text-danger text-sm">
                {error}
              </p>
            ) : null}
            {can(PERMISSIONS.hrEmployeeDocumentView) ? (
              <section className="grid gap-3">
                <h2 className="text-ink text-lg font-semibold">{t('hr.documents.title')}</h2>
                <QueryState
                  data={documents.data}
                  isLoading={documents.isLoading}
                  isFetching={documents.isFetching && !documents.isLoading}
                  error={documents.error}
                  onRetry={documents.refetch}
                  isEmpty={(data) => !Array.isArray(data.items) || data.items.length === 0}
                  emptyTitle={t('hr.documents.empty')}
                >
                  {(data) => (
                    <ul className="border-line bg-surface divide-line divide-y rounded-lg border">
                      {data.items.map((doc) => (
                        <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                          <div>
                            <p className="font-medium">{doc.documentType}</p>
                            <p className="text-muted" dir="ltr">
                              {doc.originalFilename}
                            </p>
                          </div>
                          <StatusBadge value={doc.status} options={hrDocumentStatusOptions} />
                        </li>
                      ))}
                    </ul>
                  )}
                </QueryState>
              </section>
            ) : null}
          </div>
        )}
      </QueryState>
      {query.data ? (
        <Modal
          open={terminationOpen}
          onClose={() => {
            if (!terminating) setTerminationOpen(false)
          }}
          title={t('hr.employees.terminationTitle')}
          description={t('hr.employees.terminationDescription')}
        >
          <div className="grid gap-4">
            {terminationError ? <Alert tone="danger">{terminationError}</Alert> : null}
            <p className="text-muted text-sm">{t('hr.employees.terminationNotice')}</p>
            <ModalActions>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setTerminationOpen(false)}
                disabled={terminating}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={terminating}
                onClick={() => void terminateEmployee()}
              >
                {t('hr.employees.terminate')}
              </Button>
            </ModalActions>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
