import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { CameraIcon, PlusIcon, TrashIcon } from '@/components/ui/icons'
import { PERMISSIONS } from '@/app/router/access'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import {
  useAbortContractCreateMutation,
  useDeleteContractDocumentMutation,
  useUploadContractDocumentMutation,
} from '@/features/contracts/api/contractsApi'
import { ContractDocumentCard } from '@/features/contracts/components/ContractDocumentCard'
import { MulkiyaOcrDialog } from '@/features/contracts/components/MulkiyaOcrDialog'
import { TradeLicenseOcrDialog } from '@/features/contracts/components/TradeLicenseOcrDialog'
import { VatCertificateOcrDialog } from '@/features/contracts/components/VatCertificateOcrDialog'
import { applyMulkiyaOcrToVehicleLine } from '@/features/contracts/utils/mulkiyaOcrApply'
import { applyTradeLicenseOcrToIssuingCompany } from '@/features/contracts/utils/tradeLicenseOcrApply'
import { applyVatCertificateOcrToIssuingCompany } from '@/features/contracts/utils/vatCertificateOcrApply'
import { CatalogCombobox } from '@/features/vehicles/components/CatalogCombobox'
import { useGetVehicleTypesQuery } from '@/features/vehicles/api/vehiclesApi'
import {
  Check,
  FieldGrid,
  FileField,
  FormErrorBoundary,
  Section,
  SubHeading,
  SummaryRow,
} from '@/features/contracts/components/ContractFormFields'
import type { ContractDetail, ContractDocument, ContractWriteBody } from '@/features/contracts/schemas/contract.schema'
import { getContractFormOptions } from '@/features/contracts/utils/contractFormOptions'
import {
  fillFromFleet,
  hydrateLpo,
  isManualVehicleComplete,
  isManualVehicleLine,
  lineWindow,
  lpoAmounts,
  lpoDetails,
  nextVehicleLine,
  orderTotals,
  primaryVehicleId,
  toBorrowedVehicleCreateBody,
  validateLpo,
  emptyLpoForm,
  LPO_AC,
  LPO_BILLING,
  LPO_CLASSES,
  LPO_LINE_STATUSES,
  LPO_PAYMENT_TERMS,
  type LpoFormState,
  type LpoVehicleLine,
} from '@/features/contracts/utils/lpoFormState'
import { money } from '@/features/contracts/utils/contractPricing'
import type { CustomerCreatePayload } from '@/features/customers/schemas/customer.schema'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import {
  useCreateVehicleMutation,
  useGetVehiclesQuery,
  useLazyGetVehicleQuery,
} from '@/features/vehicles/api/vehiclesApi'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { branchTimeZone } from '@/features/bookings/utils/operationalTime'
import { fileToBase64 } from '@/utils/file'

type Props = {
  open: boolean
  contract?: ContractDetail
  onClose: () => void
  onSubmit: (body: ContractWriteBody, contractId?: string) => Promise<ContractDetail>
}

const SUPPORTED_FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

const PAYMENT_KEY: Record<(typeof LPO_PAYMENT_TERMS)[number], MessageKey> = {
  due_on_receipt: 'contracts.lpo.payment.dueOnReceipt',
  net_15: 'contracts.lpo.payment.net15',
  net_30: 'contracts.lpo.payment.net30',
  net_45: 'contracts.lpo.payment.net45',
  net_60: 'contracts.lpo.payment.net60',
}

const BASIS_KEY: Record<(typeof LPO_BILLING)[number], MessageKey> = {
  daily: 'contracts.lpo.basis.daily',
  weekly: 'contracts.lpo.basis.weekly',
  monthly: 'contracts.lpo.basis.monthly',
}

const DEFAULT_TYPE_OPTIONS = [
  'Sedan',
  'Saloon',
  'SUV',
  'Hatchback',
  'Coupe',
  'Van',
  'Pickup',
  'Bus',
  'Luxury',
] as const

const CLASS_KEY: Record<(typeof LPO_CLASSES)[number], MessageKey> = {
  economy: 'contracts.lpo.class.economy',
  compact: 'contracts.lpo.class.compact',
  standard: 'contracts.lpo.class.standard',
  full_size: 'contracts.lpo.class.fullSize',
  premium: 'contracts.lpo.class.premium',
  commercial: 'contracts.lpo.class.commercial',
  other: 'contracts.lpo.class.other',
}

