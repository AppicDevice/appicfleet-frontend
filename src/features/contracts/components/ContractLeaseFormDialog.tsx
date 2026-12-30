import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { appConfig } from '@/config/app.config'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { partsInZone, zonedLocalToUtc } from '@/features/bookings/utils/zonedTime'
import { branchTimeZone } from '@/features/bookings/utils/operationalTime'
import { getZonedYmd } from '@/features/vehicles/utils/fleetTimezone'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { CameraIcon, PencilIcon } from '@/components/ui/icons'
import {
  useAbortContractCreateMutation,
  useDeleteContractDocumentMutation,
  useGetContractQuoteQuery,
  useLazyGetContractDocumentContentQuery,
  useUploadContractDocumentMutation,
} from '@/features/contracts/api/contractsApi'
import { useGetApplicableTaxQuery } from '@/features/tax/api/taxApi'
import { ContractDocumentOcrDialog } from '@/features/contracts/components/ContractDocumentOcrDialog'
import { SignaturePadDialog } from '@/features/contracts/components/SignaturePadDialog'
import {
  applyContractOcrFields,
  type ContractOcrKind,
} from '@/features/contracts/utils/contractOcrApply'
import {
  contractFieldErrorsFromApi,
  type ContractFieldErrorItem,
} from '@/features/contracts/utils/contractApiFieldErrors'
import {
  isB2bFormContractType,
  isB2cFormContractType,
  isLeaseFormContractType,
} from '@/features/contracts/utils/contractTypeGuards'
import { ContractBusinessSection } from '@/features/contracts/components/ContractBusinessSection'
import {
  contractTypes,
  type ContractDocument,
  type ContractDetail,
  type ContractWriteBody,
} from '@/features/contracts/schemas/contract.schema'
import {
  useGetCustomerDocumentsQuery,
  useGetCustomerQuery,
  useGetCustomersQuery,
  usePreviewCustomerDocumentMutation,
} from '@/features/customers/api/customersApi'
import {
  customerFormSchema,
  customerToFormValues,
  isMasked,
  toCustomerCreateBody,
  type CustomerDetail,
  type CustomerDocument,
  type CustomerFormValues,
} from '@/features/customers/schemas/customer.schema'
import { useContractAddons } from '@/features/addons/hooks/useContractAddons'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import { useGetOrganizationQuery } from '@/features/organizations/api/organizationsApi'
import { useMeQuery } from '@/features/auth/api/authApi'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetVehicleQuery, useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { fileToBase64 } from '@/utils/file'
import {
  emptyAdditionalDriver,
  emptyDetails,
  fileKeys,
  hydrateDetails,
  type ContractDetails,
  type FlagKey,
  type TextKey,
} from '@/features/contracts/utils/contractFormState'
import {
  primaryDriverNameFromDetails,
  syncLegacyAdditionalDriverFields,
} from '@/features/contracts/utils/contractDrivers'
import { getContractFormOptions } from '@/features/contracts/utils/contractFormOptions'
import {
  computeContractTotals,
  money,
  periodFeeForWindow,
  periodUnits,
  toNumber,
  type RentalPeriod,
} from '@/features/contracts/utils/contractPricing'
import { resolveAddonFeeString } from '@/features/addons/utils/addonPeriodFee'
import {
  Check,
  ChoiceGroup,
  FieldError,
  FieldGrid,
  FileField,
  FormErrorBoundary,
  PercentSlider,
  Section,
  SubHeading,
  SummaryRow,
} from './ContractFormFields'

export type ContractLeaseVariant = 'b2c' | 'b2b'

type Props = {
  open: boolean
  /** Separates B2C and B2B dialogs while sharing the same form implementation. */
  variant: ContractLeaseVariant
  contract?: ContractDetail
  organizationId?: string
  /** Contract type chosen from the register before the dialog opens. */
  initialType?: (typeof contractTypes)[number]
  onClose: () => void
  onSubmit: (body: ContractWriteBody, contractId?: string) => Promise<ContractDetail>
}

type FieldEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>

const NO_FILES: File[] = []
const FILE_DOCUMENT_TYPES: Record<string, string> = {
  idImage: 'CUSTOMER_ID',
  idExpiryImage: 'CUSTOMER_ID_EXPIRY',
  licenseImage: 'DRIVING_LICENSE',
  licenseExpiryImage: 'DRIVING_LICENSE_EXPIRY',
  signature: 'CUSTOMER_SIGNATURE',
  mileageImage: 'HANDOVER_MILEAGE',
  fuelImage: 'HANDOVER_FUEL',
  tradeLicenseImage: 'TRADE_LICENSE',
  lpoAttachment: 'LPO',
  documents: 'ADDITIONAL',
}
/** Customer profile image purposes → existing contract file fields (no new form fields). */
const CUSTOMER_PROFILE_FILE_LINKS = [
  { purpose: 'identity', fileKey: fileKeys.idImage },
  { purpose: 'identity_expiry', fileKey: fileKeys.idExpiryImage },
  { purpose: 'license', fileKey: fileKeys.licenseImage },
  { purpose: 'license_expiry', fileKey: fileKeys.licenseExpiryImage },
  { purpose: 'signature', fileKey: fileKeys.signature },
] as const
type CustomerProfilePurpose = (typeof CUSTOMER_PROFILE_FILE_LINKS)[number]['purpose']
const CUSTOMER_LINKED_FILE_KEYS = CUSTOMER_PROFILE_FILE_LINKS.map((item) => item.fileKey)
const ACTIVE_LOCKED_DETAIL_KEYS = new Set([
  'custName',
  'custMobile',
  'custEmail',
  'custNationality',
  'custDob',
  'custAddress',
  'custIdNumber',
  'custIdExpiry',
  'custIdIssueDate',
  'custIdIssuePlace',
  'custLicenseNumber',
  'custLicenseIssue',
  'custLicenseExpiry',
  'customerKind',
  'vatNumber',
  'residency',
])
const SUPPORTED_FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
/** Today as YYYY-MM-DD in the user's own timezone (toISOString would give the UTC date). */
const localToday = (timeZone: string) => getZonedYmd(new Date(), timeZone)
/** past = birth / issue dates (no future). future = expiry dates (no past). */
const DATE_RULES: Partial<Record<TextKey, { rule: 'past' | 'future'; message: MessageKey }>> = {
  custDob: { rule: 'past', message: 'contracts.form.dobFuture' },
  custIdIssueDate: { rule: 'past', message: 'contracts.form.issueFuture' },
  custIdExpiry: { rule: 'future', message: 'contracts.form.idExpired' },
  custLicenseIssue: { rule: 'past', message: 'contracts.form.issueFuture' },
  custLicenseExpiry: { rule: 'future', message: 'contracts.form.licenseExpired' },
  drvDob: { rule: 'past', message: 'contracts.form.dobFuture' },
  drvIdExpiry: { rule: 'future', message: 'contracts.form.idExpired' },
  drvLicenseIssue: { rule: 'past', message: 'contracts.form.issueFuture' },
  drvLicenseExpiry: { rule: 'future', message: 'contracts.form.licenseExpired' },
  addDriverLicenseExpiry: { rule: 'future', message: 'contracts.form.licenseExpired' },
  tradeLicenseExpiry: { rule: 'future', message: 'contracts.form.tradeLicenseExpired' },
}

const MS_PER_DAY = 86_400_000
type CustomerTextKey = Exclude<keyof CustomerFormValues, 'type'>

function customerTypeForContract(
  contractType: (typeof contractTypes)[number],
  customerKind: string,
): CustomerFormValues['type'] {
  if (contractType === 'b2b' || contractType === 'draft_b2b') return 'corporate'
  if (contractType === 'b2c' || contractType === 'draft_b2c') return 'individual'
  return customerKind === 'organization' ? 'corporate' : 'individual'
}

function assignExistingDetail(
  target: Partial<ContractDetails>,
  key: keyof ContractDetails,
  value: string | undefined,
) {
  if (!value?.trim() || isMasked(value)) return
  ;(target as Record<string, string>)[key] = value.trim()
}

/** Only copy customer values that already exist on the contract form and have data. */
function contractDetailsFromCustomer(customer: CustomerDetail): Partial<ContractDetails> {
  const values = customerToFormValues(customer)
  const personName = [values.firstName, values.middleName, values.lastName]
    .filter(Boolean)
    .join(' ')
  const next: Partial<ContractDetails> = {}
  assignExistingDetail(next, 'custName', customer.displayName || values.legalName || personName)
  assignExistingDetail(next, 'custMobile', values.phone)
  assignExistingDetail(next, 'custEmail', values.email)
  assignExistingDetail(next, 'custNationality', values.nationality)
  assignExistingDetail(next, 'custDob', values.dateOfBirth)
  assignExistingDetail(next, 'custAddress', values.line1)
  assignExistingDetail(next, 'custIdNumber', values.identityNumber)
  assignExistingDetail(next, 'custIdExpiry', values.identityExpiresOn)
  assignExistingDetail(next, 'custIdIssueDate', values.identityIssuedOn)
  assignExistingDetail(next, 'custIdIssuePlace', values.identityIssuePlace)
  assignExistingDetail(next, 'custLicenseNumber', values.licenseNumber)
  assignExistingDetail(next, 'custLicenseIssue', values.licenseIssuedOn)
  assignExistingDetail(next, 'custLicenseExpiry', values.licenseExpiresOn)
  assignExistingDetail(next, 'customerKind', values.customerType)
  assignExistingDetail(next, 'vatNumber', values.vatNumber)
  assignExistingDetail(next, 'residency', values.residency)

  if (customer.type === 'corporate' || values.customerType === 'organization') {
    assignExistingDetail(
      next,
      'businessName',
      values.legalName || customer.displayName || values.tradeName,
    )
    const addressParts = [values.line1, values.city, values.country].filter(Boolean)
    assignExistingDetail(next, 'businessAddress', addressParts.join(', '))
    assignExistingDetail(next, 'taxRegNumber', values.taxNumber)
    assignExistingDetail(next, 'tradeLicenseNumber', values.registrationNumber)
  }
  return next
}

function findCustomerDocumentForPurpose(
  purpose: CustomerProfilePurpose,
  documents: readonly CustomerDocument[],
): CustomerDocument | undefined {
  const active = documents.filter((item) => item.status === 'active')
  const tagged = active.find((item) => item.purpose === purpose)
  if (tagged) return tagged

  const untagged = active
    .filter((item) => !item.purpose)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
  if (purpose === 'identity' || purpose === 'identity_expiry') {
    const identityDocuments = untagged.filter(
      (item) => item.documentType === 'passport' || item.documentType === 'emirates_id',
    )
    return identityDocuments[purpose === 'identity' ? 0 : 1]
  }
  if (purpose === 'license' || purpose === 'license_expiry') {
    const licenseDocuments = untagged.filter((item) => item.documentType === 'driving_license')
    return licenseDocuments[purpose === 'license' ? 0 : 1]
  }
  if (purpose === 'signature') {
    return untagged.find((item) => item.documentType === 'other')
  }
  return undefined
}

function defaultsFromContract(contract: ContractDetail | undefined, timeZone: string) {
  if (!contract) {
    return {
      type: 'b2c' as (typeof contractTypes)[number],
      organizationId: '',
      customerId: '',
      branchId: '',
      vehicleId: '',
      pickupDate: '',
      pickupTime: '10:00',
      returnDate: '',
      returnTime: '18:00',
      signerName: '',
      driverName: '',
      authorizedContactName: '',
      lenderName: '',
      borrowCost: '',
      notes: '',
      details: emptyDetails(),
    }
  }
  const pickup = partsInZone(contract.startsAt, timeZone)
  const returning = partsInZone(contract.endsAt, timeZone)
  const type = (contractTypes.includes(contract.type as (typeof contractTypes)[number])
    ? contract.type
    : 'b2c') as (typeof contractTypes)[number]
  const details = hydrateDetails(contract.details)
  const staffDriverId =
    contract.staffDriverEmployeeId ||
    details.staffDriverEmployeeId ||
    details.staffDriver
  const salesAgentId = details.salesAgentEmployeeId || details.salesAgent
  const additionalDriverCustomerId =
    contract.additionalDriverCustomerId || details.additionalDriverCustomerId
  return {
    type,
    organizationId: contract.organizationId,
    customerId: contract.customerId,
    branchId: contract.branchId,
    vehicleId: contract.currentVehicleId ?? '',
    pickupDate: pickup.date || '',
    pickupTime: pickup.time || '10:00',
    returnDate: returning.date || '',
    returnTime: returning.time || '18:00',
    signerName: '',
    driverName: contract.driverName ?? '',
    authorizedContactName: contract.authorizedContactName ?? '',
    lenderName: contract.lenderName ?? '',
    borrowCost: contract.borrowCost ?? '',
    notes: contract.notes ?? '',
    details: {
      ...details,
      staffDriver: staffDriverId,
      staffDriverEmployeeId: staffDriverId,
      salesAgent: salesAgentId,
      salesAgentEmployeeId: salesAgentId,
      additionalDriverCustomerId,
    },
  }
}

