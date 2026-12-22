import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { PERMISSIONS } from '@/app/router/access'
import { appConfig } from '@/config/app.config'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { FieldGrid, FormErrorBoundary, Section } from '@/features/contracts/components/ContractFormFields'
import type { ContractDetail, ContractWriteBody } from '@/features/contracts/schemas/contract.schema'
import {
  emptyNrcForm,
  hydrateNrc,
  nrcDetails,
  nrcWindow,
  validateNrc,
  NRC_REASON_KEYS,
  NRC_REASONS,
  type NrcFormState,
} from '@/features/contracts/utils/nrcFormState'
import type { CustomerCreatePayload } from '@/features/customers/schemas/customer.schema'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { browserTimeZone } from '@/utils/browserTime'

type Props = {
  open: boolean
  contract?: ContractDetail
  onClose: () => void
  onSubmit: (body: ContractWriteBody, contractId?: string) => Promise<ContractDetail>
}

function employeeLabel(employee: {
  firstName: string
  middleName?: string | null
  lastName: string
}) {
  return [employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(' ')
}

export function ContractNrcFormDialog({ open, contract, onClose, onSubmit }: Props) {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  const organizations = useOrganizationOptions()
  const [organizationId, setOrganizationId] = useState(contract?.organizationId ?? '')
  const branches = useBranchOptions({ organizationId: organizationId || undefined })
  const needsOrganization = !contract && organizations.required && !organizationId
  const canViewEmployees = can(PERMISSIONS.hrEmployeeView)
  const locked = contract?.status === 'active'

  const [form, setForm] = useState<NrcFormState>(() =>
    contract
      ? hydrateNrc(contract.details, contract.startsAt, contract.endsAt, browserTimeZone(), {
          staffDriverEmployeeId: contract.staffDriverEmployeeId,
          driverName: contract.driverName,
          vehicleId: contract.currentVehicleId,
        })
      : emptyNrcForm(),
  )
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const dirty = useRef(false)

  const timeZone = browserTimeZone()
  const period = useMemo(() => {
    const window = nrcWindow(form, timeZone)
    if (!window) return undefined
    return { startsAt: window.start.toISOString(), endsAt: window.end.toISOString() }
  }, [form.startDate, form.startTime, form.endDate, form.endTime, timeZone])

  const vehiclesQuery = useGetVehiclesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'available',
      sort: 'plateNumber',
      order: 'asc',
      ...(period ? { availableFrom: period.startsAt, availableTo: period.endsAt } : {}),
    },
    { skip: !open || needsOrganization || (!locked && !period) },
  )
  const staffDrivers = useGetEmployeesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      employeeCategory: 'driver',
      status: 'active',
    },
    { skip: !open || needsOrganization || !canViewEmployees },
  )

  const fleet = vehiclesQuery.data?.items ?? []
  const selectedVehicle = fleet.find((item) => item.id === form.vehicleId)

  useEffect(() => {
    if (locked || !form.vehicleId || !period || vehiclesQuery.isFetching || !vehiclesQuery.data) return
    if (!vehiclesQuery.data.items.some((item) => item.id === form.vehicleId)) {
      setForm((current) => ({ ...current, vehicleId: '' }))
    }
  }, [locked, form.vehicleId, period, vehiclesQuery.isFetching, vehiclesQuery.data])

  useEffect(() => {
    if (!contract || dirty.current) return
    setOrganizationId(contract.organizationId)
    setForm(
      hydrateNrc(contract.details, contract.startsAt, contract.endsAt, timeZone, {
        staffDriverEmployeeId: contract.staffDriverEmployeeId,
        driverName: contract.driverName,
        vehicleId: contract.currentVehicleId,
      }),
    )
  }, [contract, timeZone])

  useEffect(() => {
    if (!open || contract) return
    dirty.current = false
    setOrganizationId('')
    setForm(emptyNrcForm())
    setError(undefined)
    setPending(false)
  }, [open, contract])

  function update(patch: Partial<NrcFormState> | ((current: NrcFormState) => NrcFormState)) {
    dirty.current = true
    setForm((current) => (typeof patch === 'function' ? patch(current) : { ...current, ...patch }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(undefined)
    const issue = validateNrc(form, timeZone)
    if (issue) {
      setError(t(issue))
      return
    }
    if (!contract && needsOrganization) {
      setError(t('contracts.form.organizationPlaceholder'))
      return
    }

    const window = nrcWindow(form, timeZone)
    if (!window) {
      setError(t('contracts.nrc.errors.dates'))
      return
    }

    const vehicle = fleet.find((item) => item.id === form.vehicleId)
    const branchId = vehicle?.branchId || contract?.branchId || branches.items[0]?.id
    if (!locked && !contract && !branchId) {
      setError(t('contracts.nrc.errors.branch'))
      return
    }

    const staffName =
      form.staffDriverName.trim() ||
      (() => {
        const selected = (staffDrivers.data?.items ?? []).find(
          (employee) => employee.id === form.staffDriverEmployeeId,
        )
        return selected ? employeeLabel(selected) : ''
      })()

    const working: NrcFormState = {
      ...form,
      staffDriverName: staffName,
    }
    const details = nrcDetails(working)
    const reasonLabel = t(NRC_REASON_KEYS[working.reason as keyof typeof NRC_REASON_KEYS])
    const plate = vehicle?.plateNumber || contract?.currentPlate || working.vehicleId
    const organizationName =
      organizations.options.find((option) => option.value === organizationId)?.label ||
      t('contracts.nrc.internalCustomerName')

    const newCustomer: CustomerCreatePayload | undefined =
      contract || !branchId
        ? undefined
        : ({
            organizationId: organizationId || undefined,
            branchId,
            type: 'corporate',
            customerType: 'organization',
            displayName: organizationName,
            corporate: {
              legalName: organizationName,
              tradeName: organizationName,
            },
          } as CustomerCreatePayload)

    const body: ContractWriteBody = locked
      ? {
          notes: working.remarks.trim() || undefined,
          driverName: staffName || undefined,
          details,
        }
      : {
          organizationId: organizationId || undefined,
          type: 'non_revenue',
          customerId: contract?.customerId,
          newCustomer,
          vehicleId: working.vehicleId,
          startsAt: window.start.toISOString(),
          endsAt: window.end.toISOString(),
          terms: t('contracts.nrc.termsText', {
            reason: reasonLabel,
            driver: staffName || t('common.notSet'),
            plate,
          }),
          driverName: staffName || undefined,
          notes: working.remarks.trim() || undefined,
          details,
        }

    setPending(true)
    try {
      await onSubmit(body, contract?.id)
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    } finally {
      setPending(false)
    }
  }

  const formId = 'nrc-contract-form'
  const vehicleOptions = [
    { value: '', label: t('contracts.form.vehiclePlaceholder') },
    ...fleet
      .filter((item) => !locked || item.id === form.vehicleId)
      .map((item) => ({
        value: item.id,
        label: `${item.plateNumber} · ${item.make} ${item.model}`,
      })),
    ...(form.vehicleId && !fleet.some((item) => item.id === form.vehicleId)
      ? [
          {
            value: form.vehicleId,
            label: contract?.vehicleName || contract?.currentPlate || form.vehicleId,
          },
        ]
      : []),
  ]

  return (
    <Modal
      open={open}
      size="wide"
      title={contract ? t('contracts.editTitle.non_revenue') : t('contracts.createTitle.non_revenue')}
      description={t('contracts.nrc.description')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-muted min-w-0 flex-1 text-xs leading-snug sm:text-sm">
            {locked ? t('contracts.nrc.activeNote') : t('contracts.nrc.savedHint')}
          </p>
          <div className="flex w-full shrink-0 gap-2 sm:w-auto sm:min-w-[17.5rem]">
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 min-w-0 flex-1 sm:min-w-[8.25rem]"
              onClick={onClose}
              disabled={pending}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form={formId}
              loading={pending}
              className="min-h-10 min-w-0 flex-1 sm:min-w-[8.25rem]"
            >
              {contract ? t('common.saveChanges') : t('contracts.submit.non_revenue')}
            </Button>
          </div>
        </div>
      }
    >
      <FormErrorBoundary key={formKey} onReset={() => setFormKey((value) => value + 1)}>
        <form id={formId} className="grid gap-4" onSubmit={(event) => void save(event)} noValidate>
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}

          <Section title={t('contracts.steps.type')} wide>
            <FieldGrid cols={2}>
              <Input label={t('contracts.form.type')} required readOnly value={t('contracts.type.non_revenue')} />
              {organizations.required ? (
                <Select
                  label={t('contracts.form.organization')}
                  value={organizationId}
                  required
                  disabled={Boolean(contract)}
                  onChange={(event) => {
                    dirty.current = true
                    setOrganizationId(event.target.value)
                    update({ vehicleId: '', staffDriverEmployeeId: '', staffDriverName: '' })
                  }}
                  options={[
                    { value: '', label: t('contracts.form.organizationPlaceholder') },
                    ...organizations.options,
                  ]}
                />
              ) : null}
            </FieldGrid>
          </Section>

          <Section
            title={t('contracts.nrc.staffSection')}
            hint={t('contracts.nrc.staffHint')}
            wide
          >
            <Select
              label={t('contracts.form.staffDriver')}
              value={form.staffDriverEmployeeId}
              required
              disabled={locked}
              onChange={(event) => {
                const id = event.target.value
                const selected = (staffDrivers.data?.items ?? []).find((employee) => employee.id === id)
                update({
                  staffDriverEmployeeId: id,
                  staffDriverName: selected ? employeeLabel(selected) : '',
                })
              }}
              options={[
                { value: '', label: t('contracts.form.selectDriver') },
                ...(form.staffDriverEmployeeId &&
                !(staffDrivers.data?.items ?? []).some(
                  (employee) => employee.id === form.staffDriverEmployeeId,
                )
                  ? [
                      {
                        value: form.staffDriverEmployeeId,
                        label: form.staffDriverName || form.staffDriverEmployeeId,
                      },
                    ]
                  : []),
                ...(staffDrivers.data?.items ?? []).map((employee) => ({
                  value: employee.id,
                  label: employeeLabel(employee),
                })),
              ]}
            />
            {form.staffDriverEmployeeId ? (
              <Link
                className="text-brand w-fit text-sm font-medium hover:underline"
                to={`${appConfig.routes.hrEmployees}/${encodeURIComponent(form.staffDriverEmployeeId)}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('contracts.nrc.openEmployee')}
              </Link>
            ) : null}
            {!canViewEmployees ? (
              <p className="text-muted text-sm">{t('contracts.form.staffDriverPermission')}</p>
            ) : staffDrivers.isLoading ? (
              <p className="text-muted text-sm">{t('common.loading')}</p>
            ) : null}
          </Section>

          <Section title={t('contracts.nrc.vehicleSection')} hint={t('contracts.nrc.vehicleHint')} wide>
            <FieldGrid cols={2}>
              <Select
                label={t('contracts.columns.vehicle')}
                value={form.vehicleId}
                required
                disabled={locked || !period}
                onChange={(event) => update({ vehicleId: event.target.value })}
                options={vehicleOptions}
              />
              {selectedVehicle ? (
                <Input
                  label={t('contracts.form.branch')}
                  readOnly
                  value={
                    branches.items.find((branch) => branch.id === selectedVehicle.branchId)?.name ?? ''
                  }
                />
              ) : null}
            </FieldGrid>
            {!locked && !period ? (
              <p className="text-muted text-sm">{t('contracts.form.datesFirst')}</p>
            ) : null}
            {form.vehicleId ? (
              <Link
                className="text-brand w-fit text-sm font-medium hover:underline"
                to={`${appConfig.routes.vehicles}/${encodeURIComponent(form.vehicleId)}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('contracts.form.openVehicle')}
              </Link>
            ) : null}
            {vehiclesQuery.isLoading ? <p className="text-muted text-sm">{t('common.loading')}</p> : null}
            {selectedVehicle ? (
              <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label={t('contracts.form.vehicleName')}
                  readOnly
                  value={`${selectedVehicle.make} ${selectedVehicle.model}`}
                />
                <Input label={t('contracts.form.make')} readOnly value={selectedVehicle.make} />
                <Input label={t('contracts.form.model')} readOnly value={selectedVehicle.model} />
                <Input label={t('contracts.form.plate')} readOnly dir="ltr" value={selectedVehicle.plateNumber} />
              </div>
            ) : null}
          </Section>

          <Section title={t('contracts.nrc.bookingSection')} hint={t('contracts.nrc.bookingHint')} wide>
            <FieldGrid>
              <Input
                label={t('contracts.nrc.startDate')}
                type="date"
                value={form.startDate}
                required
                disabled={locked}
                onChange={(event) => update({ startDate: event.target.value })}
              />
              <Input
                label={t('contracts.nrc.startTime')}
                type="time"
                value={form.startTime}
                required
                disabled={locked}
                onChange={(event) => update({ startTime: event.target.value })}
              />
              <Input
                label={t('contracts.nrc.endDate')}
                type="date"
                value={form.endDate}
                required
                disabled={locked}
                onChange={(event) => update({ endDate: event.target.value })}
              />
              <Input
                label={t('contracts.nrc.endTime')}
                type="time"
                value={form.endTime}
                required
                disabled={locked}
                onChange={(event) => update({ endTime: event.target.value })}
              />
              <Select
                label={t('contracts.nrc.reason')}
                value={form.reason}
                required
                onChange={(event) => update({ reason: event.target.value })}
                options={[
                  { value: '', label: t('contracts.nrc.reasonPlaceholder') },
                  ...NRC_REASONS.map((value) => ({
                    value,
                    label: t(NRC_REASON_KEYS[value]),
                  })),
                ]}
              />
            </FieldGrid>
            <Textarea
              label={t('contracts.nrc.remarks')}
              value={form.remarks}
              maxLength={2000}
              onChange={(event) => update({ remarks: event.target.value })}
            />
          </Section>
        </form>
      </FormErrorBoundary>
    </Modal>
  )
}