const STATUS_KEY: Record<(typeof LPO_LINE_STATUSES)[number], MessageKey> = {
  open: 'contracts.lpo.lineStatus.open',
  on_hold: 'contracts.lpo.lineStatus.onHold',
  closed: 'contracts.lpo.lineStatus.closed',
  returned: 'contracts.lpo.lineStatus.returned',
}

const AC_KEY: Record<(typeof LPO_AC)[number], MessageKey> = {
  yes: 'contracts.lpo.acOption.yes',
  no: 'contracts.lpo.acOption.no',
}

export function ContractLpoFormDialog({ open, contract, onClose, onSubmit }: Props) {
  const { t, tm } = useTranslation()
  const { can } = usePermissions()
  const formOptions = getContractFormOptions(t)
  const organizations = useOrganizationOptions()
  const [organizationId, setOrganizationId] = useState(contract?.organizationId ?? '')
  const branches = useBranchOptions({ organizationId: organizationId || undefined })
  const needsOrganization = !contract && organizations.required && !organizationId
  const canCreateBorrowedVehicle = can(PERMISSIONS.vehicleCreate)
  const canViewDocuments = can(PERMISSIONS.contractViewSensitive)
  const [createVehicle] = useCreateVehicleMutation()
  const typesQuery = useGetVehicleTypesQuery(
    organizationId ? { organizationId } : undefined,
    { skip: !open || needsOrganization },
  )
  const [loadVehicle] = useLazyGetVehicleQuery()
  const [uploadContractDocument] = useUploadContractDocumentMutation()
  const [deleteContractDocument] = useDeleteContractDocumentMutation()
  const [abortContractCreate] = useAbortContractCreateMutation()
  const locked = contract?.status === 'active'
  const [form, setForm] = useState<LpoFormState>(() =>
    contract
      ? hydrateLpo(
          contract.details,
          contract.startsAt,
          contract.endsAt,
          branchTimeZone([], contract.branchId, contract.timezone),
          contract.customerName,
          contract.notes,
        )
      : emptyLpoForm(),
  )
  const queryTimeZone = branchTimeZone(branches.items, contract?.branchId, contract?.timezone)
  const availabilityWindow = useMemo(() => {
    let start: Date | undefined
    let end: Date | undefined
    for (const line of form.vehicles) {
      const span = lineWindow(line, queryTimeZone)
      if (!span || !(span.end > span.start)) continue
      if (!start || span.start < start) start = span.start
      if (!end || span.end > end) end = span.end
    }
    if (!start || !end || !(end > start)) return undefined
    return { startsAt: start.toISOString(), endsAt: end.toISOString() }
  }, [form.vehicles, queryTimeZone])
  const vehiclesQuery = useGetVehiclesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'available',
      sort: 'plateNumber',
      order: 'asc',
      ...(availabilityWindow
        ? {
            availableFrom: availabilityWindow.startsAt,
            availableTo: availabilityWindow.endsAt,
          }
        : {}),
    },
    { skip: !open || needsOrganization || (!locked && !availabilityWindow) },
  )
  const fleet = vehiclesQuery.data?.items ?? []
  const typeOptions = Array.from(
    new Set([
      ...DEFAULT_TYPE_OPTIONS,
      ...(typesQuery.data?.map((item) => item.name) ?? []),
      ...form.vehicles.map((line) => line.vehicleType.trim()).filter(Boolean),
    ]),
  )
  const [files, setFiles] = useState<File[]>([])
  const [savedDocuments, setSavedDocuments] = useState<ContractDocument[]>(contract?.documents ?? [])
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([])
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [mulkiyaLineKey, setMulkiyaLineKey] = useState<string | null>(null)
  const [vatOcrOpen, setVatOcrOpen] = useState(false)
  const [tradeLicenseOcrOpen, setTradeLicenseOcrOpen] = useState(false)
  const dirty = useRef(false)
  const createdHere = useRef(false)
  const persistedId = useRef(contract?.id)
  const listEnd = useRef<HTMLDivElement>(null)

  const timeZone = branchTimeZone(
    branches.items,
    fleet.find((item) => form.vehicles.some((line) => line.vehicleId === item.id))?.branchId || contract?.branchId,
    contract?.timezone,
  )
  const totals = orderTotals(form.vehicles)

  useEffect(() => {
    if (!contract || dirty.current) return
    setOrganizationId(contract.organizationId)
    setForm(hydrateLpo(contract.details, contract.startsAt, contract.endsAt, timeZone, contract.customerName, contract.notes))
    setSavedDocuments(contract.documents ?? [])
    setRemovedDocumentIds([])
    setFiles([])
    persistedId.current = contract.id
    createdHere.current = false
  }, [contract, timeZone])

  function update(recipe: (current: LpoFormState) => LpoFormState) {
    dirty.current = true
    setForm(recipe)
  }

  function patchLine(key: string, patch: Partial<LpoVehicleLine>) {
    update((current) => ({
      ...current,
      vehicles: current.vehicles.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    }))
  }

  async function chooseVehicle(key: string, vehicleId: string) {
    dirty.current = true
    if (!vehicleId) {
      patchLine(key, { vehicleId: '' })
      return
    }
    const listed = fleet.find((item) => item.id === vehicleId)
    if (listed) {
      setForm((current) => ({
        ...current,
        vehicles: current.vehicles.map((line) =>
          line.key === key
            ? fillFromFleet(line, {
                id: listed.id,
                plateNumber: listed.plateNumber,
                make: listed.make,
                model: listed.model,
                year: listed.year,
                color: listed.color,
                category: listed.category,
                mileageKm: listed.mileageKm,
              })
            : line,
        ),
      }))
    } else {
      patchLine(key, { vehicleId })
    }
    try {
      const detail = await loadVehicle(vehicleId).unwrap()
      setForm((current) => ({
        ...current,
        vehicles: current.vehicles.map((line) =>
          line.key === key && line.vehicleId === vehicleId
            ? fillFromFleet(line, {
                id: detail.id,
                plateNumber: detail.plateNumber,
                make: detail.make,
                model: detail.model,
                year: detail.year,
                color: detail.color,
                category: detail.category,
                mileageKm: detail.mileageKm,
                vin: detail.vin,
                engineNumber: detail.engineNumber,
                registrationExpiry: detail.compliance.registration.expiresOn,
                insuranceExpiry: detail.compliance.insurance.expiresOn,
              })
            : line,
        ),
      }))
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  function addVehicle() {
    update((current) => ({
      ...current,
      vehicles: [...current.vehicles, nextVehicleLine(current.vehicles.at(-1))],
    }))
    window.requestAnimationFrame(() => listEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (files.some((file) => !SUPPORTED_FILE_TYPES.has(file.type) || file.size > 5_000_000)) {
      setError(t('contracts.form.fileTypeOrSize'))
      return
    }
    const invalid = validateLpo(form, timeZone, {
      requireAssignableVehicle: !locked,
      requireOrganization: needsOrganization || organizations.required,
      organizationId,
      canCreateBorrowedVehicle,
    })
    if (!createdHere.current && invalid) {
      setError(t(invalid))
      return
    }
    setPending(true)
    try {
      let working = form
      const branchId =
        fleet.find((item) => working.vehicles.some((line) => line.vehicleId === item.id))?.branchId ||
        branches.items[0]?.id
      if (!locked) {
        const manuals = working.vehicles.filter(isManualVehicleLine)
        if (manuals.length > 0) {
          if (!branchId) {
            setError(t('contracts.lpo.errors.branch'))
            return
          }
          for (const line of manuals) {
            if (!isManualVehicleComplete(line)) {
              setError(t('contracts.lpo.errors.manualVehicle'))
              return
            }
            const created = await createVehicle(
              toBorrowedVehicleCreateBody(line, working, branchId, organizationId || undefined),
            ).unwrap()
            if (!created.id) {
              setError(t('contracts.lpo.errors.vehicleCreateFailed'))
              return
            }
            working = {
              ...working,
              vehicles: working.vehicles.map((item) =>
                item.key === line.key ? { ...item, vehicleId: created.id! } : item,
              ),
            }
          }
          dirty.current = true
          setForm(working)
        }
      }

      let id = persistedId.current
      if (!(createdHere.current && id)) {
        const details = lpoDetails(working, timeZone)
        const signatory = working.clientCompanyName.trim()
        const linked = primaryVehicleId(working.vehicles)
        const vehicle = fleet.find((item) => item.id === linked)
        const primary = working.vehicles.find((line) => line.vehicleId === linked) ?? working.vehicles[0]
        const span = primary ? lineWindow(primary, timeZone) : null
        if (!locked && !span) {
          setError(t('contracts.lpo.errors.dates'))
          return
        }
        if (!locked && !contract && !linked) {
          setError(t('contracts.lpo.errors.vehicleLink'))
          return
        }
        const branchForCustomer = vehicle?.branchId || branchId
        const newCustomer: CustomerCreatePayload | undefined =
          contract || !branchForCustomer
            ? undefined
            : ({
                organizationId: organizationId || undefined,
                branchId: branchForCustomer,
                type: 'corporate',
                customerType: 'organization',
                displayName: working.clientCompanyName.trim(),
                vatNumber: working.clientTrn.trim() || undefined,
                corporate: {
                  legalName: working.clientCompanyName.trim(),
                  tradeName: working.clientCompanyName.trim(),
                  registrationNumber: working.clientTradeLicenseNumber.trim() || undefined,
                  taxNumber: working.clientTrn.trim() || undefined,
                },
              } as CustomerCreatePayload)
        const body: ContractWriteBody = locked
          ? {
              notes: working.notes.trim() || undefined,
              authorizedContactName: signatory || undefined,
              details,
            }
          : {
              organizationId: organizationId || undefined,
              type: 'lpo',
              customerId: contract?.customerId,
              newCustomer,
              vehicleId: linked,
              startsAt: span?.start.toISOString(),
              endsAt: span?.end.toISOString(),
              terms: t('contracts.lpo.termsText', {
                number: working.lpoNumber.trim(),
                client: working.clientCompanyName.trim(),
                supplier: working.supplierCompanyName.trim(),
              }),
              signerName: signatory,
              authorizedContactName: signatory,
              notes: working.notes.trim() || undefined,
              details,
            }
        const saved = await onSubmit(body, id)
        id = saved.id
        persistedId.current = saved.id
        if (!contract) createdHere.current = true
        setSavedDocuments(saved.documents ?? [])
      }
      if (!id) return
      for (const documentId of removedDocumentIds) {
        await deleteContractDocument({ id, documentId }).unwrap()
        setSavedDocuments((previous) => previous.filter((document) => document.id !== documentId))
      }
      setRemovedDocumentIds([])
      for (const file of files) {
        const uploaded = await uploadContractDocument({
          id,
          body: {
            documentType: 'LPO',
            filename: file.name,
            mimeType: file.type,
            contentBase64: await fileToBase64(file),
          },
        }).unwrap()
        setSavedDocuments((previous) => [uploaded, ...previous.filter((document) => document.id !== uploaded.id)])
        setFiles((previous) => previous.filter((item) => item !== file))
      }
      onClose()
    } catch (caught) {
      if (createdHere.current && persistedId.current) {
        await abortContractCreate({ contractId: persistedId.current }).unwrap().catch(() => undefined)
        createdHere.current = false
        persistedId.current = undefined
      }
      setError(normalizeApiError(caught).message)
    } finally {
      setPending(false)
    }
  }

  const taken = new Set(form.vehicles.map((line) => line.vehicleId).filter(Boolean))

  const formId = 'lpo-contract-form'

  return (
    <Modal
      open={open}
      size="wide"
      title={contract ? t('contracts.editTitle.lpo') : t('contracts.createTitle.lpo')}
      description={t('contracts.lpo.description')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-muted min-w-0 flex-1 text-xs leading-snug sm:text-sm">
            {locked ? t('contracts.lpo.activeNote') : t('contracts.lpo.savedHint')}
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
              {contract ? t('common.saveChanges') : t('contracts.submit.lpo')}
            </Button>
          </div>
        </div>
      }
    >
      <FormErrorBoundary key={formKey} onReset={() => setFormKey((value) => value + 1)}>
        <form id={formId} className="grid gap-4" onSubmit={(event) => void save(event)} noValidate>
          <Section title={t('contracts.steps.type')} wide>
            <FieldGrid cols={2}>
              <Input label={t('contracts.form.type')} required readOnly value={t('contracts.type.lpo')} />
              <Select
                label={t('contracts.form.emirate')}
                value={form.emirate}
                onChange={(event) => update((current) => ({ ...current, emirate: event.target.value }))}
                options={formOptions.emirateOptions}
              />
            </FieldGrid>
            {organizations.required ? (
              <Select
                label={t('contracts.form.organization')}
                value={organizationId}
                required
                disabled={Boolean(contract)}
                onChange={(event) => {
                  dirty.current = true
                  setOrganizationId(event.target.value)
                  setForm((current) => ({
                    ...current,
                    vehicles: current.vehicles.map((line) => ({ ...line, vehicleId: '' })),
                  }))
                }}
                options={[{ value: '', label: t('contracts.form.organizationPlaceholder') }, ...organizations.options]}
              />
            ) : null}
          </Section>

          <Section title={t('contracts.lpo.reference')} hint={t('contracts.lpo.referenceHint')} wide>
            <FieldGrid>
              <Input label={t('contracts.lpo.lpoNumber')} value={form.lpoNumber} required maxLength={40} onChange={(event) => update((current) => ({ ...current, lpoNumber: event.target.value }))} />
              <Input label={t('contracts.lpo.lpoDate')} type="date" value={form.lpoDate} onChange={(event) => update((current) => ({ ...current, lpoDate: event.target.value }))} />
              <Input label={t('contracts.lpo.validUntil')} type="date" value={form.validUntil} onChange={(event) => update((current) => ({ ...current, validUntil: event.target.value }))} />
              <Select
                label={t('contracts.lpo.paymentTerms')}
                value={form.paymentTerms}
                onChange={(event) => update((current) => ({ ...current, paymentTerms: event.target.value as LpoFormState['paymentTerms'] }))}
                options={LPO_PAYMENT_TERMS.map((value) => ({ value, label: t(PAYMENT_KEY[value]) }))}
              />
              <Select
                label={t('contracts.lpo.billingBasis')}
                value={form.billingBasis}
                onChange={(event) => update((current) => ({ ...current, billingBasis: event.target.value as LpoFormState['billingBasis'] }))}
                options={LPO_BILLING.map((value) => ({ value, label: t(BASIS_KEY[value]) }))}
              />
              <Input label={t('contracts.lpo.costCenter')} value={form.costCenter} maxLength={80} onChange={(event) => update((current) => ({ ...current, costCenter: event.target.value }))} />
            </FieldGrid>
          </Section>

          <Section
            title={t('contracts.lpo.client')}
            hint={contract ? undefined : t('contracts.lpo.clientHint')}
            wide
            action={
              !locked ? (
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <button
                    type="button"
                    className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                    onClick={() => setTradeLicenseOcrOpen(true)}
                  >
                    <CameraIcon className="size-3.5" />
                    {t('contracts.tradeLicenseOcr.scanButton')}
                  </button>
                  <button
                    type="button"
                    className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                    onClick={() => setVatOcrOpen(true)}
                  >
                    <CameraIcon className="size-3.5" />
                    {t('contracts.vatOcr.scanButton')}
                  </button>
                </div>
              ) : null
            }
          >
            <FieldGrid>
              <Input label={t('contracts.lpo.clientCompanyName')} value={form.clientCompanyName} required maxLength={160} onChange={(event) => update((current) => ({ ...current, clientCompanyName: event.target.value }))} />
              <Input label={t('contracts.lpo.clientTradeLicenseNumber')} value={form.clientTradeLicenseNumber} maxLength={60} onChange={(event) => update((current) => ({ ...current, clientTradeLicenseNumber: event.target.value }))} />
              <Input label={t('contracts.lpo.clientTradeLicenseExpiry')} type="date" value={form.clientTradeLicenseExpiry} onChange={(event) => update((current) => ({ ...current, clientTradeLicenseExpiry: event.target.value }))} />
              <Input
                label={t('contracts.lpo.trn')}
                value={form.clientTrn}
                numeric="integer"
                inputMode="numeric"
                maxLength={60}
                onChange={(event) => update((current) => ({ ...current, clientTrn: event.target.value }))}
              />
            </FieldGrid>
            <Textarea label={t('contracts.lpo.address')} value={form.clientAddress} maxLength={400} onChange={(event) => update((current) => ({ ...current, clientAddress: event.target.value }))} />
          </Section>

          <Section title={t('contracts.lpo.supplier')} hint={t('contracts.lpo.supplierHint')} wide>
            <FieldGrid>
              <Input label={t('contracts.lpo.supplierCompanyName')} value={form.supplierCompanyName} required maxLength={160} onChange={(event) => update((current) => ({ ...current, supplierCompanyName: event.target.value }))} />
              <Input label={t('contracts.lpo.supplierTradeLicenseNumber')} value={form.supplierTradeLicenseNumber} maxLength={60} onChange={(event) => update((current) => ({ ...current, supplierTradeLicenseNumber: event.target.value }))} />
              <Input label={t('contracts.lpo.supplierTradeLicenseExpiry')} type="date" value={form.supplierTradeLicenseExpiry} onChange={(event) => update((current) => ({ ...current, supplierTradeLicenseExpiry: event.target.value }))} />
              <Input
                label={t('contracts.lpo.trn')}
                value={form.supplierTrn}
                numeric="integer"
                inputMode="numeric"
                maxLength={60}
                onChange={(event) => update((current) => ({ ...current, supplierTrn: event.target.value }))}
              />
              <Input
                label={t('contracts.lpo.mobile')}
                value={form.supplierMobile}
                inputMode="tel"
                maxLength={30}
                onChange={(event) =>
                  update((current) => ({
                    ...current,
                    supplierMobile: event.target.value.replace(/[^\d+()\-.\s]/g, ''),
                  }))
                }
              />
              <Input label={t('contracts.lpo.email')} type="email" value={form.supplierEmail} maxLength={160} onChange={(event) => update((current) => ({ ...current, supplierEmail: event.target.value }))} />
            </FieldGrid>
            <Textarea label={t('contracts.lpo.address')} value={form.supplierAddress} maxLength={400} onChange={(event) => update((current) => ({ ...current, supplierAddress: event.target.value }))} />
          </Section>

          <Section title={t('contracts.lpo.vehicles')} hint={t('contracts.lpo.vehiclesHint')} wide>
            {/* <Alert tone="info">{locked ? t('contracts.lpo.activeNote') : t('contracts.lpo.reserveNote')}</Alert> */}
            {/* {!locked ? <Alert tone="info">{t('contracts.lpo.manualVehicleHint')}</Alert> : null} */}
            <div className="grid gap-4">
              {form.vehicles.map((line, index) => (
                <LpoVehicleCard
                  key={line.key}
                  index={index}
                  line={line}
                  locked={locked}
                  canRemove={form.vehicles.length > 1}
                  typeOptions={typeOptions}
                  vehicleOptions={[
                    { value: '', label: t('contracts.lpo.noVehicle') },
                    ...fleet
                      .filter((item) => item.id === line.vehicleId || !taken.has(item.id))
                      .map((item) => ({
                        value: item.id,
                        label: `${item.plateNumber} · ${item.make} ${item.model}`,
                      })),
                  ]}
                  onChange={(patch) => patchLine(line.key, patch)}
                  onVehicle={(vehicleId) => void chooseVehicle(line.key, vehicleId)}
                  onScanMulkiya={() => setMulkiyaLineKey(line.key)}
                  onRemove={() =>
                    update((current) => ({
                      ...current,
                      vehicles: current.vehicles.filter((item) => item.key !== line.key),
                    }))
                  }
                />
              ))}
            </div>
            <div ref={listEnd}>
              <Button type="button" variant="outline" onClick={addVehicle}>
                <PlusIcon className="size-4" />
                {t('contracts.lpo.addVehicle')}
              </Button>
            </div>
          </Section>

          <Section title={t('contracts.lpo.finalTitle')} hint={t('contracts.lpo.finalHint')} wide>
            <div className="grid gap-1.5">
              <SummaryRow label={t('contracts.lpo.netAmount')} value={`${money(totals.net)} AED`} />
              <SummaryRow label={t('contracts.lpo.vatLine')} value={`${money(totals.vat)} AED`} />
              <SummaryRow label={t('contracts.lpo.amountWithVat')} value={`${money(totals.total)} AED`} strong />
            </div>
          </Section>

          <Section title={t('contracts.lpo.attachments')} wide>
            <Textarea label={t('contracts.lpo.notes')} value={form.notes} maxLength={2000} onChange={(event) => update((current) => ({ ...current, notes: event.target.value }))} />
            {contract?.id || persistedId.current ? (
              <div className="grid gap-2">
                <p className="text-sm font-medium">{t('contracts.lpo.savedAttachments')}</p>
                {savedDocuments.length === 0 ? (
                  <p className="text-muted text-sm">{t('contracts.documents.empty')}</p>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {savedDocuments.map((document) => (
                      <li key={document.id}>
                        <ContractDocumentCard
                          contractId={contract?.id || persistedId.current || ''}
                          document={document}
                          canView={canViewDocuments}
                          canRemove
                          markedForRemoval={removedDocumentIds.includes(document.id)}
                          onRemove={() =>
                            setRemovedDocumentIds((previous) =>
                              previous.includes(document.id) ? previous : [...previous, document.id],
                            )
                          }
                          onRestore={() =>
                            setRemovedDocumentIds((previous) => previous.filter((id) => id !== document.id))
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
            <FileField
              label={t('contracts.lpo.attachments')}
              files={files}
              multiple
              onChange={setFiles}
            />
          </Section>

          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        </form>
      </FormErrorBoundary>

      <MulkiyaOcrDialog
        open={Boolean(mulkiyaLineKey)}
        onClose={() => setMulkiyaLineKey(null)}
        onApply={({ fields }) => {
          if (!mulkiyaLineKey) return
          const line = form.vehicles.find((item) => item.key === mulkiyaLineKey)
          if (!line) return
          patchLine(mulkiyaLineKey, applyMulkiyaOcrToVehicleLine(line, fields))
          setMulkiyaLineKey(null)
        }}
      />

      <TradeLicenseOcrDialog
        open={tradeLicenseOcrOpen}
        onClose={() => setTradeLicenseOcrOpen(false)}
        onApply={({ fields }) => {
          update((current) => ({
            ...current,
            ...applyTradeLicenseOcrToIssuingCompany(current, fields),
          }))
          setTradeLicenseOcrOpen(false)
        }}
      />

      <VatCertificateOcrDialog
        open={vatOcrOpen}
        onClose={() => setVatOcrOpen(false)}
        onApply={({ fields }) => {
          update((current) => ({
            ...current,
            ...applyVatCertificateOcrToIssuingCompany(current, fields),
          }))
          setVatOcrOpen(false)
        }}
      />
    </Modal>
  )
}

function LpoVehicleCard({
  index,
  line,
  locked,
  canRemove,
  typeOptions,
  vehicleOptions,
  onChange,
  onVehicle,
  onScanMulkiya,
  onRemove,
}: {
  index: number
  line: LpoVehicleLine
  locked: boolean
  canRemove: boolean
  typeOptions: readonly string[]
  vehicleOptions: { value: string; label: string }[]
  onChange: (patch: Partial<LpoVehicleLine>) => void
  onVehicle: (vehicleId: string) => void
  onScanMulkiya: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const priced = lpoAmounts(line.amount, line.addVat, line.amountContainsVat)
  return (
    <div className="border-line bg-canvas/40 grid gap-3 rounded-xl border p-3 sm:p-4">
      <SubHeading
        action={
          <div className="flex flex-wrap items-center justify-end gap-1">
            {!locked ? (
              <button
                type="button"
                className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                onClick={onScanMulkiya}
              >
                <CameraIcon className="size-3.5" />
                {t('contracts.mulkiyaOcr.scanButton')}
              </button>
            ) : null}
            {canRemove ? (
              <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
                <TrashIcon className="size-4" />
                {t('contracts.lpo.removeVehicle')}
              </Button>
            ) : null}
          </div>
        }
      >
        {t('contracts.lpo.vehicleHeading', { index: index + 1 })}
      </SubHeading>
      <FieldGrid>
        <Select
          label={t('contracts.lpo.vehicle')}
          value={line.vehicleId}
          disabled={locked}
          onChange={(event) => onVehicle(event.target.value)}
          options={vehicleOptions}
        />
        {!line.vehicleId && !locked ? (
          <p className="text-muted text-sm sm:col-span-2 xl:col-span-3">{t('contracts.lpo.manualVehicleFields')}</p>
        ) : null}
        <Input label={t('contracts.lpo.mileage')} value={line.mileage} numeric="integer" onChange={(event) => onChange({ mileage: event.target.value })} />
        <CatalogCombobox
          label={t('contracts.lpo.type')}
          value={line.vehicleType}
          options={typeOptions}
          placeholder={t('contracts.lpo.typePlaceholder')}
          onChange={(vehicleType) => onChange({ vehicleType })}
        />
        <Select
          label={t('contracts.lpo.category')}
          value={line.category}
          onChange={(event) => onChange({ category: event.target.value })}
          options={[{ value: '', label: t('contracts.lpo.categorize') }, ...LPO_CLASSES.map((value) => ({ value, label: t(CLASS_KEY[value]) }))]}
        />
        <Input label={t('contracts.lpo.color')} value={line.color} maxLength={40} onChange={(event) => onChange({ color: event.target.value })} />
        <Input label={t('contracts.lpo.chassis')} value={line.chassisNumber} maxLength={40} onChange={(event) => onChange({ chassisNumber: event.target.value })} />
        <Input label={t('contracts.lpo.vin')} hint={t('contracts.lpo.vinHint')} value={line.vin} maxLength={32} onChange={(event) => onChange({ vin: event.target.value })} />
        <Input label={t('contracts.lpo.dailyKm')} value={line.dailyKmLimit} numeric="integer" onChange={(event) => onChange({ dailyKmLimit: event.target.value })} />
        <Input label={t('contracts.lpo.year')} value={line.year} numeric="integer" maxLength={4} onChange={(event) => onChange({ year: event.target.value })} />
        <Input label={t('contracts.lpo.make')} value={line.make} maxLength={60} onChange={(event) => onChange({ make: event.target.value })} />
        <Select label={t('contracts.lpo.ac')} value={line.ac} onChange={(event) => onChange({ ac: event.target.value })} options={LPO_AC.map((value) => ({ value, label: t(AC_KEY[value]) }))} />
        <Input label={t('contracts.lpo.model')} value={line.model} maxLength={60} onChange={(event) => onChange({ model: event.target.value })} />
        <Input label={t('contracts.lpo.plate')} value={line.plate} maxLength={20} onChange={(event) => onChange({ plate: event.target.value })} />
        <Input label={t('contracts.lpo.dailyRent')} value={line.dailyRent} numeric="decimal" onChange={(event) => onChange({ dailyRent: event.target.value })} />
        <Input label={t('contracts.lpo.weeklyRent')} value={line.weeklyRent} numeric="decimal" onChange={(event) => onChange({ weeklyRent: event.target.value })} />
        <Input label={t('contracts.lpo.monthlyRent')} value={line.monthlyRent} numeric="decimal" onChange={(event) => onChange({ monthlyRent: event.target.value })} />
        <Input label={t('contracts.lpo.startDate')} type="date" value={line.startDate} disabled={locked} onChange={(event) => onChange({ startDate: event.target.value })} />
        <Input label={t('contracts.lpo.startTime')} type="time" value={line.startTime} disabled={locked} onChange={(event) => onChange({ startTime: event.target.value })} />
        <Input label={t('contracts.lpo.endDate')} type="date" value={line.endDate} disabled={locked} onChange={(event) => onChange({ endDate: event.target.value })} />
        <Input label={t('contracts.lpo.endTime')} type="time" value={line.endTime} disabled={locked} onChange={(event) => onChange({ endTime: event.target.value })} />
        <Input label={t('contracts.lpo.registrationExpiry')} type="date" value={line.registrationExpiry} onChange={(event) => onChange({ registrationExpiry: event.target.value })} />
        <Input label={t('contracts.lpo.insuranceExpiry')} type="date" value={line.insuranceExpiry} onChange={(event) => onChange({ insuranceExpiry: event.target.value })} />
        <Select label={t('contracts.lpo.status')} value={line.status} onChange={(event) => onChange({ status: event.target.value })} options={LPO_LINE_STATUSES.map((value) => ({ value, label: t(STATUS_KEY[value]) }))} />
        <Input label={t('contracts.lpo.pickup')} value={line.pickupLocation} maxLength={160} onChange={(event) => onChange({ pickupLocation: event.target.value })} />
        <Input label={t('contracts.lpo.dropoff')} value={line.dropoffLocation} maxLength={160} onChange={(event) => onChange({ dropoffLocation: event.target.value })} />
      </FieldGrid>
      <FieldGrid cols={2}>
        <Check label={t('contracts.lpo.addVat')} checked={line.addVat} onChange={(addVat) => onChange({ addVat })} />
        <Check label={t('contracts.lpo.amountContainsVat')} checked={line.amountContainsVat} onChange={(amountContainsVat) => onChange({ amountContainsVat })} />
      </FieldGrid>
      <FieldGrid>
        <Input label={t('contracts.lpo.amount')} value={line.amount} numeric="decimal" inputMode="decimal" onChange={(event) => onChange({ amount: event.target.value })} />
        <Input label={t('contracts.lpo.amountWithVat')} value={money(priced.total)} readOnly />
      </FieldGrid>
      <SummaryRow label={t('contracts.lpo.vatLine')} value={`${money(priced.vat)} AED`} />
    </div>
  )
}