/** Shared lease-contract modal used by the B2C and B2B entry components. */
export function ContractLeaseFormDialog({
  open,
  variant,
  contract,
  organizationId: initialOrg,
  initialType,
  onClose,
  onSubmit,
}: Props) {
  const { t, tm } = useTranslation()
  const { user } = useAuth()
  const { can } = usePermissions()
  const formOptions = getContractFormOptions(t)
  const isEdit = Boolean(contract)
  const isB2bVariant = variant === 'b2b'
  const organizations = useOrganizationOptions()
  const [organizationId, setOrganizationId] = useState(initialOrg ?? '')
  const branches = useBranchOptions({ organizationId: organizationId || undefined })
  const [type, setType] = useState<(typeof contractTypes)[number]>(
    initialType ?? (isB2bVariant ? 'b2b' : 'b2c'),
  )
  const [customerId, setCustomerId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [pickupDate, setPickupDate] = useState('')
  const [pickupTime, setPickupTime] = useState('10:00')
  const [returnDate, setReturnDate] = useState('')
  const [returnTime, setReturnTime] = useState('18:00')
  const [authorizedContactName, setAuthorizedContactName] = useState('')
  const [lenderName, setLenderName] = useState('')
  const [borrowCost, setBorrowCost] = useState('')
  const [notes, setNotes] = useState('')
  const [details, setDetails] = useState<ContractDetails>(emptyDetails)
  const [newCustomer, setNewCustomer] = useState<CustomerFormValues>(customerToFormValues)
  const [files, setFiles] = useState<Record<string, File[]>>({})
  const [savedDocuments, setSavedDocuments] = useState<ContractDocument[]>([])
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([])
  const [rateEdited, setRateEdited] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [notice, setNotice] = useState<string>()
  const [error, setError] = useState<string>()
  const [errorFields, setErrorFields] = useState<ContractFieldErrorItem[]>([])
  const [pending, setPending] = useState(false)
  const [savedContract, setSavedContract] = useState(contract)
  const [savedBody, setSavedBody] = useState<string>()
  const [ocrKind, setOcrKind] = useState<ContractOcrKind | null>(null)
  const [signaturePadOpen, setSignaturePadOpen] = useState(false)
  const [uploadContractDocument] = useUploadContractDocumentMutation()
  const [deleteContractDocument] = useDeleteContractDocumentMutation()
  const [abortContractCreate] = useAbortContractCreateMutation()
  const canViewSensitive = can(PERMISSIONS.contractViewSensitive)
  const canViewCustomerSensitive = can(PERMISSIONS.customerViewSensitive)
  const resolvedType = contract?.type ?? initialType ?? type
  const matchesVariant =
    (isB2bVariant && (isB2bFormContractType(resolvedType) || isB2bFormContractType(type))) ||
    (!isB2bVariant && (isB2cFormContractType(resolvedType) || isB2cFormContractType(type)))
  /** Same rental UI features for both B2C and B2B lease dialogs. */
  const isLeaseFlow = isLeaseFormContractType(resolvedType) || isLeaseFormContractType(type)
  const isB2cFlow = isLeaseFlow
  const activeEdit = (savedContract?.status ?? contract?.status) === 'active'
  const canRemoveSavedDocuments =
    can(PERMISSIONS.contractUpdate) &&
    ['draft', 'active'].includes(savedContract?.status ?? contract?.status ?? '')

  const timeZone = branchTimeZone(branches.items, branchId, contract?.timezone)
  const needsOrganization = !isEdit && organizations.required && !organizationId
  const pricingOrganizationId = organizationId || contract?.organizationId || user?.organizationId || ''
  const organizationQuery = useGetOrganizationQuery(pricingOrganizationId, {
    skip: !open || !pricingOrganizationId,
  })
  const meQuery = useMeQuery(undefined, { skip: !open })

  /* ---- small binding helpers so each control is one line ---- */
  const set = <K extends keyof ContractDetails>(key: K, value: ContractDetails[K]) =>
    setDetails((previous) => ({ ...previous, [key]: value }))
  const text = (key: TextKey) => ({
    value: details[key],
    onChange: (event: FieldEvent) => set(key, event.target.value),
  })
  const customerText = (key: CustomerTextKey) => ({
    value: newCustomer[key],
    onChange: (event: FieldEvent) =>
      setNewCustomer((previous) => ({ ...previous, [key]: event.target.value })),
  })
  const flag = (key: FlagKey) => ({ checked: details[key], onChange: (value: boolean) => set(key, value) })
  const file = (key: string) => ({
    files: files[key] ?? NO_FILES,
    onChange: (next: File[]) => setFiles((previous) => ({ ...previous, [key]: next })),
  })

  const todayLocal = localToday(timeZone)
  const dateErrors: Partial<Record<TextKey, string>> = {}
  for (const [key, { rule, message }] of Object.entries(DATE_RULES) as [TextKey, (typeof DATE_RULES)[TextKey] & object][]) {
    const value = details[key]
    if (!value) continue
    if ((rule === 'past' && value > todayLocal) || (rule === 'future' && value < todayLocal)) dateErrors[key] = message
  }
  const hasDateErrors = Object.keys(dateErrors).some(
    (key) => !activeEdit || !ACTIVE_LOCKED_DETAIL_KEYS.has(key),
  )
  /** Date input that blocks invalid days in the picker and shows a message if one is typed in. */
  const dateField = (key: TextKey, label: string) => (
    <div className="grid min-w-0 content-start gap-1">
      <Input
        label={label}
        type="date"
        {...(DATE_RULES[key]?.rule === 'past' ? { max: todayLocal } : { min: todayLocal })}
        {...text(key)}
      />
      {dateErrors[key] ? <FieldError>{t(dateErrors[key])}</FieldError> : null}
    </div>
  )
  const readOnlyField = (label: string, value: string | undefined, type = 'text') => (
    <Input label={label} type={type} readOnly value={value ?? ''} />
  )

  const contractId = contract?.id
  useEffect(() => {
    if (!open) return
    const zone = branchTimeZone(branches.items, contract?.branchId, contract?.timezone)
    const next = defaultsFromContract(contract, zone)
    const defaultType = initialType ?? (isB2bVariant ? 'b2b' : 'b2c')
    const nextType = contract ? next.type : defaultType
    setType(nextType)
    setOrganizationId(initialOrg || next.organizationId)
    setCustomerId(next.customerId)
    setBranchId(next.branchId)
    setVehicleId(next.vehicleId)
    setPickupDate(next.pickupDate)
    setPickupTime(next.pickupTime)
    setReturnDate(next.returnDate)
    setReturnTime(next.returnTime)
    setAuthorizedContactName(next.authorizedContactName)
    setLenderName(next.lenderName)
    setBorrowCost(next.borrowCost)
    setNotes(next.notes)
    setDetails({
      ...next.details,
      ...(contract
        ? {}
        : {
            customerKind: isB2bVariant ? 'organization' : next.details.customerKind,
          }),
    })
    setNewCustomer({
      ...customerToFormValues(),
      organizationId: initialOrg || next.organizationId,
      branchId: next.branchId,
      type: customerTypeForContract(nextType, isB2bVariant ? 'organization' : next.details.customerKind),
      customerType: isB2bVariant ? 'organization' : customerTypeForContract(nextType, next.details.customerKind) === 'corporate' ? 'organization' : 'individual',
    })
    setFiles({})
    setSavedDocuments(contract?.documents ?? [])
    setRemovedDocumentIds([])
    setSavedContract(contract)
    setSavedBody(undefined)
    setRateEdited(Boolean(next.details.dailyRate))
    setNotice(undefined)
    setError(undefined)
    setErrorFields([])
    linkedCustomerImagesRef.current = ''
    // Reset only when the dialog opens or the contract being edited changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [open, contractId, initialOrg, initialType, variant])

  const customers = useGetCustomersQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'active',
      sort: 'displayName',
      order: 'asc',
    },
    { skip: !open || needsOrganization },
  )
  const selectedCustomerQuery = useGetCustomerQuery(
    { id: customerId, reveal: canViewCustomerSensitive },
    { skip: !open || !customerId, refetchOnMountOrArgChange: true },
  )
  const selectedCustomerDocumentsQuery = useGetCustomerDocumentsQuery(
    {
      customerId,
      page: 1,
      pageSize: 50,
      status: 'active',
    },
    { skip: !open || !customerId, refetchOnMountOrArgChange: true },
  )
  const [previewCustomerDocument] = usePreviewCustomerDocumentMutation()
  const linkedCustomerImagesRef = useRef<string>('')

  const window = useMemo(() => {
    if (!pickupDate || !returnDate || !pickupTime || !returnTime) return undefined
    const starts = zonedLocalToUtc(pickupDate, pickupTime, timeZone)
    const ends = zonedLocalToUtc(returnDate, returnTime, timeZone)
    if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime())) return undefined
    if (!(ends > starts)) return undefined
    return { startsAt: starts.toISOString(), endsAt: ends.toISOString() }
  }, [pickupDate, pickupTime, returnDate, returnTime, timeZone])

  const isDateWindowInvalid = useMemo(() => {
    if (!pickupDate || !returnDate || !pickupTime || !returnTime) return false
    const starts = zonedLocalToUtc(pickupDate, pickupTime, timeZone)
    const ends = zonedLocalToUtc(returnDate, returnTime, timeZone)
    if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime())) return false
    return !(ends > starts)
  }, [pickupDate, pickupTime, returnDate, returnTime, timeZone])

  const vehicles = useGetVehiclesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'available',
      sort: 'plateNumber',
      order: 'asc',
      ...(window
        ? { availableFrom: window.startsAt, availableTo: window.endsAt }
        : {}),
    },
    { skip: !open || needsOrganization || !window },
  )
  const canViewEmployees = can(PERMISSIONS.hrEmployeeView)
  const canManageAddons = can(PERMISSIONS.addonsManage)
  const selectedVehiclePreview = vehicles.data?.items.find(
    (vehicle) =>
      vehicle.id === vehicleId && (type !== 'borrow' || vehicle.ownershipType === 'borrowed'),
  )
  const contractAddons = useContractAddons({
    open,
    organizationId: organizationId || undefined,
    needsOrganization,
    vehicleCategory: selectedVehiclePreview?.category,
  })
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
  const salesAgents = useGetEmployeesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: organizationId || undefined,
      status: 'active',
    },
    { skip: !open || needsOrganization || !canViewEmployees },
  )

  const employeeLabel = (employee: {
    firstName: string
    middleName?: string | null
    lastName: string
  }) => [employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(' ')

  const quote = useGetContractQuoteQuery(
    {
      vehicleId,
      startsAt: window?.startsAt ?? '',
      endsAt: window?.endsAt ?? '',
      organizationId: organizationId || undefined,
      rentalPeriod: details.rentalPeriod,
    },
    { skip: !open || !vehicleId || !window },
  )

  // Pre-fill the rate from the quote (also when the vehicle changes), but never overwrite what staff typed.
  const quotedRate = quote.data?.unitAmount
  useEffect(() => {
    if (!quotedRate || rateEdited) return
    // Returning the same object when nothing changed lets React skip the re-render (no loops).
    setDetails((previous) => (previous.dailyRate === quotedRate ? previous : { ...previous, dailyRate: quotedRate }))
  }, [quotedRate, rateEdited, vehicleId])

  const customerOptions = [
    { value: '', label: t('contracts.form.customerPlaceholder') },
    ...(customerId && !(customers.data?.items ?? []).some((customer) => customer.id === customerId)
      ? [{
          value: customerId,
          label: savedContract?.customerName ?? contract?.customerName ?? t('common.notSet'),
        }]
      : []),
    ...(customers.data?.items ?? [])
      .filter((customer) => {
        const requiredType =
          type === 'b2c' || type === 'draft_b2c'
            ? 'individual'
            : type === 'b2b' || type === 'draft_b2b'
              ? 'corporate'
              : undefined
        return !requiredType || customer.type === requiredType
      })
      .map((customer) => ({
      value: customer.id,
      label: `${customer.displayName} (${customer.customerNumber})`,
      })),
  ]
  const fleetVehicles = (vehicles.data?.items ?? []).filter(
    (vehicle) => type !== 'borrow' || vehicle.ownershipType === 'borrowed',
  )

  // Drop a selection that is no longer free for the current period (create/edit draft only).
  useEffect(() => {
    if (activeEdit || !vehicleId || !window || vehicles.isFetching || !vehicles.data) return
    const stillListed = vehicles.data.items.some(
      (vehicle) =>
        vehicle.id === vehicleId && (type !== 'borrow' || vehicle.ownershipType === 'borrowed'),
    )
    if (!stillListed) setVehicleId('')
  }, [activeEdit, vehicleId, window, vehicles.isFetching, vehicles.data, type])

  const vehicleOptions = [
    { value: '', label: t('contracts.form.vehiclePlaceholder') },
    ...(activeEdit
      ? fleetVehicles.filter((vehicle) => vehicle.id === vehicleId)
      : fleetVehicles
    ).map((vehicle) => ({
      value: vehicle.id,
      label: `${`${vehicle.make} ${vehicle.model}`.trim() || vehicle.plateNumber}${
        vehicle.plateNumber ? ` — ${vehicle.plateNumber}` : ''
      }`,
    })),
    // Keep the currently linked vehicle visible when editing (it may already be rented).
    ...(vehicleId && !fleetVehicles.some((vehicle) => vehicle.id === vehicleId)
      ? [
          {
            value: vehicleId,
            label:
              savedContract?.vehicleName ||
              savedContract?.currentPlate ||
              contract?.vehicleName ||
              contract?.currentPlate ||
              vehicleId,
          },
        ]
      : []),
  ]

  /* ---- vehicle info (read-only, from the selected vehicle) ---- */
  const selectedVehicle = vehicles.data?.items.find(
    (vehicle) =>
      vehicle.id === vehicleId && (type !== 'borrow' || vehicle.ownershipType === 'borrowed'),
  )
  const selectedVehicleDetailQuery = useGetVehicleQuery(vehicleId, {
    skip: !open || !vehicleId,
  })
  const selectedBranchLegalEntityId = branches.items.find((branch) => branch.id === branchId)?.legalEntityId
  const taxLegalEntityId =
    selectedVehicle?.legalEntityId ||
    selectedVehicleDetailQuery.data?.legalEntityId ||
    contract?.legalEntityId ||
    selectedBranchLegalEntityId ||
    ''
  const applicableTaxQuery = useGetApplicableTaxQuery(
    {
      legalEntityId: taxLegalEntityId,
      vatApplicable: true,
      organizationId: pricingOrganizationId || undefined,
    },
    {
      skip: !open || !taxLegalEntityId,
      refetchOnMountOrArgChange: true,
    },
  )
  const configuredVatRatePercent = Number.parseFloat(applicableTaxQuery.data?.taxRatePercent ?? '')
  const vatSelected = Boolean(details.addVat || details.amountContainsVat)
  const vatRateReady =
    Boolean(applicableTaxQuery.data?.ready) && Number.isFinite(configuredVatRatePercent)
  const vatRatePercent = vatSelected && vatRateReady ? configuredVatRatePercent : 0
  const selectedCustomer = customers.data?.items.find((customer) => customer.id === customerId)
  const selectedCustomerDetail = selectedCustomerQuery.currentData
  const selectedCustomerProfileType =
    selectedCustomerDetail?.customerType ?? selectedCustomer?.customerType
  const selectedCustomerTypeLabel =
    selectedCustomerProfileType === 'individual' ||
    selectedCustomerProfileType === 'organization' ||
    selectedCustomerProfileType === 'tourist' ||
    selectedCustomerProfileType === 'driver'
      ? t(`customers.types.${selectedCustomerProfileType}` as MessageKey)
      : selectedCustomerDetail?.type === 'corporate' || selectedCustomer?.type === 'corporate'
        ? t('customers.types.corporate')
        : t('customers.types.individual')
  const selectedIdentityDocumentType =
    selectedCustomerDetail?.identityDocumentType === 'passport'
      ? t('customers.fileTypes.passport')
      : selectedCustomerDetail?.identityDocumentType === 'emirates_id'
        ? t('customers.fileTypes.emirates_id')
        : ''
  useEffect(() => {
    if (!selectedCustomerDetail || selectedCustomerDetail.id !== customerId) return
    const customerDetails = contractDetailsFromCustomer(selectedCustomerDetail)
    setDetails((previous) => ({
      ...previous,
      ...customerDetails,
      ...(canViewCustomerSensitive
        ? {}
        : {
            custIdNumber: previous.custIdNumber,
            custLicenseNumber: previous.custLicenseNumber,
            vatNumber: previous.vatNumber,
          }),
    }))
  }, [canViewCustomerSensitive, customerId, selectedCustomerDetail])

  useEffect(() => {
    if (!open) {
      linkedCustomerImagesRef.current = ''
      return
    }
    if (!customerId) {
      linkedCustomerImagesRef.current = ''
      setFiles((previous) => {
        let changed = false
        const next = { ...previous }
        for (const key of CUSTOMER_LINKED_FILE_KEYS) {
          if (key in next) {
            delete next[key]
            changed = true
          }
        }
        return changed ? next : previous
      })
      return
    }

    const documents = selectedCustomerDocumentsQuery.data?.items
    if (!documents || selectedCustomerDocumentsQuery.isFetching) return

    const loadKey = `${customerId}:${documents.map((item) => item.id).join(',')}`
    if (linkedCustomerImagesRef.current === loadKey) return

    let cancelled = false
    const objectUrls: string[] = []

    void (async () => {
      const nextFiles: Record<string, File[]> = {}

      const attachDocument = async (fileKey: string, source: CustomerDocument) => {
        const documentType = FILE_DOCUMENT_TYPES[fileKey]?.toLowerCase()
        const hasSaved = documentType
          ? savedDocuments.some(
              (document) => document.documentType.toLowerCase() === documentType,
            )
          : false
        if (hasSaved) return
        try {
          const previewUrl = await previewCustomerDocument({
            customerId,
            documentId: source.id,
          }).unwrap()
          objectUrls.push(previewUrl)
          if (cancelled) return
          const response = await fetch(previewUrl)
          if (!response.ok) return
          const blob = await response.blob()
          if (cancelled) return
          nextFiles[fileKey] = [
            new File([blob], source.originalFilename || `${fileKey}.jpg`, {
              type: source.mimeType || blob.type || 'application/octet-stream',
            }),
          ]
        } catch {
          // Skip images the user cannot preview; text fields still fill from the customer record.
        }
      }

      for (const { purpose, fileKey } of CUSTOMER_PROFILE_FILE_LINKS) {
        const source = findCustomerDocumentForPurpose(purpose, documents)
        if (!source) continue
        await attachDocument(fileKey, source)
        if (cancelled) return
      }

      if (isB2bVariant) {
        const tradeLicense = documents.find(
          (item) => item.status === 'active' && item.documentType === 'trade_license',
        )
        if (tradeLicense) {
          await attachDocument(fileKeys.tradeLicenseImage, tradeLicense)
          if (cancelled) return
        }
      }

      if (cancelled) return
      linkedCustomerImagesRef.current = loadKey
      if (Object.keys(nextFiles).length === 0) return
      setFiles((previous) => ({ ...previous, ...nextFiles }))
    })()

    return () => {
      cancelled = true
      for (const url of objectUrls) URL.revokeObjectURL(url)
    }
  }, [
    customerId,
    isB2bVariant,
    open,
    previewCustomerDocument,
    savedDocuments,
    selectedCustomerDocumentsQuery.data?.items,
    selectedCustomerDocumentsQuery.isFetching,
  ])

  const newCustomerType = customerTypeForContract(type, details.customerKind)
  const fixedCustomerType = type === 'b2c' || type === 'draft_b2c' || type === 'b2b' || type === 'draft_b2b'
  const vehicleYear = selectedVehicle?.year

  const documentsForField = (field: string) => {
    const type = FILE_DOCUMENT_TYPES[field]?.toLowerCase()
    return savedDocuments.filter((document) => document.documentType.toLowerCase() === type)
  }
  const existingDocumentCards = (field: string) => {
    const id = savedContract?.id ?? contract?.id
    if (!id) return null
    return documentsForField(field).map((document) => (
      <ExistingContractDocument
        key={document.id}
        contractId={id}
        document={document}
        canView={canViewSensitive}
        canRemove={canRemoveSavedDocuments}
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
    ))
  }

  /* ---- pricing ---- */
  const currency = quote.data?.currency ?? 'AED'
  const days = window ? Math.max(1, Math.ceil((Date.parse(window.endsAt) - Date.parse(window.startsAt)) / MS_PER_DAY)) : 0
  const period = details.rentalPeriod as RentalPeriod
  const customPeriodDays = Number.parseInt(details.customPeriodDays || '30', 10) || 30
  const applyProratedRental = activeEdit
    ? details.applyProratedRental === true
    : organizationQuery.data?.applyProratedRental === true ||
      (meQuery.data?.organization?.id === pricingOrganizationId &&
        meQuery.data.organization.applyProratedRental === true)
  const units = applyProratedRental ? Math.max(1, days || 1) : periodUnits(days, period, customPeriodDays)
  const unitLabel = applyProratedRental
    ? t('contracts.form.daysUnit')
    : period === 'weekly'
      ? t('contracts.form.weeks')
      : period === 'monthly'
        ? t('contracts.form.months')
        : period === 'yearly'
          ? t('contracts.form.years')
          : period === 'custom'
            ? t('contracts.form.periods')
            : t('contracts.form.daysUnit')
  const periodFee = (fee: number, qty = 1) =>
    periodFeeForWindow(fee, days, period, applyProratedRental, customPeriodDays) * qty
  const customExtrasTotal = Object.entries(details.customAddons).reduce((sum, [code, row]) => {
    if (!row.enabled) return sum
    const qty = Math.max(1, toNumber(row.qty) || 1)
    const addon = contractAddons.customExtras.find((item) => item.code === code)
    const oneTime = row.oneTime || addon?.chargeType === 'address_fee'
    return sum + (oneTime ? toNumber(row.fee) * qty : periodFee(toNumber(row.fee), qty))
  }, 0)
  const protectionTotal = details.protection.reduce((sum, code) => {
    const override = details.protectionFees[code]
    if (override != null && String(override).trim() !== '') {
      return sum + periodFee(toNumber(override))
    }
    const option = contractAddons.protectionOptions.find((row) => row.value === code)
    const catalog = resolveAddonFeeString(option ?? {}, period)
    return sum + periodFee(toNumber(catalog) || 0)
  }, 0)
  // Delivery / address fees stay one-shot; baby seats & insurance follow the rental billing policy.
  const extrasTotal =
    (details.deliver ? toNumber(details.deliveryFee) : 0) +
    (details.babySeats
      ? periodFee(toNumber(details.babySeatFee), Math.max(1, toNumber(details.babySeatCount)))
      : 0) +
    (details.insurance ? periodFee(toNumber(details.insuranceFee)) : 0) +
    customExtrasTotal +
    protectionTotal
  const pricing = computeContractTotals({
    rate: toNumber(details.dailyRate),
    units: applyProratedRental ? days : units,
    baseRental: periodFeeForWindow(
      toNumber(details.dailyRate),
      days,
      period,
      applyProratedRental,
      customPeriodDays,
    ),
    amountOverride: details.amountOverride,
    extrasTotal,
    addVat: details.addVat,
    amountContainsVat: details.amountContainsVat,
    vatRatePercent,
  })
  const grandTotal = pricing.total
  const advancePaid = details.advanceType === 'full' ? grandTotal : toNumber(details.advanceAmount)
  const depositPaid = toNumber(details.depositAmount)
  const paidTotal = advancePaid + depositPaid
  const balanceDue = Math.max(0, grandTotal - advancePaid)

  async function save(event: FormEvent) {
    event.preventDefault()
    const selectedFiles = Object.values(files).flat()
    if (selectedFiles.some((file) => !SUPPORTED_FILE_TYPES.has(file.type) || file.size > 5_000_000)) {
      setError(t('contracts.form.fileTypeOrSize'))
      setErrorFields([])
      return
    }
    if (needsOrganization || (activeEdit && (!vehicleId || !window))) {
      const missing: ContractFieldErrorItem[] = []
      if (needsOrganization) {
        missing.push({
          path: 'organizationId',
          labelKey: 'contracts.form.organization',
          message: t('contracts.form.organizationPlaceholder'),
        })
      }
      if (activeEdit && !vehicleId) {
        missing.push({
          path: 'vehicleId',
          labelKey: 'contracts.steps.vehicle',
          message: t('contracts.form.vehicleRequired'),
        })
      }
      if (activeEdit && !window) {
        missing.push({
          path: 'startsAt',
          labelKey: 'contracts.form.pickupDate',
          message: t('contracts.form.required'),
        })
      }
      setError(t('contracts.form.required'))
      setErrorFields(missing)
      return
    }
    if (hasDateErrors) {
      setError(t('contracts.form.fixDates'))
      setErrorFields(
        (Object.keys(dateErrors) as TextKey[]).map((key) => ({
          path: key,
          labelKey:
            key === 'custIdIssueDate'
              ? 'contracts.form.idIssue'
              : key === 'custIdExpiry'
                ? 'contracts.form.idExpiry'
                : key === 'custLicenseIssue'
                  ? 'contracts.form.licenseIssue'
                  : key === 'custLicenseExpiry'
                    ? 'contracts.form.licenseExpiry'
                    : key === 'tradeLicenseExpiry'
                      ? 'contracts.form.tradeLicenseExpiry'
                      : key === 'custDob'
                        ? 'contracts.form.dob'
                        : 'contracts.form.required',
          message: t(dateErrors[key]!),
        })),
      )
      return
    }
    if (activeEdit && !details.hirerActingAsDriver && !details.chauffeur && !details.drvName.trim()) {
      setError(t('contracts.form.primaryDriverNameRequired'))
      setErrorFields([
        {
          path: 'drvName',
          labelKey: 'contracts.form.primaryDriverName',
          message: t('contracts.form.primaryDriverNameRequired'),
        },
      ])
      return
    }
    const incompleteAdditional = details.additionalDrivers.findIndex(
      (row) => row.name.trim() && !row.licenseNumber.trim(),
    )
    if (incompleteAdditional >= 0) {
      setError(t('contracts.form.additionalDriverLicenseRequired'))
      setErrorFields([
        {
          path: `additionalDrivers.${incompleteAdditional}.licenseNumber`,
          labelKey: 'contracts.form.licenseNumber',
          message: t('contracts.form.additionalDriverLicenseRequired'),
        },
      ])
      return
    }
    if (details.addDriver && !details.addDriverName.trim() && !details.additionalDrivers.length) {
      setError(t('contracts.form.additionalDriverNameRequired'))
      setErrorFields([
        {
          path: 'addDriverName',
          labelKey: 'contracts.form.driverName',
          message: t('contracts.form.additionalDriverNameRequired'),
        },
      ])
      return
    }
    setNotice(undefined)
    setPending(true)
    setError(undefined)
    setErrorFields([])
    let createdDuringSubmit: string | undefined
    try {
      let newCustomerBody: ContractWriteBody['newCustomer']
      if (!customerId) {
        const customerBranchId = selectedVehicle?.branchId || branchId
        const hasTypedCustomer = Boolean(
          newCustomer.firstName.trim() ||
            newCustomer.lastName.trim() ||
            newCustomer.legalName.trim() ||
            newCustomer.phone.trim() ||
            details.custName.trim() ||
            details.businessName.trim(),
        )
        if (!activeEdit && !hasTypedCustomer) {
          newCustomerBody = undefined
        } else if (!customerBranchId) {
          setError(t('contracts.form.vehicleRequired'))
          return
        } else {
        const parsedCustomer = customerFormSchema.safeParse({
          ...newCustomer,
          organizationId,
          branchId: customerBranchId,
          type: newCustomerType,
          ...(isB2bVariant
            ? {
                legalName: details.businessName || newCustomer.legalName,
                line1: details.businessAddress || newCustomer.line1,
                registrationNumber: details.tradeLicenseNumber || newCustomer.registrationNumber,
                taxNumber: details.taxRegNumber || newCustomer.taxNumber,
                vatNumber: details.vatNumber || newCustomer.vatNumber,
              }
            : {}),
          // Keep OCR / ID section values on the customer record for lease creates.
          // Prefer the visible form fields (details) over stale OCR values on newCustomer.
          ...(isLeaseFlow
            ? {
                identityNumber: details.custIdNumber || newCustomer.identityNumber,
                identityIssuedOn: details.custIdIssueDate || newCustomer.identityIssuedOn,
                identityIssuePlace: details.custIdIssuePlace || newCustomer.identityIssuePlace,
                identityExpiresOn: details.custIdExpiry || newCustomer.identityExpiresOn,
                licenseNumber: details.custLicenseNumber || newCustomer.licenseNumber,
                licenseIssuedOn: details.custLicenseIssue || newCustomer.licenseIssuedOn,
                licenseExpiresOn: details.custLicenseExpiry || newCustomer.licenseExpiresOn,
                nationality: details.custNationality || newCustomer.nationality,
                dateOfBirth: details.custDob || newCustomer.dateOfBirth,
              }
            : {}),
        })
        if (!parsedCustomer.success) {
          const fieldErrors: Record<string, string> = {}
          for (const issue of parsedCustomer.error.issues) {
            const path = issue.path.map(String).join('.') || 'newCustomer'
            if (!fieldErrors[path]) fieldErrors[path] = tm(issue.message)
          }
          setErrorFields(
            contractFieldErrorsFromApi({
              status: 422,
              message: 'errors.http422',
              fieldErrors,
            }),
          )
          setError(t('errors.http422'))
          return
        }
          newCustomerBody = toCustomerCreateBody(parsedCustomer.data)
        }
      }
      const customerName = newCustomerType === 'corporate'
        ? (details.businessName || newCustomer.legalName).trim()
        : [newCustomer.firstName, newCustomer.middleName, newCustomer.lastName]
            .map((value) => value.trim())
            .filter(Boolean)
            .join(' ')
      const selectedStaffDriver = (staffDrivers.data?.items ?? []).find(
        (employee) => employee.id === details.staffDriver,
      )
      const staffDriverName = selectedStaffDriver
        ? employeeLabel(selectedStaffDriver)
        : details.staffDriverName
      const selectedSalesAgent = (salesAgents.data?.items ?? []).find(
        (employee) => employee.id === details.salesAgent,
      )
      const salesAgentName = selectedSalesAgent
        ? employeeLabel(selectedSalesAgent)
        : details.salesAgentName
      const partyDetails = syncLegacyAdditionalDriverFields({
        ...details,
        custName: details.custName || customerName,
        hirerActingAsDriver: details.hirerActingAsDriver !== false,
        ...(details.hirerActingAsDriver !== false
          ? {
              drvName: details.custName || customerName,
              drvMobile: details.custMobile || newCustomer.phone.trim(),
              drvDob: details.custDob || newCustomer.dateOfBirth,
              drvNationality: details.custNationality || newCustomer.nationality.trim(),
              drvIdNumber: details.custIdNumber,
              drvIdExpiry: details.custIdExpiry,
              drvLicenseNumber: details.custLicenseNumber,
              drvLicenseIssue: details.custLicenseIssue,
              drvLicenseExpiry: details.custLicenseExpiry,
              primaryDriverCustomerId: customerId || details.primaryDriverCustomerId,
            }
          : {}),
      })
      const formDetails = {
        ...partyDetails,
        staffDriverEmployeeId: details.staffDriver,
        staffDriverName,
        salesAgentEmployeeId: details.salesAgent,
        salesAgentName,
        ...(customerId
          ? {}
          : {
              custName: customerName,
              custMobile: newCustomer.phone.trim(),
              custEmail: newCustomer.email.trim(),
              custNationality: newCustomer.nationality.trim(),
              custDob: newCustomer.dateOfBirth,
              custAddress: (
                isB2bVariant
                  ? details.businessAddress || newCustomer.line1
                  : newCustomer.line1
              ).trim(),
              customerKind: newCustomerType === 'corporate' ? 'organization' : 'individual',
              vatNumber: (isB2bVariant ? details.vatNumber : newCustomer.vatNumber).trim(),
            }),
        rentalDays: days,
        rentalUnits: units,
        applyProratedRental,
        currency,
        // Active edits must not rebuild money from rate × full window — extensions already
        // billed separately and bumped into the snapshot totals.
        ...(activeEdit
          ? {
              netAmount: details.netAmount || money(pricing.net),
              vatAmount: details.vatAmount || money(pricing.vat),
              grandTotal: details.grandTotal || money(grandTotal),
              advancePaid: details.advancePaid || money(advancePaid),
              paidTotal: details.paidTotal || money(paidTotal),
              balanceDue: details.balanceDue || money(balanceDue),
            }
          : {
              netAmount: money(pricing.net),
              vatAmount: money(pricing.vat),
              grandTotal: money(grandTotal),
              advancePaid: money(advancePaid),
              paidTotal: money(paidTotal),
              balanceDue: money(balanceDue),
            }),
      }
      const writableDetails = activeEdit
        ? Object.fromEntries(
            Object.entries(formDetails).filter(([key]) => !ACTIVE_LOCKED_DETAIL_KEYS.has(key)),
          )
        : formDetails
      const resolvedCustomerName =
        selectedCustomer?.displayName ||
        selectedCustomerDetail?.displayName ||
        customerName ||
        details.custName
      const body: ContractWriteBody = {
        organizationId: organizationId || undefined,
        ...(activeEdit
          ? {}
          : {
              type,
              customerId: customerId || undefined,
              newCustomer: newCustomerBody,
              vehicleId: vehicleId || undefined,
              startsAt: window?.startsAt,
              endsAt: window?.endsAt,
              // Signer defaults to the customer name; the Signature section was removed from this form.
              signerName: resolvedCustomerName.trim() || undefined,
            }),
        driverName:
          primaryDriverNameFromDetails({
            ...formDetails,
            custName: resolvedCustomerName || formDetails.custName,
          }) ||
          resolvedCustomerName.trim() ||
          undefined,
        authorizedContactName: authorizedContactName.trim() || undefined,
        lenderName: lenderName.trim() || undefined,
        borrowCost: borrowCost.trim() || undefined,
        notes: notes.trim() || undefined,
        details: writableDetails,
      }
      const bodySnapshot = JSON.stringify(body)
      const saved = savedContract && savedBody === bodySnapshot
        ? savedContract
        : await onSubmit(body, savedContract?.id ?? contract?.id)
      if (!contract?.id) createdDuringSubmit = saved.id
      setSavedContract(saved)
      setSavedBody(bodySnapshot)
      if (newCustomerBody) {
        setCustomerId(saved.customerId)
        setDetails((previous) => ({
          ...previous,
          custName: customerName,
          custMobile: newCustomer.phone.trim(),
          custEmail: newCustomer.email.trim(),
          custNationality: newCustomer.nationality.trim(),
          custDob: newCustomer.dateOfBirth,
          custAddress: newCustomer.line1.trim(),
          customerKind: newCustomerType === 'corporate' ? 'organization' : 'individual',
          vatNumber: newCustomer.vatNumber.trim(),
        }))
      }
      for (const documentId of removedDocumentIds) {
        await deleteContractDocument({ id: saved.id, documentId }).unwrap()
        setSavedDocuments((previous) => previous.filter((document) => document.id !== documentId))
        setRemovedDocumentIds((previous) => previous.filter((id) => id !== documentId))
      }
      for (const [field, selected] of Object.entries(files)) {
        const documentType = FILE_DOCUMENT_TYPES[field]
        if (!documentType) continue
        for (const file of selected) {
          const uploaded = await uploadContractDocument({
            id: saved.id,
            body: {
              documentType,
              filename: file.name,
              mimeType: file.type,
              contentBase64: await fileToBase64(file),
            },
          }).unwrap()
          setSavedDocuments((previous) => [uploaded, ...previous])
          setFiles((previous) => ({
            ...previous,
            [field]: (previous[field] ?? []).filter((item) => item !== file),
          }))
        }
      }
      onClose()
    } catch (caught) {
      if (createdDuringSubmit) {
        await abortContractCreate({ contractId: createdDuringSubmit }).unwrap().catch(() => undefined)
        setSavedContract(undefined)
        setSavedBody(undefined)
      }
      const normalized = normalizeApiError(caught)
      const fields = contractFieldErrorsFromApi(normalized)
      setErrorFields(fields)
      setError(normalized.message)
    } finally {
      setPending(false)
    }
  }

  if (!matchesVariant || !isLeaseFlow) return null

  return (
    <Modal
      open={open}
      size="wide"
      title={
        isEdit
          ? t(`contracts.editTitle.${type}` as MessageKey)
          : t(`contracts.createTitle.${type}` as MessageKey)
      }
      description={t('contracts.form.description', { timezone: timeZone })}
      onClose={onClose}
    >
      <FormErrorBoundary key={formKey} onReset={() => setFormKey((value) => value + 1)}>
        <form className="grid gap-4" onSubmit={(event) => void save(event)} noValidate>
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            {/* ---------------------------------------------------- type + tax */}
            <Section title={t('contracts.steps.type')} wide>
              <FieldGrid cols={2}>
                <Input
                  label={t('contracts.form.type')}
                  required
                  readOnly
                  value={t(`contracts.type.${type}` as MessageKey)}
                />
                <Select
                  label={t('contracts.form.emirate')}
                  {...text('emirate')}
                  options={formOptions.emirateOptions}
                />
              </FieldGrid>
              {organizations.required ? (
                isEdit ? (
                  readOnlyField(
                    t('contracts.form.organization'),
                    organizations.options.find((item) => item.value === organizationId)?.label ??
                      organizationId,
                  )
                ) : (
                  <Select
                    label={t('contracts.form.organization')}
                    value={organizationId}
                    required
                    onChange={(event) => setOrganizationId(event.target.value)}
                    options={[
                      { value: '', label: t('contracts.form.organizationPlaceholder') },
                      ...organizations.options,
                    ]}
                  />
                )
              ) : null}
            </Section>

            {isB2bVariant ? (
              <ContractBusinessSection
                details={details}
                onDetailChange={set}
                files={files}
                onFilesChange={(key, next) =>
                  setFiles((previous) => ({ ...previous, [key]: next }))
                }
                tradeLicenseExpiryError={dateErrors.tradeLicenseExpiry}
                existingTradeLicenseCards={existingDocumentCards(fileKeys.tradeLicenseImage)}
                existingLpoCards={existingDocumentCards(fileKeys.lpoAttachment)}
                readOnly={activeEdit}
              />
            ) : null}

            {/* ------------------------------------------------ customer/driver */}
            <Section title={t('contracts.steps.customer')} wide>
              <FieldGrid>
                <Select
                  label={t('contracts.form.customer')}
                  value={customerId}
                  disabled={activeEdit}
                  onChange={(event) => {
                    const id = event.target.value
                    const selected = customers.data?.items.find((customer) => customer.id === id)
                    linkedCustomerImagesRef.current = ''
                    setCustomerId(id)
                    if (selected?.branchId) setBranchId(selected.branchId)
                    setFiles((previous) => {
                      let changed = false
                      const next = { ...previous }
                      for (const key of CUSTOMER_LINKED_FILE_KEYS) {
                        if (key in next) {
                          delete next[key]
                          changed = true
                        }
                      }
                      return changed ? next : previous
                    })
                    setDetails((previous) => ({
                      ...previous,
                      custName: selected?.displayName ?? '',
                      custMobile: selected?.phone ?? '',
                      custEmail: selected?.email ?? '',
                      custNationality: '',
                      custDob: '',
                      custAddress: '',
                      custIdNumber: '',
                      custIdExpiry: '',
                      custIdIssueDate: '',
                      custIdIssuePlace: '',
                      custLicenseNumber: '',
                      custLicenseIssue: '',
                      custLicenseExpiry: '',
                      customerKind:
                        selected?.customerType ??
                        (selected?.type === 'corporate' ? 'organization' : 'individual'),
                      vatNumber: isB2bVariant ? previous.vatNumber : '',
                      residency: '',
                      ...(isB2bVariant
                        ? {
                            businessName: '',
                            businessAddress: '',
                            taxRegNumber: '',
                            tradeLicenseNumber: '',
                            tradeLicenseExpiry: '',
                          }
                        : {}),
                    }))
                  }}
                  options={customerOptions}
                />
                {isB2bVariant ? (
                  <Input
                    label={t('contracts.form.contact')}
                    value={authorizedContactName}
                    onChange={(event) => setAuthorizedContactName(event.target.value)}
                  />
                ) : null}
              </FieldGrid>
              {customerId ? (
                <Link
                  className="text-brand w-fit text-sm font-medium hover:underline"
                  to={`${appConfig.routes.customers}/${encodeURIComponent(customerId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('contracts.form.openCustomer')}
                </Link>
              ) : null}
              {customers.isLoading ? <p className="text-muted text-sm">{t('common.loading')}</p> : null}

              {customerId ? (
                <div className="border-line bg-control/40 grid gap-2 rounded-xl border p-4">
                  <p className="text-muted text-sm">{t('contracts.form.selectedCustomerLocked')}</p>
                  {selectedCustomerQuery.isLoading ? (
                    <p className="text-muted text-sm">{t('common.loading')}</p>
                  ) : null}
                  {selectedCustomerQuery.error ? (
                    <p className="text-danger text-sm">
                      {normalizeApiError(selectedCustomerQuery.error).message}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted text-sm">{t('contracts.form.newCustomerHint')}</p>
              )}

              <FieldGrid cols={2}>
                {customerId ? (
                  readOnlyField(t('contracts.form.customerType'), selectedCustomerTypeLabel)
                ) : fixedCustomerType ? (
                  readOnlyField(
                    t('contracts.form.customerType'),
                    newCustomerType === 'corporate'
                      ? t('customers.types.corporate')
                      : t('customers.types.individual'),
                  )
                ) : (
                  <ChoiceGroup
                    label={t('contracts.form.customerType')}
                    options={formOptions.customerKindOptions}
                    value={details.customerKind}
                    onChange={(value) => set('customerKind', value)}
                  />
                )}
                {customerId ? (
                  readOnlyField(
                    t('contracts.form.customerNationality'),
                    formOptions.residencyOptions.find(
                      (option) => option.value === (selectedCustomerDetail?.residency ?? details.residency),
                    )?.label ?? (selectedCustomerDetail?.residency ?? details.residency),
                  )
                ) : (
                  <ChoiceGroup
                    label={t('contracts.form.customerNationality')}
                    options={formOptions.residencyOptions}
                    value={details.residency}
                    onChange={(value) => set('residency', value)}
                  />
                )}
              </FieldGrid>

              <SubHeading>{t('contracts.form.personal')}</SubHeading>
              <FieldGrid>
                {customerId ? (
                  selectedCustomer?.type === 'corporate' ||
                  selectedCustomerDetail?.type === 'corporate' ? (
                    <>
                      {readOnlyField(
                        t('customers.form.legalName'),
                        selectedCustomerDetail?.corporate?.legalName ??
                          selectedCustomer?.displayName ??
                          details.custName,
                      )}
                      {readOnlyField(
                        t('customers.form.tradeName'),
                        selectedCustomerDetail?.corporate?.tradeName,
                      )}
                      {readOnlyField(
                        t('customers.form.registrationNumber'),
                        selectedCustomerDetail?.corporate?.registrationNumber,
                      )}
                      {readOnlyField(
                        t('customers.form.taxNumber'),
                        selectedCustomerDetail?.corporate?.taxNumber,
                      )}
                    </>
                  ) : (
                    <>
                      {readOnlyField(
                        t('customers.form.firstName'),
                        selectedCustomerDetail?.individual?.firstName ??
                          (selectedCustomer?.displayName ?? details.custName).split(' ')[0],
                      )}
                      {readOnlyField(
                        t('customers.form.middleName'),
                        selectedCustomerDetail?.individual?.middleName,
                      )}
                      {readOnlyField(
                        t('customers.form.lastName'),
                        selectedCustomerDetail?.individual?.lastName,
                      )}
                      {readOnlyField(
                        t('customers.form.dateOfBirth'),
                        selectedCustomerDetail?.individual?.dateOfBirth ?? details.custDob,
                        'date',
                      )}
                      {readOnlyField(
                        t('customers.form.nationality'),
                        selectedCustomerDetail?.individual?.nationality ?? details.custNationality,
                      )}
                    </>
                  )
                ) : newCustomerType === 'corporate' ? (
                  isB2bVariant ? (
                    <Input label={t('customers.form.tradeName')} {...customerText('tradeName')} />
                  ) : (
                    <>
                      <Input label={t('customers.form.legalName')} required {...customerText('legalName')} />
                      <Input label={t('customers.form.tradeName')} {...customerText('tradeName')} />
                      <Input label={t('customers.form.registrationNumber')} dir="ltr" {...customerText('registrationNumber')} />
                      <Input label={t('customers.form.taxNumber')} dir="ltr" {...customerText('taxNumber')} />
                    </>
                  )
                ) : (
                  <>
                    <Input label={t('customers.form.firstName')} required autoComplete="given-name" {...customerText('firstName')} />
                    <Input label={t('customers.form.middleName')} autoComplete="additional-name" {...customerText('middleName')} />
                    <Input label={t('customers.form.lastName')} required autoComplete="family-name" {...customerText('lastName')} />
                    <Input label={t('customers.form.dateOfBirth')} type="date" {...customerText('dateOfBirth')} />
                    <Input label={t('customers.form.nationality')} {...customerText('nationality')} />
                  </>
                )}
                {customerId ? (
                  <>
                    {readOnlyField(
                      t('common.phone'),
                      selectedCustomerDetail?.phone ?? selectedCustomer?.phone ?? details.custMobile,
                      'tel',
                    )}
                    {readOnlyField(
                      t('customers.form.alternatePhone'),
                      selectedCustomerDetail?.alternatePhone,
                      'tel',
                    )}
                    {readOnlyField(
                      t('common.email'),
                      selectedCustomerDetail?.email ?? selectedCustomer?.email ?? details.custEmail,
                      'email',
                    )}
                    {!isB2bVariant
                      ? readOnlyField(
                          t('customers.form.vatNumber'),
                          selectedCustomerDetail?.vatNumber ?? details.vatNumber,
                        )
                      : null}
                  </>
                ) : (
                  <>
                    <Input label={t('common.phone')} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" {...customerText('phone')} />
                    <Input label={t('common.email')} type="email" autoComplete="email" dir="ltr" {...customerText('email')} />
                    {!isB2bVariant ? (
                      <Input label={t('customers.form.vatNumber')} dir="ltr" {...customerText('vatNumber')} />
                    ) : null}
                  </>
                )}
              </FieldGrid>
              <FieldGrid>
                {customerId ? (
                  <>
                    {readOnlyField(
                      t('customers.form.line1'),
                      selectedCustomerDetail?.address?.line1,
                    )}
                    {readOnlyField(t('customers.form.city'), selectedCustomerDetail?.address?.city)}
                    {readOnlyField(
                      t('customers.form.country'),
                      selectedCustomerDetail?.address?.country,
                    )}
                  </>
                ) : (
                  <>
                    <Input label={t('customers.form.line1')} {...customerText('line1')} />
                    <Input label={t('customers.form.city')} {...customerText('city')} />
                    <Input label={t('customers.form.country')} {...customerText('country')} />
                  </>
                )}
              </FieldGrid>

              <SubHeading
                action={
                  isB2cFlow ? (
                    <button
                      type="button"
                      className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                      onClick={() => setOcrKind('identity')}
                    >
                      <CameraIcon className="size-3.5" />
                      {t('contracts.ocr.scanIdentity')}
                    </button>
                  ) : null
                }
              >
                {isB2cFlow ? (
                  <button
                    type="button"
                    className="hover:text-brand text-start transition-colors"
                    onClick={() => setOcrKind('identity')}
                  >
                    {t('contracts.form.idSection')}
                  </button>
                ) : (
                  t('contracts.form.idSection')
                )}
              </SubHeading>
              <FieldGrid>
                {customerId ? (
                  <>
                    {readOnlyField(
                      t('customers.form.identityDocumentType'),
                      selectedIdentityDocumentType,
                    )}
                    {readOnlyField(t('contracts.form.idNumber'), details.custIdNumber)}
                    {readOnlyField(t('contracts.form.idIssue'), details.custIdIssueDate, 'date')}
                    {readOnlyField(t('contracts.form.idPlace'), details.custIdIssuePlace)}
                    {readOnlyField(t('contracts.form.idExpiry'), details.custIdExpiry, 'date')}
                  </>
                ) : (
                  <>
                    <Input label={t('contracts.form.idNumber')} dir="ltr" {...text('custIdNumber')} />
                    {dateField('custIdIssueDate', t('contracts.form.idIssue'))}
                    <Input label={t('contracts.form.idPlace')} {...text('custIdIssuePlace')} />
                    {dateField('custIdExpiry', t('contracts.form.idExpiry'))}
                  </>
                )}
                <div className="grid min-w-0 gap-2">
                  <FileField label={t('contracts.form.idImage')} {...file(fileKeys.idImage)} />
                  {existingDocumentCards(fileKeys.idImage)}
                </div>
                <div className="grid min-w-0 gap-2">
                  <FileField label={t('contracts.form.idExpiryImage')} {...file(fileKeys.idExpiryImage)} />
                  {existingDocumentCards(fileKeys.idExpiryImage)}
                </div>
              </FieldGrid>

              {details.hirerActingAsDriver ? (
                <>
                  <SubHeading
                    action={
                      isB2cFlow ? (
                        <button
                          type="button"
                          className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                          onClick={() => setOcrKind('license')}
                        >
                          <CameraIcon className="size-3.5" />
                          {t('contracts.ocr.scanLicense')}
                        </button>
                      ) : null
                    }
                  >
                    {t('contracts.form.licenseSection')}
                  </SubHeading>
                  <FieldGrid>
                    {customerId ? (
                      <>
                        {readOnlyField(t('contracts.form.licenseNumber'), details.custLicenseNumber)}
                        {readOnlyField(t('contracts.form.licenseIssue'), details.custLicenseIssue, 'date')}
                        {readOnlyField(t('contracts.form.licenseExpiry'), details.custLicenseExpiry, 'date')}
                      </>
                    ) : (
                      <>
                        <Input label={t('contracts.form.licenseNumber')} dir="ltr" {...text('custLicenseNumber')} />
                        {dateField('custLicenseIssue', t('contracts.form.licenseIssue'))}
                        {dateField('custLicenseExpiry', t('contracts.form.licenseExpiry'))}
                      </>
                    )}
                    <div className="grid min-w-0 gap-2">
                      <FileField label={t('contracts.form.licenseImage')} {...file(fileKeys.licenseImage)} />
                      {existingDocumentCards(fileKeys.licenseImage)}
                    </div>
                    <div className="grid min-w-0 gap-2">
                      <FileField label={t('contracts.form.licenseExpiryImage')} {...file(fileKeys.licenseExpiryImage)} />
                      {existingDocumentCards(fileKeys.licenseExpiryImage)}
                    </div>
                  </FieldGrid>
                </>
              ) : null}
              <FieldGrid>
                <div className="grid min-w-0 gap-2">
                  {isB2cFlow ? (
                    <div className="grid min-w-0 gap-1.5">
                      <span className="text-sm font-medium">{t('contracts.form.signatureImage')}</span>
                      <button
                        type="button"
                        className="border-line bg-surface hover:border-brand flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-md border border-dashed px-3 py-2 text-sm"
                        onClick={() => setSignaturePadOpen(true)}
                      >
                        <PencilIcon className="text-brand size-4 shrink-0" />
                        <span className="text-brand shrink-0 font-medium">
                          {t('contracts.signaturePad.openPad')}
                        </span>
                        <span className="text-muted min-w-0 truncate">
                          {(files[fileKeys.signature] ?? []).length > 0
                            ? (files[fileKeys.signature]?.[0]?.name ?? '')
                            : t('contracts.form.noFileChosen')}
                        </span>
                      </button>
                      {(files[fileKeys.signature] ?? []).length > 0 ? (
                        <ul className="flex flex-wrap gap-2">
                          {(files[fileKeys.signature] ?? []).map((signatureFile, index) => (
                            <li
                              key={`${signatureFile.name}-${index}`}
                              className="border-line flex max-w-full items-center gap-2 rounded-md border p-1.5 text-xs"
                            >
                              <span className="min-w-0 max-w-40 truncate">{signatureFile.name}</span>
                              <button
                                type="button"
                                className="text-muted hover:text-danger min-h-8 px-2 text-base leading-none"
                                aria-label={t('contracts.form.removeFile', { name: signatureFile.name })}
                                onClick={() =>
                                  setFiles((previous) => ({
                                    ...previous,
                                    [fileKeys.signature]: (previous[fileKeys.signature] ?? []).filter(
                                      (_, position) => position !== index,
                                    ),
                                  }))
                                }
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : (
                    <FileField
                      label={t('contracts.form.signatureImage')}
                      accept="image/jpeg,image/png,image/webp"
                      {...file(fileKeys.signature)}
                    />
                  )}
                  {existingDocumentCards(fileKeys.signature)}
                </div>
              </FieldGrid>

              <SubHeading>{t('contracts.form.primaryDriverSection')}</SubHeading>
              <Check
                label={t('contracts.form.hirerActingAsDriver')}
                checked={details.hirerActingAsDriver}
                onChange={(checked) => {
                  setDetails((previous) => ({
                    ...previous,
                    hirerActingAsDriver: checked,
                    ...(checked
                      ? {
                          drvName: previous.custName,
                          drvMobile: previous.custMobile,
                          drvDob: previous.custDob,
                          drvNationality: previous.custNationality,
                          drvIdNumber: previous.custIdNumber,
                          drvIdExpiry: previous.custIdExpiry,
                          drvLicenseNumber: previous.custLicenseNumber,
                          drvLicenseIssue: previous.custLicenseIssue,
                          drvLicenseExpiry: previous.custLicenseExpiry,
                          primaryDriverCustomerId: customerId || previous.primaryDriverCustomerId,
                        }
                      : {}),
                  }))
                }}
              />
              {details.hirerActingAsDriver ? (
                <p className="text-muted text-sm">{t('contracts.form.hirerActingAsDriverHint')}</p>
              ) : (
                <FieldGrid cols={4}>
                  <Input label={t('contracts.form.primaryDriverName')} {...text('drvName')} />
                  <Input
                    label={t('contracts.form.mobile')}
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    {...text('drvMobile')}
                  />
                  {dateField('drvDob', t('contracts.form.dob'))}
                  <Input label={t('contracts.form.nationality')} {...text('drvNationality')} />
                  <Input label={t('contracts.form.idNumber')} dir="ltr" {...text('drvIdNumber')} />
                  {dateField('drvIdExpiry', t('contracts.form.idExpiry'))}
                  <Input
                    label={t('contracts.form.licenseNumber')}
                    dir="ltr"
                    {...text('drvLicenseNumber')}
                  />
                  {dateField('drvLicenseIssue', t('contracts.form.licenseIssue'))}
                  {dateField('drvLicenseExpiry', t('contracts.form.licenseExpiry'))}
                  <Input label={t('contracts.form.licensePlace')} {...text('drvLicensePlace')} />
                  <Input
                    label={t('contracts.form.licenseCountry')}
                    {...text('drvLicenseCountry')}
                  />
                  <Input
                    label={t('contracts.form.licenseCategory')}
                    {...text('drvLicenseCategory')}
                  />
                </FieldGrid>
              )}

              <SubHeading>{t('contracts.form.additionalDriver')}</SubHeading>
              <Check
                label={t('contracts.form.additionalDriverQuestion')}
                checked={details.additionalDrivers.length > 0 || details.addDriver}
                onChange={(checked) => {
                  setDetails((previous) => {
                    if (!checked) {
                      return syncLegacyAdditionalDriverFields({
                        ...previous,
                        additionalDrivers: [],
                        addDriver: false,
                      })
                    }
                    if (previous.additionalDrivers.length) return previous
                    const seed = previous.addDriverName.trim()
                      ? {
                          ...emptyAdditionalDriver(),
                          customerId: previous.additionalDriverCustomerId,
                          name: previous.addDriverName,
                          mobile: previous.addDriverMobile,
                          licenseNumber: previous.addDriverLicense,
                          licenseExpiry: previous.addDriverLicenseExpiry,
                        }
                      : emptyAdditionalDriver()
                    return syncLegacyAdditionalDriverFields({
                      ...previous,
                      additionalDrivers: [seed],
                      addDriver: true,
                    })
                  })
                }}
              />
              {details.additionalDrivers.length > 0 ? (
                <div className="grid gap-4">
                  {details.additionalDrivers.map((row, index) => (
                    <div
                      key={`additional-driver-${index}`}
                      className="border-line grid gap-3 rounded-xl border p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium">
                          {t('contracts.form.additionalDriverN', { n: index + 1 })}
                        </p>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setDetails((previous) =>
                              syncLegacyAdditionalDriverFields({
                                ...previous,
                                additionalDrivers: previous.additionalDrivers.filter(
                                  (_, rowIndex) => rowIndex !== index,
                                ),
                              }),
                            )
                          }}
                        >
                          {t('contracts.form.removeDriver')}
                        </Button>
                      </div>
                      <FieldGrid cols={4}>
                        <Input
                          label={t('contracts.form.driverName')}
                          value={row.name}
                          onChange={(event) => {
                            const value = event.target.value
                            setDetails((previous) => {
                              const nextRows = previous.additionalDrivers.map((item, rowIndex) =>
                                rowIndex === index ? { ...item, name: value } : item,
                              )
                              return syncLegacyAdditionalDriverFields({
                                ...previous,
                                additionalDrivers: nextRows,
                              })
                            })
                          }}
                        />
                        <Input
                          label={t('contracts.form.mobile')}
                          type="tel"
                          inputMode="tel"
                          dir="ltr"
                          value={row.mobile}
                          onChange={(event) => {
                            const value = event.target.value
                            setDetails((previous) => {
                              const nextRows = previous.additionalDrivers.map((item, rowIndex) =>
                                rowIndex === index ? { ...item, mobile: value } : item,
                              )
                              return syncLegacyAdditionalDriverFields({
                                ...previous,
                                additionalDrivers: nextRows,
                              })
                            })
                          }}
                        />
                        <Input
                          label={t('contracts.form.licenseNumber')}
                          dir="ltr"
                          value={row.licenseNumber}
                          onChange={(event) => {
                            const value = event.target.value
                            setDetails((previous) => {
                              const nextRows = previous.additionalDrivers.map((item, rowIndex) =>
                                rowIndex === index ? { ...item, licenseNumber: value } : item,
                              )
                              return syncLegacyAdditionalDriverFields({
                                ...previous,
                                additionalDrivers: nextRows,
                              })
                            })
                          }}
                        />
                        <Input
                          label={t('contracts.form.licenseExpiry')}
                          type="date"
                          dir="ltr"
                          value={row.licenseExpiry}
                          onChange={(event) => {
                            const value = event.target.value
                            setDetails((previous) => {
                              const nextRows = previous.additionalDrivers.map((item, rowIndex) =>
                                rowIndex === index ? { ...item, licenseExpiry: value } : item,
                              )
                              return syncLegacyAdditionalDriverFields({
                                ...previous,
                                additionalDrivers: nextRows,
                              })
                            })
                          }}
                        />
                      </FieldGrid>
                      {row.customerId ? (
                        <Link
                          className="text-brand w-fit text-sm font-medium hover:underline"
                          to={`${appConfig.routes.customers}/${encodeURIComponent(row.customerId)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t('contracts.form.openCustomer')}
                        </Link>
                      ) : null}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setDetails((previous) =>
                        syncLegacyAdditionalDriverFields({
                          ...previous,
                          additionalDrivers: [...previous.additionalDrivers, emptyAdditionalDriver()],
                        }),
                      )
                    }}
                  >
                    {t('contracts.form.addAnotherDriver')}
                  </Button>
                </div>
              ) : null}
            </Section>

            <Section
              wide
              title={t('contracts.form.staffSource')}
              hint={t('contracts.form.staffHint')}
            >
              <Check label={t('contracts.form.chauffeur')} {...flag('chauffeur')} />
              <Select
                label={details.chauffeur ? t('contracts.form.chauffeurSelect') : t('contracts.form.staffDriver')}
                value={details.staffDriver}
                onChange={(event) => {
                  const id = event.target.value
                  const selected = (staffDrivers.data?.items ?? []).find((employee) => employee.id === id)
                  setDetails((previous) => ({
                    ...previous,
                    staffDriver: id,
                    staffDriverEmployeeId: id,
                    staffDriverName: selected ? employeeLabel(selected) : '',
                  }))
                }}
                options={[
                  { value: '', label: t('contracts.form.selectDriver') },
                  ...(details.staffDriver &&
                  !(staffDrivers.data?.items ?? []).some((employee) => employee.id === details.staffDriver)
                    ? [{
                        value: details.staffDriver,
                        label: details.staffDriverName || details.staffDriver,
                      }]
                    : []),
                  ...(staffDrivers.data?.items ?? []).map((employee) => ({
                    value: employee.id,
                    label: employeeLabel(employee),
                  })),
                ]}
              />
              {!canViewEmployees ? (
                <p className="text-muted text-sm">{t('contracts.form.staffDriverPermission')}</p>
              ) : staffDrivers.isLoading ? (
                <p className="text-muted text-sm">{t('common.loading')}</p>
              ) : null}
              <FieldGrid cols={2}>
                <Select label={t('contracts.form.source')} {...text('source')} options={formOptions.sourceOptions} />
                <Select
                  label={t('contracts.form.salesAgent')}
                  value={details.salesAgent}
                  onChange={(event) => {
                    const id = event.target.value
                    const selected = (salesAgents.data?.items ?? []).find((employee) => employee.id === id)
                    setDetails((previous) => ({
                      ...previous,
                      salesAgent: id,
                      salesAgentEmployeeId: id,
                      salesAgentName: selected ? employeeLabel(selected) : '',
                    }))
                  }}
                  options={[
                    { value: '', label: t('contracts.form.selectSalesAgent') },
                    ...(details.salesAgent &&
                    !(salesAgents.data?.items ?? []).some((employee) => employee.id === details.salesAgent)
                      ? [{
                          value: details.salesAgent,
                          label: details.salesAgentName || details.salesAgent,
                        }]
                      : []),
                    ...(salesAgents.data?.items ?? []).map((employee) => ({
                      value: employee.id,
                      label: employeeLabel(employee),
                    })),
                  ]}
                />
              </FieldGrid>
              {!canViewEmployees ? (
                <p className="text-muted text-sm">{t('contracts.form.salesAgentPermission')}</p>
              ) : salesAgents.isLoading ? (
                <p className="text-muted text-sm">{t('common.loading')}</p>
              ) : null}
              <Select label={t('contracts.form.rentalType')} {...text('rentalType')} options={formOptions.rentalTypeOptions} />
            </Section>

            {/* ------------------------------------------------- booking/pricing */}
            <Section title={t('contracts.form.booking')} wide>
              <FieldGrid cols={4}>
                <Input label={t('contracts.form.pickupDate')} type="date" value={pickupDate} required disabled={activeEdit} onChange={(event) => setPickupDate(event.target.value)} />
                <Input label={t('contracts.form.pickupTime')} type="time" value={pickupTime} required disabled={activeEdit} onChange={(event) => setPickupTime(event.target.value)} />
                <Input label={t('contracts.form.returnDate')} type="date" value={returnDate} required disabled={activeEdit} onChange={(event) => setReturnDate(event.target.value)} />
                <Input label={t('contracts.form.returnTime')} type="time" value={returnTime} required disabled={activeEdit} onChange={(event) => setReturnTime(event.target.value)} />
              </FieldGrid>
              {isDateWindowInvalid ? (
                <p role="alert" className="text-danger text-sm font-medium">
                  {t('contracts.form.returnAfterPickup')}
                </p>
              ) : null}

              <div className="grid gap-2 sm:grid-cols-3">
                <Check label={t('contracts.form.cardoo')} {...flag('cardooRent')} />
                <Check label={t('contracts.form.recurring')} {...flag('recurring')} />
                <Check label={t('contracts.form.autoUpdate')} {...flag('autoRentalUpdate')} />
              </div>

              <ChoiceGroup
                label={t('contracts.form.rentalPeriod')}
                options={formOptions.rentalPeriodOptions}
                value={details.rentalPeriod}
                onChange={(value) => {
                  const nextPeriod = value as RentalPeriod
                  set('rentalPeriod', nextPeriod)
                  setRateEdited(false)
                  set('dailyRate', '')
                  // Refresh catalog unit fees for the new billing period.
                  if (details.deliver && contractAddons.deliver) {
                    set(
                      'deliveryFee',
                      resolveAddonFeeString(contractAddons.deliver, nextPeriod),
                    )
                  }
                  if (details.babySeats && contractAddons.babySeats) {
                    set(
                      'babySeatFee',
                      resolveAddonFeeString(contractAddons.babySeats, nextPeriod),
                    )
                  }
                  if (details.insurance && contractAddons.insurance) {
                    set(
                      'insuranceFee',
                      resolveAddonFeeString(contractAddons.insurance, nextPeriod),
                    )
                  }
                  if (details.protection.length) {
                    const nextFees = { ...details.protectionFees }
                    for (const code of details.protection) {
                      const option = contractAddons.protectionOptions.find(
                        (row) => row.value === code,
                      )
                      if (option) nextFees[code] = resolveAddonFeeString(option, nextPeriod)
                    }
                    set('protectionFees', nextFees)
                  }
                  const nextCustom = { ...details.customAddons }
                  for (const addon of contractAddons.customExtras) {
                    const row = nextCustom[addon.code]
                    if (!row?.enabled) continue
                    nextCustom[addon.code] = {
                      ...row,
                      fee: resolveAddonFeeString(addon, nextPeriod),
                      oneTime: addon.chargeType === 'address_fee',
                    }
                  }
                  set('customAddons', nextCustom)
                }}
              />

              {period === 'custom' ? (
                <Input
                  label={t('contracts.form.customPeriodDays')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step="1"
                  dir="ltr"
                  value={details.customPeriodDays}
                  onChange={(event) => set('customPeriodDays', event.target.value)}
                />
              ) : null}

              <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
                <div className="grid content-start gap-3">
                  <FieldGrid cols={2}>
                    <Input
                      label={t('contracts.form.baseRate', {
                        period: period === 'daily'
                          ? t('contracts.form.periodDaily')
                          : period === 'weekly'
                            ? t('contracts.form.periodWeekly')
                            : period === 'yearly'
                              ? t('contracts.form.periodYearly')
                              : period === 'custom'
                                ? t('contracts.form.periodCustom')
                                : t('contracts.form.periodMonthly'),
                        currency,
                      })}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      dir="ltr"
                      value={details.dailyRate}
                      onChange={(event) => {
                        setRateEdited(true)
                        set('dailyRate', event.target.value)
                      }}
                    />
                    <Input label={unitLabel} readOnly dir="ltr" value={String(units)} />
                    <Input label={t('contracts.form.baseRental', { currency })} readOnly dir="ltr" value={money(pricing.baseRental)} />
                    {applyProratedRental ? (
                      <p className="text-muted sm:col-span-2 text-sm">{t('contracts.form.proratedRentalOn')}</p>
                    ) : null}
                    <Input
                      label={t('contracts.form.amount', { currency })}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      dir="ltr"
                      placeholder={money(pricing.baseRental)}
                      {...text('amountOverride')}
                    />
                  </FieldGrid>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Check label={t('contracts.form.addVat')} {...flag('addVat')} />
                    <Check
                      label={t('contracts.form.amountContainsVat')}
                      {...flag('amountContainsVat')}
                    />
                  </div>
                  {vatSelected && !taxLegalEntityId ? (
                    <Alert tone="warning">{t('contracts.form.taxRateMissing')}</Alert>
                  ) : null}
                  {vatSelected && taxLegalEntityId && applicableTaxQuery.isFetching && !vatRateReady ? (
                    <p className="text-muted text-sm">{t('contracts.form.taxRateLoading')}</p>
                  ) : null}
                  {vatSelected && vatRateReady ? (
                    <p className="text-muted text-sm">
                      {t('contracts.form.configuredVatRate', {
                        rate: applicableTaxQuery.data?.taxRatePercent ?? '0.00',
                      })}
                    </p>
                  ) : null}
                  {vatSelected &&
                  (applicableTaxQuery.isError || (applicableTaxQuery.data && !applicableTaxQuery.data.ready)) ? (
                    <Alert tone="danger">
                      {applicableTaxQuery.data?.message ??
                        tm(normalizeApiError(applicableTaxQuery.error).message) ??
                        t('tax.settings.incomplete')}
                    </Alert>
                  ) : null}
                  <p className="text-muted text-sm">
                    {quote.isFetching
                      ? t('common.loading')
                      : quote.data
                        ? t('contracts.form.systemQuote', {
                          total: quote.data.totalAmount,
                          currency: quote.data.currency,
                          days: quote.data.quantityDays,
                        })
                        : t('contracts.form.noQuote')}
                  </p>
                </div>

                <div className="border-line bg-surface grid content-start gap-2 rounded-lg border p-4" aria-live="polite">
                  <SummaryRow
                    label={t('contracts.form.rentalSummary', { units, unit: unitLabel.toLowerCase() })}
                    value={`${money(pricing.rentalAmount)} ${currency}`}
                  />
                  {extrasTotal > 0 ? (
                    <SummaryRow label={t('contracts.form.addons')} value={`${money(extrasTotal)} ${currency}`} />
                  ) : null}
                  {details.amountContainsVat ? (
                    <SummaryRow
                      label={t('contracts.form.amountExcludingVat')}
                      value={`${money(pricing.net)} ${currency}`}
                    />
                  ) : null}
                  <SummaryRow
                    label={t('contracts.form.vatLine', {
                      rate: vatSelected && vatRateReady ? String(configuredVatRatePercent) : '0',
                    })}
                    value={`${money(pricing.vat)} ${currency}`}
                  />
                  <div className="border-line border-t pt-2">
                    <SummaryRow strong label={t('contracts.form.total')} value={`${money(grandTotal)} ${currency}`} />
                  </div>
                </div>
              </div>
            </Section>

            {/* ---------------------------------------------------- vehicle */}
            <Section title={t('contracts.steps.vehicle')} wide>
              <FieldGrid>
                <Select
                  label={t('contracts.columns.vehicle')}
                  value={vehicleId}
                  disabled={activeEdit || !window}
                  onChange={(event) => {
                    const id = event.target.value
                    setVehicleId(id)
                    const selected = vehicles.data?.items.find((vehicle) => vehicle.id === id)
                    if (selected) {
                      setBranchId(selected.branchId)
                      if (selected.mileageKm !== undefined && selected.mileageKm !== null) {
                        set('mileage', String(selected.mileageKm))
                      }
                      setRateEdited(false)
                      set('dailyRate', '')
                    }
                  }}
                  options={vehicleOptions}
                />
                {branches.allowed && selectedVehicle ? (
                  <Input
                    label={t('contracts.form.branch')}
                    readOnly
                    value={branches.items.find((branch) => branch.id === selectedVehicle.branchId)?.name ?? ''}
                  />
                ) : null}
              </FieldGrid>
              {!activeEdit && !window ? (
                <p className="text-muted text-sm">{t('contracts.form.datesFirst')}</p>
              ) : null}
              {!activeEdit && window && !vehicles.isLoading && !vehicles.isFetching && fleetVehicles.length === 0 ? (
                <p className="text-muted text-sm">{t('contracts.form.noVehiclesForPeriod')}</p>
              ) : null}
              {vehicleId ? (
                <Link
                  className="text-brand w-fit text-sm font-medium hover:underline"
                  to={`${appConfig.routes.vehicles}/${encodeURIComponent(vehicleId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('contracts.form.openVehicle')}
                </Link>
              ) : null}
              {vehicles.isLoading ? <p className="text-muted text-sm">{t('common.loading')}</p> : null}

              {selectedVehicle ? (
                <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Input label={t('contracts.form.vehicleName')} readOnly value={`${selectedVehicle.make} ${selectedVehicle.model}`} />
                  <Input label={t('contracts.form.make')} readOnly value={selectedVehicle.make} />
                  <Input label={t('contracts.form.model')} readOnly value={selectedVehicle.model} />
                  <Input label={t('contracts.form.year')} readOnly dir="ltr" value={vehicleYear ? String(vehicleYear) : ''} />
                  <Input label={t('contracts.form.plate')} readOnly dir="ltr" value={selectedVehicle.plateNumber} />
                </div>
              ) : null}

              <SubHeading>{t('contracts.form.handover')}</SubHeading>
              <FieldGrid>
                <Input label={t('contracts.form.mileage')} type="number" inputMode="numeric" min={0} dir="ltr" {...text('mileage')} />
                <div className="grid min-w-0 gap-2">
                  <FileField label={t('contracts.form.mileageImage')} {...file(fileKeys.mileageImage)} />
                  {existingDocumentCards(fileKeys.mileageImage)}
                </div>
                <PercentSlider label={t('contracts.form.fuel')} value={details.fuel} onChange={(value) => set('fuel', value)} />
                <div className="grid min-w-0 gap-2">
                  <FileField label={t('contracts.form.fuelImage')} {...file(fileKeys.fuelImage)} />
                  {existingDocumentCards(fileKeys.fuelImage)}
                </div>
              </FieldGrid>

              <SubHeading>{t('contracts.form.kmLimits')}</SubHeading>
              <FieldGrid cols={4}>
                <Input label={t('contracts.form.extraKm', { currency })} type="number" inputMode="decimal" min={0} step="0.01" dir="ltr" {...text('extraKmCharge')} />
                <Input label={t('contracts.form.dailyKm')} type="number" inputMode="numeric" min={0} dir="ltr" {...text('dailyKmLimit')} />
                <Input label={t('contracts.form.weeklyKm')} type="number" inputMode="numeric" min={0} dir="ltr" {...text('weeklyKmLimit')} />
                <Input label={t('contracts.form.monthlyKm')} type="number" inputMode="numeric" min={0} dir="ltr" {...text('monthlyKmLimit')} />
              </FieldGrid>

              {type === 'borrow' ? (
                <FieldGrid cols={2}>
                  <Input
                    label={t('contracts.form.lender')}
                    value={lenderName}
                    onChange={(event) => setLenderName(event.target.value)}
                  />
                  <Input
                    label={t('contracts.form.borrowCost')}
                    value={borrowCost}
                    onChange={(event) => setBorrowCost(event.target.value)}
                    numeric="decimal"
                    dir="ltr"
                  />
                </FieldGrid>
              ) : null}
            </Section>

            {/* --------------------------------------------------- payments */}
            <Section title={t('contracts.form.payments')}>
              <Select label={t('contracts.form.advanceMethod')} {...text('advanceMethod')} options={formOptions.advancePaymentOptions} />
              <ChoiceGroup label={t('contracts.form.advanceType')} options={formOptions.advanceTypeOptions} value={details.advanceType} onChange={(value) => set('advanceType', value)} />
              {details.advanceType === 'custom' ? (
                <Input label={t('contracts.form.advanceAmount', { currency })} type="number" inputMode="decimal" min={0} step="0.01" dir="ltr" {...text('advanceAmount')} />
              ) : null}
              <Select label={t('contracts.form.depositMethod')} {...text('depositMethod')} options={formOptions.depositPaymentOptions} />
              <Input label={t('contracts.form.deposit', { currency })} type="number" inputMode="decimal" min={0} step="0.01" dir="ltr" {...text('depositAmount')} />
              <div className="border-line bg-surface grid gap-1.5 rounded-lg border p-3">
                <SummaryRow label={t('contracts.form.paidTotal')} value={`${money(paidTotal)} ${currency}`} strong />
                <SummaryRow label={t('contracts.form.balanceDue')} value={`${money(balanceDue)} ${currency}`} />
              </div>
            </Section>

            {/* ---------------------------------------------------- add-ons */}
            <Section
              title={t('contracts.form.addonsSection')}
              hint={
                selectedVehicle
                  ? t('contracts.form.addonsCatalogHintFiltered', {
                      type: selectedVehicle.category,
                    })
                  : t('contracts.form.addonsCatalogHint')
              }
              action={
                canManageAddons ? (
                  <Link
                    className="text-brand hover:bg-brand-soft inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
                    to={appConfig.routes.addons}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('contracts.form.manageAddons')}
                  </Link>
                ) : null
              }
            >
              {!contractAddons.canView ? (
                <p className="text-muted text-sm">{t('contracts.form.addonsPermission')}</p>
              ) : contractAddons.isLoading ? (
                <p className="text-muted text-sm">{t('common.loading')}</p>
              ) : !vehicleId ? (
                <p className="text-muted text-sm">{t('contracts.form.addonsNeedVehicle')}</p>
              ) : null}

              {vehicleId && contractAddons.showDeliver ? (
                <>
                  <Check
                    label={t('contracts.form.deliver')}
                    checked={details.deliver}
                    onChange={(value) => {
                      set('deliver', value)
                      if (value && !details.deliveryFee.trim() && contractAddons.deliver) {
                        set(
                          'deliveryFee',
                          resolveAddonFeeString(contractAddons.deliver, period),
                        )
                      }
                    }}
                  />
                  {details.deliver ? (
                    <FieldGrid cols={2}>
                      <Input label={t('contracts.form.deliveryAddress')} {...text('deliveryAddress')} />
                      <Input
                        label={t('contracts.form.deliveryFee', { currency })}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        dir="ltr"
                        
                        {...text('deliveryFee')}
                      />
                    </FieldGrid>
                  ) : null}
                </>
              ) : null}

              {vehicleId && contractAddons.showBabySeats ? (
                <>
                  <Check
                    label={t('contracts.form.babySeats')}
                    checked={details.babySeats}
                    onChange={(value) => {
                      set('babySeats', value)
                      if (value && !details.babySeatFee.trim() && contractAddons.babySeats) {
                        set(
                          'babySeatFee',
                          resolveAddonFeeString(contractAddons.babySeats, period),
                        )
                      }
                    }}
                  />
                  {details.babySeats ? (
                    <FieldGrid cols={2}>
                      <Input
                        label={t('contracts.form.seatCount')}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        dir="ltr"
                        {...text('babySeatCount')}
                      />
                      <Input
                        label={t('contracts.form.seatFee', { currency })}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        dir="ltr"
                        
                        {...text('babySeatFee')}
                      />
                    </FieldGrid>
                  ) : null}
                </>
              ) : null}

              {vehicleId && contractAddons.showInsurance ? (
                <>
                  <Check
                    label={t('contracts.form.insurance')}
                    checked={details.insurance}
                    onChange={(value) => {
                      set('insurance', value)
                      if (value && !details.insuranceFee.trim() && contractAddons.insurance) {
                        set(
                          'insuranceFee',
                          resolveAddonFeeString(contractAddons.insurance, period),
                        )
                      }
                    }}
                  />
                  {details.insurance ? (
                    <Input
                      label={t('contracts.form.insuranceFee', { currency })}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      dir="ltr"
                      
                      {...text('insuranceFee')}
                    />
                  ) : null}
                </>
              ) : null}

              {vehicleId
                ? contractAddons.customExtras.map((addon) => {
                    const periodFee = resolveAddonFeeString(addon, period)
                    const row = details.customAddons[addon.code] ?? {
                      enabled: false,
                      fee: periodFee,
                      qty: '1',
                      address: '',
                      oneTime: addon.chargeType === 'address_fee',
                    }
                    const patchCustom = (patch: Partial<typeof row>) =>
                      set('customAddons', {
                        ...details.customAddons,
                        [addon.code]: { ...row, ...patch },
                      })
                    return (
                      <div key={addon.id} className="grid gap-2">
                        <Check
                          label={addon.name}
                          checked={row.enabled}
                          onChange={(value) => {
                            const nextFee =
                              value && !row.fee.trim() ? periodFee : row.fee
                            patchCustom({
                              enabled: value,
                              fee: nextFee,
                              oneTime: addon.chargeType === 'address_fee',
                            })
                          }}
                        />
                        {row.enabled && addon.chargeType === 'address_fee' ? (
                          <FieldGrid cols={2}>
                            <Input
                              label={t('contracts.form.deliveryAddress')}
                              value={row.address}
                              onChange={(event) => patchCustom({ address: event.target.value })}
                            />
                            <Input
                              label={t('contracts.form.addonFee', { currency })}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.01"
                              dir="ltr"
                              
                              value={row.fee}
                              onChange={(event) => patchCustom({ fee: event.target.value })}
                            />
                          </FieldGrid>
                        ) : null}
                        {row.enabled && addon.chargeType === 'per_unit' ? (
                          <FieldGrid cols={2}>
                            <Input
                              label={t('contracts.form.addonQty')}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              dir="ltr"
                              value={row.qty}
                              onChange={(event) => patchCustom({ qty: event.target.value })}
                            />
                            <Input
                              label={t('contracts.form.addonFee', { currency })}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.01"
                              dir="ltr"
                              
                              value={row.fee}
                              onChange={(event) => patchCustom({ fee: event.target.value })}
                            />
                          </FieldGrid>
                        ) : null}
                        {row.enabled && addon.chargeType === 'fixed' ? (
                          <Input
                            label={t('contracts.form.addonFee', { currency })}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="0.01"
                            dir="ltr"
                            
                            value={row.fee}
                            onChange={(event) => patchCustom({ fee: event.target.value })}
                          />
                        ) : null}
                      </div>
                    )
                  })
                : null}

              {vehicleId && contractAddons.protectionOptions.length > 0 ? (
                <div className="grid gap-3">
                  <p className="text-ink text-sm font-medium">{t('contracts.form.protection')}</p>
                  {contractAddons.protectionOptions.map((option) => {
                    const code = option.value
                    const checked = details.protection.includes(code)
                    return (
                      <div key={code} className="grid gap-2">
                        <Check
                          label={option.label}
                          checked={checked}
                          onChange={(value) => {
                            const nextProtection = value
                              ? [...details.protection, code]
                              : details.protection.filter((row) => row !== code)
                            set('protection', nextProtection)
                            if (value) {
                              const current = details.protectionFees[code]?.trim()
                              if (!current) {
                                set('protectionFees', {
                                  ...details.protectionFees,
                                  [code]: resolveAddonFeeString(option, period),
                                })
                              }
                            }
                          }}
                        />
                        {checked ? (
                          <Input
                            label={t('contracts.form.protectionFee', {
                              name: option.label,
                              currency,
                            })}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="0.01"
                            dir="ltr"
                            hint={t('contracts.form.addonFeePeriodHint', {
                              period: t(
                                `contracts.aiAssistant.period.${period}` as MessageKey,
                              ),
                            })}
                            value={
                              details.protectionFees[code] ??
                              resolveAddonFeeString(option, period)
                            }
                            onChange={(event) =>
                              set('protectionFees', {
                                ...details.protectionFees,
                                [code]: event.target.value,
                              })
                            }
                          />
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              ) : null}

              {vehicleId &&
              contractAddons.canView &&
              !contractAddons.isLoading &&
              !contractAddons.showDeliver &&
              !contractAddons.showBabySeats &&
              !contractAddons.showInsurance &&
              contractAddons.customExtras.length === 0 &&
              contractAddons.protectionOptions.length === 0 ? (
                <p className="text-muted text-sm">{t('contracts.form.addonsEmptyForVehicle')}</p>
              ) : null}
            </Section>

            {/* ------------------------------------------- documents */}
            <Section title={t('contracts.form.documents')} wide>
              <div className="grid min-w-0 gap-2">
                <FileField label={t('contracts.form.documents')} multiple accept="image/jpeg,image/png,image/webp,application/pdf" {...file(fileKeys.documents)} />
                {existingDocumentCards(fileKeys.documents)}
              </div>
              <label className="grid gap-1.5 text-sm font-medium">
                {t('contracts.form.remarks')}
                <textarea
                  className="border-line bg-surface focus-visible:border-brand focus-visible:ring-brand/30 min-h-16 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
                  value={notes}
                  maxLength={2000}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
            </Section>

          </div>

          {notice ? <Alert tone="danger">{notice}</Alert> : null}
          {error || errorFields.length > 0 ? (
            <Alert tone="danger">
              <div className="grid gap-2">
                {error ? <p>{tm(error)}</p> : null}
                {errorFields.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {errorFields.map((item) => (
                      <li key={`${item.path}-${item.message}`}>
                        <span className="font-medium">{t(item.labelKey)}</span>
                        {': '}
                        {tm(item.message)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </Alert>
          ) : null}
          <div className="border-line bg-surface/95 sticky bottom-0 -mx-5 -mb-4 mt-2 flex flex-wrap items-center justify-between gap-3 border-t p-4 backdrop-blur sm:-mx-6">
            <p className="text-muted text-xs sm:text-sm">
              {activeEdit
                ? t('contracts.form.activeEditHint')
                : type === 'draft_b2c' || type === 'draft_b2b'
                  ? t('contracts.form.signatureCreateHint')
                  : type === 'b2c' || type === 'b2b'
                    ? t('contracts.form.activeCreateHint')
                    : t('contracts.form.draftHint')}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={pending}>
                {isEdit ? t('common.saveChanges') : t(`contracts.submit.${type}` as MessageKey)}
              </Button>
            </div>
          </div>
        </form>
      </FormErrorBoundary>
      {isB2cFlow && ocrKind ? (
        <ContractDocumentOcrDialog
          open
          kind={ocrKind}
          onClose={() => setOcrKind(null)}
          onApply={({ kind, detectedType, fields, frontFile, backFile }) => {
            const applied = applyContractOcrFields({
              kind,
              detectedType,
              fields,
              details,
              newCustomer,
              fillProfile: !customerId,
            })
            setDetails(applied.details)
            setNewCustomer(applied.newCustomer)
            const frontCopy = new File([frontFile], frontFile.name || 'document-front.jpg', {
              type: frontFile.type || 'image/jpeg',
              lastModified: Date.now(),
            })
            const backCopy = backFile
              ? new File([backFile], backFile.name || 'document-back.jpg', {
                  type: backFile.type || 'image/jpeg',
                  lastModified: Date.now(),
                })
              : undefined
            setFiles((previous) => {
              if (kind === 'identity') {
                return {
                  ...previous,
                  [fileKeys.idImage]: [frontCopy],
                  ...(backCopy ? { [fileKeys.idExpiryImage]: [backCopy] } : {}),
                }
              }
              // Licence: front image required; expiry-image slot only when back is provided.
              return {
                ...previous,
                [fileKeys.licenseImage]: [frontCopy],
                ...(backCopy ? { [fileKeys.licenseExpiryImage]: [backCopy] } : {}),
              }
            })
            setNotice(undefined)
          }}
        />
      ) : null}
      {isB2cFlow ? (
        <SignaturePadDialog
          open={signaturePadOpen}
          onClose={() => setSignaturePadOpen(false)}
          onSave={(signatureFile) => {
            setFiles((previous) => ({
              ...previous,
              [fileKeys.signature]: [signatureFile],
            }))
          }}
        />
      ) : null}
    </Modal>
  )
}

function ExistingContractDocument({
  contractId,
  document,
  canView,
  canRemove,
  markedForRemoval,
  onRemove,
  onRestore,
}: {
  contractId: string
  document: ContractDocument
  canView: boolean
  canRemove: boolean
  markedForRemoval: boolean
  onRemove: () => void
  onRestore: () => void
}) {
  const { t, tm } = useTranslation()
  const [loadContent, state] = useLazyGetContractDocumentContentQuery()
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [previewError, setPreviewError] = useState<string>()
  const isImage = document.mimeType.startsWith('image/')

  useEffect(() => {
    setPreviewUrl(undefined)
    if (!canView || !isImage) return
    let active = true
    let objectUrl: string | undefined
    setPreviewError(undefined)
    void loadContent({ id: contractId, documentId: document.id })
      .unwrap()
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setPreviewUrl(objectUrl)
      })
      .catch((caught) => {
        if (active) setPreviewError(normalizeApiError(caught).message)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [canView, contractId, document.id, isImage, loadContent])

  return (
    <figure
      className={`border-line flex min-w-0 max-w-full items-center gap-2 rounded-md border p-1.5 text-xs ${
        markedForRemoval ? 'opacity-50' : ''
      }`}
    >
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={document.originalFilename}
          className="size-10 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="bg-control text-muted grid size-10 shrink-0 place-items-center rounded font-semibold">
          {isImage && state.isFetching
            ? t('common.loading')
            : document.mimeType.split('/').pop()?.slice(0, 4).toUpperCase()}
        </span>
      )}
      <figcaption className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-xs font-medium" title={document.originalFilename}>
          {document.originalFilename}
        </span>
        {markedForRemoval ? (
          <span className="text-danger text-xs">{t('contracts.form.documentPendingRemoval')}</span>
        ) : null}
        {!canView ? (
          <span className="text-muted text-xs">{t('contracts.documents.previewUnavailable')}</span>
        ) : null}
        {previewError ? <span className="text-danger text-xs">{tm(previewError)}</span> : null}
      </figcaption>
      {canRemove ? (
        <button
          type="button"
          className="text-brand min-h-8 shrink-0 px-2 text-xs font-medium hover:underline"
          aria-label={t(
            markedForRemoval ? 'contracts.form.restoreDocument' : 'contracts.form.removeDocument',
            { name: document.originalFilename },
          )}
          onClick={markedForRemoval ? onRestore : onRemove}
        >
          {t(markedForRemoval ? 'contracts.form.restoreDocumentAction' : 'contracts.form.removeDocumentAction')}
        </button>
      ) : null}
    </figure>
  )
}