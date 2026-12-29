import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, type FieldErrors, type UseFormSetError } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import {
  useCreateVehicleMutation,
  useCreateVehicleRateMutation,
  useGetVehicleMakesQuery,
  useGetVehicleRatesQuery,
  useGetVehicleTypesQuery,
  useUpdateVehicleMutation,
  useUploadVehiclePhotoMutation,
} from '@/features/vehicles/api/vehiclesApi'
import { CatalogCombobox } from '@/features/vehicles/components/CatalogCombobox'
import { FileBrowseField } from '@/features/vehicles/components/FileBrowseField'
import { VehiclePhotoField } from '@/features/vehicles/components/VehiclePhotoField'
import { useVehicleOptions } from '@/features/vehicles/hooks/useVehicleOptions'
import {
  createVehicleFormSchema,
  toVehicleCreateBody,
  toVehicleUpdateBody,
  vehicleFormFields,
  vehicleFormSchema,
  type OwnershipType,
  type VehicleDetail,
  type VehicleFormValues,
  type VehicleFuelType,
  type VehicleTransmission,
} from '@/features/vehicles/schemas/vehicle.schema'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError, type NormalizedApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'
import { fileToBase64 } from '@/utils/file'

const PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const DEFAULT_VALUES: VehicleFormValues = {
  organizationId: '',
  branchId: '',
  legalEntityId: '',
  plateNumber: '',
  vin: '',
  make: '',
  model: '',
  year: String(new Date().getFullYear()),
  color: '',
  category: '',
  transmission: 'automatic',
  fuelType: 'petrol',
  seatingCapacity: '5',
  engineNumber: '',
  mileageKm: '',
  notes: '',
  ownershipType: 'company',
  investorName: '',
  investorReference: '',
  investmentAgreement: '',
  ownershipPercentage: '',
  revenueSharePercent: '',
  profitDistribution: '',
  settlementNotes: '',
  lenderName: '',
  borrowingAgreement: '',
  borrowStartsOn: '',
  expectedReturnOn: '',
  agreedCharges: '',
  chargesCurrency: 'AED',
  returnConditions: '',
  lessorName: '',
  leaseAgreement: '',
  leaseStartsOn: '',
  leaseEndsOn: '',
  leaseAmount: '',
  leaseCurrency: 'AED',
  securityDeposit: '',
  paymentFrequency: 'monthly',
  financingCompany: '',
  purchasePrice: '',
  downPayment: '',
  financedAmount: '',
  interestRate: '',
  financingStartsOn: '',
  financingEndsOn: '',
  installmentAmount: '',
  numberOfInstallments: '',
  repaymentSchedule: '',
  outstandingBalance: '',
  installmentPrincipal: '',
  installmentInterest: '',
  financingCurrency: 'AED',
  supplierName: '',
  acquisitionExpenses: '',
  depreciationMethod: '',
  usefulLifeMonths: '',
  residualValue: '',
  decliningRatePercent: '',
  registrationExpiresOn: '',
  insuranceExpiresOn: '',
  inspectionExpiresOn: '',
  chassisNumber: '',
  salikTagNumber: '',
  mulkiyaNumber: '',
  latitude: '',
  longitude: '',
  dailyRent: '',
  weeklyRent: '',
  monthlyRent: '',
  dailyKmLimit: '250',
  vehicleCost: '',
  purchasingDate: '',
  featureOnWebsite: false,
  photoName: '',
  logoName: '',
  registrationImageName: '',
  insuranceImageName: '',
  additionalImagesName: '',
}

function asEnum<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function toDefaults(vehicle?: VehicleDetail): VehicleFormValues {
  if (!vehicle) return DEFAULT_VALUES
  const ownership = vehicle.ownership
  const engine = vehicle.engineNumber ?? ''
  return {
    ...DEFAULT_VALUES,
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    legalEntityId: vehicle.legalEntityId,
    plateNumber: vehicle.plateNumber,
    vin: vehicle.vin ?? '',
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color ?? '',
    category: vehicle.category ?? '',
    transmission: asEnum<VehicleTransmission>(
      vehicle.transmission,
      ['automatic', 'manual'],
      'automatic',
    ),
    fuelType: asEnum<VehicleFuelType>(
      vehicle.fuelType,
      ['petrol', 'diesel', 'hybrid', 'electric'],
      'petrol',
    ),
    seatingCapacity: String(vehicle.seatingCapacity ?? 5),
    engineNumber: engine,
    chassisNumber: engine,
    mileageKm: vehicle.mileageKm != null ? String(vehicle.mileageKm) : '',
    notes: vehicle.notes ?? '',
    ownershipType: asEnum<OwnershipType>(
      vehicle.ownershipType,
      ['company', 'financed', 'leased', 'borrowed', 'investor'],
      'company',
    ),
    investorName: ownership?.investorName ?? '',
    investorReference: ownership?.investorReference ?? '',
    investmentAgreement: ownership?.investmentAgreement ?? '',
    ownershipPercentage: ownership?.ownershipPercentage ?? '',
    revenueSharePercent: ownership?.revenueSharePercent ?? '',
    profitDistribution: ownership?.profitDistribution ?? '',
    settlementNotes: ownership?.settlementNotes ?? '',
    lenderName: ownership?.lenderName ?? '',
    borrowingAgreement: ownership?.borrowingAgreement ?? '',
    borrowStartsOn: ownership?.borrowStartsOn ?? '',
    expectedReturnOn: ownership?.expectedReturnOn ?? '',
    agreedCharges: ownership?.agreedCharges ?? '',
    chargesCurrency: ownership?.chargesCurrency ?? 'AED',
    returnConditions: ownership?.returnConditions ?? '',
    lessorName: ownership?.lessorName ?? '',
    leaseAgreement: ownership?.leaseAgreement ?? '',
    leaseStartsOn: ownership?.leaseStartsOn ?? '',
    leaseEndsOn: ownership?.leaseEndsOn ?? '',
    leaseAmount: ownership?.leaseAmount ?? '',
    leaseCurrency: ownership?.leaseCurrency ?? 'AED',
    securityDeposit: ownership?.securityDeposit ?? '',
    paymentFrequency: asEnum(
      ownership?.paymentFrequency ?? 'monthly',
      ['weekly', 'monthly', 'quarterly', 'yearly'],
      'monthly',
    ),
    financingCompany: ownership?.financerName ?? ownership?.lessorName ?? '',
    purchasePrice: ownership?.purchasePrice ?? '',
    downPayment: ownership?.downPayment ?? '',
    financedAmount: ownership?.financedAmount ?? '',
    interestRate: ownership?.interestRate ?? '',
    financingStartsOn: ownership?.financingStartsOn ?? ownership?.leaseStartsOn ?? '',
    financingEndsOn: ownership?.financingEndsOn ?? ownership?.leaseEndsOn ?? '',
    installmentAmount: ownership?.installmentAmount ?? ownership?.leaseAmount ?? '',
    numberOfInstallments:
      ownership?.numberOfInstallments != null ? String(ownership.numberOfInstallments) : '',
    repaymentSchedule: ownership?.repaymentSchedule ?? '',
    outstandingBalance: ownership?.outstandingBalance ?? '',
    installmentPrincipal: ownership?.installmentPrincipal ?? '',
    installmentInterest: ownership?.installmentInterest ?? '',
    financingCurrency: ownership?.financingCurrency ?? 'AED',
    supplierName: ownership?.supplierName ?? '',
    acquisitionExpenses: ownership?.acquisitionExpenses ?? '',
    depreciationMethod: asEnum(
      ownership?.depreciationMethod ?? '',
      ['straight_line', 'declining_balance', ''],
      '',
    ),
    usefulLifeMonths:
      ownership?.usefulLifeMonths != null ? String(ownership.usefulLifeMonths) : '',
    residualValue: ownership?.residualValue ?? '',
    decliningRatePercent: ownership?.decliningRatePercent ?? '',
    vehicleCost: ownership?.purchasePrice ?? '',
    registrationExpiresOn: vehicle.compliance?.registration?.expiresOn ?? '',
    insuranceExpiresOn: vehicle.compliance?.insurance?.expiresOn ?? '',
    inspectionExpiresOn: vehicle.compliance?.inspection?.expiresOn ?? '',
    purchasingDate: vehicle.purchasedOn ?? '',
    salikTagNumber: vehicle.salikTagNumber ?? '',
    mulkiyaNumber: vehicle.mulkiyaNumber ?? '',
    latitude: vehicle.latitude ?? '',
    longitude: vehicle.longitude ?? '',
    featureOnWebsite: Boolean(vehicle.featureOnWebsite),
  }
}

/** Date input `min`: keep an existing past value visible, otherwise today. */
function expiryInputMin(existing: string | undefined, today: string): string | undefined {
  if (existing && /^\d{4}-\d{2}-\d{2}$/.test(existing) && existing < today) return existing
  return today
}

/**
 * The API reports nested paths such as `ownership.lessorName`; the form is flat, so errors are
 * mapped by their last path segment. Anything the form does not own is shown at the top.
 */
function applyVehicleFieldErrors(
  setError: UseFormSetError<VehicleFormValues>,
  error: NormalizedApiError,
): boolean {
  if (!error.fieldErrors) return false

  const unmapped: string[] = []
  for (const [path, message] of Object.entries(error.fieldErrors)) {
    const rawField = path.split('.').pop() ?? path
    const field = rawField === 'engineNumber' ? 'chassisNumber' : rawField
    if (vehicleFormFields.has(field)) {
      setError(field as keyof VehicleFormValues, { message })
    } else {
      unmapped.push(message)
    }
  }
  if (unmapped.length > 0) setError('root', { message: unmapped.join(' ') })
  return true
}

const VEHICLE_FIELD_LABELS: Partial<Record<keyof VehicleFormValues | 'root', MessageKey>> = {
  organizationId: 'vehicles.form.organization',
  branchId: 'vehicles.form.branch',
  legalEntityId: 'vehicles.form.legalEntity',
  plateNumber: 'vehicles.form.plateNumber',
  vin: 'vehicles.form.vin',
  make: 'vehicles.form.make',
  model: 'vehicles.form.model',
  year: 'vehicles.form.year',
  color: 'vehicles.form.color',
  category: 'vehicles.form.vehicleType',
  transmission: 'vehicles.form.transmission',
  fuelType: 'vehicles.form.fuelType',
  seatingCapacity: 'vehicles.form.seatingCapacity',
  engineNumber: 'vehicles.form.chassisNumber',
  chassisNumber: 'vehicles.form.chassisNumber',
  mileageKm: 'vehicles.form.mileageKm',
  ownershipType: 'vehicles.form.ownershipType',
  investorName: 'vehicles.form.investorName',
  investorReference: 'vehicles.form.investorReference',
  investmentAgreement: 'vehicles.form.investmentAgreement',
  ownershipPercentage: 'vehicles.form.ownershipPercentage',
  revenueSharePercent: 'vehicles.form.revenueSharePercent',
  profitDistribution: 'vehicles.form.profitDistribution',
  settlementNotes: 'vehicles.form.settlementNotes',
  lenderName: 'vehicles.form.lenderName',
  borrowingAgreement: 'vehicles.form.borrowingAgreement',
  borrowStartsOn: 'vehicles.form.borrowStartsOn',
  expectedReturnOn: 'vehicles.form.expectedReturnOn',
  agreedCharges: 'vehicles.form.agreedCharges',
  returnConditions: 'vehicles.form.returnConditions',
  lessorName: 'vehicles.form.lessorName',
  leaseAgreement: 'vehicles.form.leaseAgreement',
  leaseStartsOn: 'vehicles.form.leaseStartsOn',
  leaseEndsOn: 'vehicles.form.leaseEndsOn',
  leaseAmount: 'vehicles.form.leaseAmount',
  securityDeposit: 'vehicles.form.securityDeposit',
  paymentFrequency: 'vehicles.form.paymentFrequency',
  financingCompany: 'vehicles.form.financingCompany',
  purchasePrice: 'vehicles.form.purchasePrice',
  downPayment: 'vehicles.form.downPayment',
  financedAmount: 'vehicles.form.financedAmount',
  interestRate: 'vehicles.form.interestRate',
  financingStartsOn: 'vehicles.form.financingStartsOn',
  financingEndsOn: 'vehicles.form.financingEndsOn',
  installmentAmount: 'vehicles.form.installmentAmount',
  numberOfInstallments: 'vehicles.form.numberOfInstallments',
  outstandingBalance: 'vehicles.form.outstandingBalance',
  installmentPrincipal: 'vehicles.form.installmentPrincipal',
  installmentInterest: 'vehicles.form.installmentInterest',
  repaymentSchedule: 'vehicles.form.repaymentSchedule',
  supplierName: 'vehicles.form.supplierName',
  acquisitionExpenses: 'vehicles.form.acquisitionExpenses',
  depreciationMethod: 'vehicles.form.depreciationMethod',
  usefulLifeMonths: 'vehicles.form.usefulLifeMonths',
  residualValue: 'vehicles.form.residualValue',
  decliningRatePercent: 'vehicles.form.decliningRatePercent',
  registrationExpiresOn: 'vehicles.form.registrationExpiresOn',
  insuranceExpiresOn: 'vehicles.form.insuranceExpiresOn',
  inspectionExpiresOn: 'vehicles.form.inspectionExpiresOn',
  salikTagNumber: 'vehicles.form.salikTagNumber',
  mulkiyaNumber: 'vehicles.form.mulkiyaNumber',
  latitude: 'vehicles.form.latitude',
  longitude: 'vehicles.form.longitude',
  dailyRent: 'vehicles.form.dailyRent',
  weeklyRent: 'vehicles.form.weeklyRent',
  monthlyRent: 'vehicles.form.monthlyRent',
  dailyKmLimit: 'vehicles.form.dailyKmLimit',
  vehicleCost: 'vehicles.form.vehicleCost',
  purchasingDate: 'vehicles.form.purchasingDate',
}

function fieldErrorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined
  if ('message' in error && typeof error.message === 'string' && error.message.trim()) {
    return error.message
  }
  return undefined
}

function collectFormFieldErrors(
  errors: FieldErrors<VehicleFormValues>,
): Array<{ field: string; message: string }> {
  const collected: Array<{ field: string; message: string }> = []
  for (const [field, error] of Object.entries(errors)) {
    if (field === 'root') continue
    const message = fieldErrorMessage(error)
    if (message) collected.push({ field, message })
  }
  return collected
}

/** Creates a vehicle, or edits one when `vehicle` is provided. Status is never edited here. */
export function VehicleFormDialog({
  open,
  vehicle,
  onClose,
  onSaved,
}: {
  open: boolean
  vehicle?: VehicleDetail
  onClose: () => void
  /** Called after a successful create with the new vehicle id (when the API returned one). */
  onSaved?: (id?: string) => void
}) {
  const { t, tm } = useTranslation()

  const fieldLabel = (field: string) => {
    const key = VEHICLE_FIELD_LABELS[field as keyof typeof VEHICLE_FIELD_LABELS]
    return key ? t(key) : field
  }

  const formatNamedErrors = (items: Array<{ field: string; message: string }>) =>
    items
      .map(({ field, message }) =>
        t('vehicles.create.fieldError', {
          field: fieldLabel(field),
          error: tm(message) ?? message,
        }),
      )
      .join('\n')
  const options = useVehicleOptions()
  const organizations = useOrganizationOptions()
  const [createVehicle] = useCreateVehicleMutation()
  const [updateVehicle] = useUpdateVehicleMutation()
  const [uploadVehiclePhoto] = useUploadVehiclePhotoMutation()
  const [createRate] = useCreateVehicleRateMutation()
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const { showToast } = useToast()
  const [baselineRents, setBaselineRents] = useState({
    daily: '',
    weekly: '',
    monthly: '',
    currency: 'AED',
  })
  const isEdit = Boolean(vehicle)
  const showOrganization = !isEdit && organizations.required
  const today = todayDateInput()
  const allowedPastExpiries = useMemo(
    () =>
      vehicle
        ? [
            vehicle.compliance?.registration?.expiresOn ?? '',
            vehicle.compliance?.insurance?.expiresOn ?? '',
            vehicle.compliance?.inspection?.expiresOn ?? '',
          ]
        : [],
    [vehicle],
  )
  const validationRef = useRef({ vehicle, allowedPastExpiries })
  validationRef.current = { vehicle, allowedPastExpiries }
  const form = useForm<VehicleFormValues>({
    resolver: async (values, context, options) => {
      const current = validationRef.current
      const schema = current.vehicle
        ? createVehicleFormSchema(current.allowedPastExpiries)
        : vehicleFormSchema
      return zodResolver(schema)(values, context, options)
    },
    defaultValues: toDefaults(vehicle),
  })

  const selectedOrganizationId = form.watch('organizationId')
  const ownershipType = form.watch('ownershipType')
  const organizationScope =
    (showOrganization ? selectedOrganizationId : undefined) || vehicle?.organizationId || undefined
  const scopeReady = open && (!showOrganization || Boolean(organizationScope))
  const branches = useBranchOptions({ enabled: scopeReady, organizationId: organizationScope })
  const catalogQueryArg = organizationScope ? { organizationId: organizationScope } : undefined
  const makesQuery = useGetVehicleMakesQuery(catalogQueryArg, { skip: !open })
  const typesQuery = useGetVehicleTypesQuery(catalogQueryArg, { skip: !open })
  const ratesQuery = useGetVehicleRatesQuery(
    { id: vehicle?.id ?? '', page: 1, pageSize: 50 },
    { skip: !open || !vehicle?.id },
  )

  useEffect(() => {
    if (!open) return
    const defaults = toDefaults(vehicle)
    form.reset(defaults)
    setPhotoFile(null)
    // Explicitly re-apply optional text fields so edit never stays blank after remount/HMR.
    if (vehicle) {
      form.setValue('salikTagNumber', defaults.salikTagNumber, { shouldDirty: false })
      form.setValue('mulkiyaNumber', defaults.mulkiyaNumber, { shouldDirty: false })
      form.setValue('latitude', defaults.latitude, { shouldDirty: false })
      form.setValue('longitude', defaults.longitude, { shouldDirty: false })
      form.setValue('purchasingDate', defaults.purchasingDate, { shouldDirty: false })
      form.setValue('featureOnWebsite', defaults.featureOnWebsite, { shouldDirty: false })
      form.setValue('ownershipType', defaults.ownershipType, { shouldDirty: false })
      form.setValue('financingCompany', defaults.financingCompany, { shouldDirty: false })
      form.setValue('lessorName', defaults.lessorName, { shouldDirty: false })
      form.setValue('purchasePrice', defaults.purchasePrice, { shouldDirty: false })
      form.setValue('downPayment', defaults.downPayment, { shouldDirty: false })
      form.setValue('financedAmount', defaults.financedAmount, { shouldDirty: false })
      form.setValue('interestRate', defaults.interestRate, { shouldDirty: false })
      form.setValue('numberOfInstallments', defaults.numberOfInstallments, { shouldDirty: false })
      form.setValue('installmentAmount', defaults.installmentAmount, { shouldDirty: false })
      form.setValue('leaseAmount', defaults.leaseAmount, { shouldDirty: false })
      form.setValue('leaseCurrency', defaults.leaseCurrency, { shouldDirty: false })
      form.setValue('financingStartsOn', defaults.financingStartsOn, { shouldDirty: false })
      form.setValue('financingEndsOn', defaults.financingEndsOn, { shouldDirty: false })
      form.setValue('leaseStartsOn', defaults.leaseStartsOn, { shouldDirty: false })
      form.setValue('leaseEndsOn', defaults.leaseEndsOn, { shouldDirty: false })
      form.setValue('vehicleCost', defaults.vehicleCost, { shouldDirty: false })
    }
  }, [open, vehicle, form])

  useEffect(() => {
    if (!open || !vehicle?.id || ratesQuery.isFetching || !ratesQuery.data) return
    const active = ratesQuery.data.items.filter(
      (rate) => rate.status === 'active' && rate.vehicleId === vehicle.id,
    )
    const daily = active.find((rate) => rate.rateType === 'daily')
    const weekly = active.find((rate) => rate.rateType === 'weekly')
    const monthly = active.find((rate) => rate.rateType === 'monthly')
    const currency = daily?.currency || weekly?.currency || monthly?.currency || 'AED'
    const next = {
      daily: daily?.amount ?? '',
      weekly: weekly?.amount ?? '',
      monthly: monthly?.amount ?? '',
      currency,
    }
    setBaselineRents(next)
    form.setValue('dailyRent', next.daily, { shouldDirty: false })
    form.setValue('weeklyRent', next.weekly, { shouldDirty: false })
    form.setValue('monthlyRent', next.monthly, { shouldDirty: false })
    form.setValue('leaseCurrency', next.currency, { shouldDirty: false })
  }, [open, vehicle?.id, ratesQuery.data, ratesQuery.isFetching, form])

  const persistPhoto = async (vehicleId: string) => {
    if (!photoFile) return
    const mimeType = photoFile.type
    if (!PHOTO_MIME_TYPES.has(mimeType)) {
      throw Object.assign(new Error(t('vehicles.validation.photoType')), { status: 422 })
    }
    const contentBase64 = await fileToBase64(photoFile)
    await uploadVehiclePhoto({
      id: vehicleId,
      body: {
        filename: photoFile.name,
        mimeType,
        contentBase64,
      },
    }).unwrap()
  }

  const branchOptions = [
    { value: '', label: t('vehicles.form.selectBranch') },
    ...branches.items.map((branch) => ({
      value: branch.id,
      label: `${branch.name} (${branch.code})`,
    })),
  ]
  if (vehicle && !branchOptions.some((option) => option.value === vehicle.branchId)) {
    branchOptions.push({ value: vehicle.branchId, label: vehicle.branchId })
  }

  const makeOptions = Array.from(
    new Set([
      ...(makesQuery.data?.map((item) => item.name) ?? []),
      ...(vehicle?.make ? [vehicle.make] : []),
    ]),
  )
  const typeOptions = Array.from(
    new Set([
      ...(typesQuery.data?.map((item) => item.name) ?? []),
      ...(vehicle?.category ? [vehicle.category] : []),
    ]),
  )

  const persistRentRates = async (
    vehicleId: string,
    values: VehicleFormValues,
    options?: { onlyChanged?: boolean },
  ) => {
    const currency = (values.leaseCurrency || 'AED').trim().toUpperCase() || 'AED'
    const effectiveFrom = new Date().toISOString()
    const rents = [
      {
        rateType: 'daily' as const,
        amount: values.dailyRent,
        previous: baselineRents.daily,
      },
      {
        rateType: 'weekly' as const,
        amount: values.weeklyRent,
        previous: baselineRents.weekly,
      },
      {
        rateType: 'monthly' as const,
        amount: values.monthlyRent,
        previous: baselineRents.monthly,
      },
    ]
    for (const rent of rents) {
      const amount = rent.amount.trim()
      if (!amount) continue
      if (options?.onlyChanged) {
        const currencyChanged =
          currency !== (baselineRents.currency || 'AED').trim().toUpperCase()
        if (amount === rent.previous.trim() && !currencyChanged) continue
      }
      await createRate({
        id: vehicleId,
        body: {
          rateType: rent.rateType,
          amount,
          currency,
          effectiveFrom,
        },
      }).unwrap()
    }
  }

  const showErrorToast = (message: string, title: string) => {
    form.setError('root', { message })
    showToast({
      tone: 'danger',
      title,
      message: tm(message) ?? message,
    })
  }

  const onSubmit = form.handleSubmit(async (values) => {
    if (showOrganization && !values.organizationId) {
      form.setError('organizationId', { message: 'vehicles.validation.organizationRequired' })
      showErrorToast(
        formatNamedErrors([
          { field: 'organizationId', message: 'vehicles.validation.organizationRequired' },
        ]),
        t('vehicles.create.invalidTitle'),
      )
      return
    }

    try {
      if (vehicle) {
        await updateVehicle({ id: vehicle.id, body: toVehicleUpdateBody(values) }).unwrap()
        try {
          await persistRentRates(vehicle.id, values, { onlyChanged: true })
        } catch (rateError) {
          const normalized = normalizeApiError(rateError)
          showErrorToast(normalized.message, t('vehicles.create.errorTitle'))
          return
        }
        try {
          await persistPhoto(vehicle.id)
        } catch (photoError) {
          const normalized = normalizeApiError(photoError)
          showErrorToast(
            normalized.message || t('vehicles.validation.photoUploadFailed'),
            t('vehicles.create.errorTitle'),
          )
          return
        }
        onSaved?.(vehicle.id)
      } else {
        const created = await createVehicle(toVehicleCreateBody(values)).unwrap()
        if (created.id) {
          try {
            await persistRentRates(created.id, values)
          } catch {
            // Vehicle was created; rate failures should not block closing the form.
          }
          try {
            await persistPhoto(created.id)
          } catch (photoError) {
            const normalized = normalizeApiError(photoError)
            showErrorToast(
              normalized.message || t('vehicles.validation.photoUploadFailed'),
              t('vehicles.create.errorTitle'),
            )
            onSaved?.(created.id)
            return
          }
          onSaved?.(created.id)
        } else {
          onSaved?.()
        }
      }
      onClose()
    } catch (error) {
      const normalized = normalizeApiError(error)
      applyVehicleFieldErrors(form.setError, normalized)
      const apiFieldErrors = normalized.fieldErrors
        ? Object.entries(normalized.fieldErrors).map(([path, message]) => ({
            field: path.split('.').pop() ?? path,
            message,
          }))
        : []
      showErrorToast(
        apiFieldErrors.length > 0 ? formatNamedErrors(apiFieldErrors) : normalized.message,
        t('vehicles.create.errorTitle'),
      )
    }
  }, (fieldErrors) => {
    const namedErrors = collectFormFieldErrors(fieldErrors)
    showErrorToast(
      namedErrors.length > 0 ? formatNamedErrors(namedErrors) : t('vehicles.create.invalidTitle'),
      t('vehicles.create.invalidTitle'),
    )
  })

  const errors = form.formState.errors
  const submitting = form.formState.isSubmitting
  const registrationMin = expiryInputMin(vehicle?.compliance?.registration?.expiresOn ?? undefined, today)
  const insuranceMin = expiryInputMin(vehicle?.compliance?.insurance?.expiresOn ?? undefined, today)
  const inspectionMin = expiryInputMin(vehicle?.compliance?.inspection?.expiresOn ?? undefined, today)

  return (
    <Modal
      open={open}
      size="wide"
      title={isEdit ? t('vehicles.edit.title') : t('vehicles.create.title')}
      description={
        vehicle
          ? t('vehicles.edit.description', { name: vehicle.plateNumber })
          : t('vehicles.create.description')
      }
      onClose={onClose}
    >
      <form className="grid gap-5" noValidate onSubmit={onSubmit}>
        {errors.root ? (
          <Alert tone="danger">
            <span className="whitespace-pre-line">{tm(errors.root.message)}</span>
          </Alert>
        ) : null}

        {showOrganization ? (
          <Select
            label={t('vehicles.form.organization')}
            required
            options={[
              { value: '', label: t('vehicles.form.selectOrganization') },
              ...organizations.options,
            ]}
            error={tm(errors.organizationId?.message)}
            {...form.register('organizationId', {
              onChange: () => {
                form.setValue('branchId', '')
                form.setValue('legalEntityId', '')
              },
            })}
          />
        ) : null}

        <div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-2">
          {/* Left column — matches New Vehicle reference */}
          <div className="grid gap-4">
            <Input
              label={t('vehicles.form.vin')}
              dir="ltr"
              autoCapitalize="characters"
              hint={t('vehicles.form.vinHint')}
              error={tm(errors.vin?.message)}
              {...form.register('vin')}
            />
            <Select
              label={t('vehicles.form.fuelType')}
              options={options.fuelTypeOptions}
              error={tm(errors.fuelType?.message)}
              {...form.register('fuelType')}
            />
            <CatalogCombobox
              label={t('vehicles.form.make')}
              required
              value={form.watch('make')}
              options={makeOptions}
              placeholder={t('vehicles.form.makePlaceholder')}
              hint={t('vehicles.form.makeHint')}
              error={tm(errors.make?.message)}
              onChange={(value) =>
                form.setValue('make', value, { shouldDirty: true, shouldValidate: true })
              }
            />
            <VehiclePhotoField
              vehicleId={vehicle?.id}
              hasPhoto={Boolean(vehicle?.hasPhoto)}
              alt={`${vehicle?.make ?? ''} ${vehicle?.model ?? ''}`.trim()}
              file={photoFile}
              onFileChange={(file) => {
                setPhotoFile(file)
                form.setValue('photoName', file?.name ?? '', { shouldDirty: true })
              }}
            />
            <FileBrowseField
              label={t('vehicles.form.logo')}
              accept="image/*"
              onFilesChange={(files) =>
                form.setValue('logoName', files?.[0]?.name ?? '', { shouldDirty: true })
              }
            />
            <Input
              label={t('vehicles.form.dailyRent')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.dailyRent?.message)}
              {...form.register('dailyRent')}
            />
            <Input
              label={t('vehicles.form.weeklyRent')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.weeklyRent?.message)}
              {...form.register('weeklyRent')}
            />
            <Input
              label={t('vehicles.form.monthlyRent')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.monthlyRent?.message)}
              {...form.register('monthlyRent')}
            />
            <Input
              label={t('vehicles.form.plateNumber')}
              required
              dir="ltr"
              autoCapitalize="characters"
              hint={t('vehicles.form.plateHint')}
              error={tm(errors.plateNumber?.message)}
              {...form.register('plateNumber')}
            />
            <Input
              label={t('vehicles.form.salikTagNumber')}
              dir="ltr"
              error={tm(errors.salikTagNumber?.message)}
              {...form.register('salikTagNumber')}
            />
            <CatalogCombobox
              label={t('vehicles.form.vehicleType')}
              required
              value={form.watch('category')}
              options={typeOptions}
              placeholder={t('vehicles.form.typePlaceholder')}
              hint={t('vehicles.form.typeHint')}
              error={tm(errors.category?.message)}
              onChange={(value) =>
                form.setValue('category', value, { shouldDirty: true, shouldValidate: true })
              }
            />
            {branches.allowed ? (
              <Select
                label={t('vehicles.form.branch')}
                required
                options={branchOptions}
                error={tm(errors.branchId?.message)}
                {...form.register('branchId')}
              />
            ) : (
              <Input
                label={t('vehicles.form.branchId')}
                required
                dir="ltr"
                hint={t('vehicles.form.branchIdHint')}
                error={tm(errors.branchId?.message)}
                {...form.register('branchId')}
              />
            )}
            {branches.allowed && !branches.isLoading && branches.items.length === 0 ? (
              <p className="text-muted -mt-2 text-sm">{t('vehicles.form.noBranches')}</p>
            ) : null}
          </div>

          {/* Right column — matches New Vehicle reference */}
          <div className="grid gap-4">
            <Input
              label={t('vehicles.form.year')}
              required
              dir="ltr"
              inputMode="numeric"
              hint={t('vehicles.form.yearHint')}
              error={tm(errors.year?.message)}
              {...form.register('year')}
            />
            <Input
              label={t('vehicles.form.model')}
              required
              hint={t('vehicles.form.modelHint')}
              error={tm(errors.model?.message)}
              {...form.register('model')}
            />
            <Input
              label={t('vehicles.form.color')}
              error={tm(errors.color?.message)}
              {...form.register('color')}
            />
            <Input
              label={t('vehicles.form.chassisNumber')}
              dir="ltr"
              error={tm(errors.chassisNumber?.message)}
              {...form.register('chassisNumber')}
            />
            <Input
              label={t('vehicles.form.latitude')}
              dir="ltr"
              error={tm(errors.latitude?.message)}
              {...form.register('latitude')}
            />
            <Input
              label={t('vehicles.form.longitude')}
              dir="ltr"
              error={tm(errors.longitude?.message)}
              {...form.register('longitude')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('vehicles.form.registrationExpiresOn')}
                type="date"
                dir="ltr"
                min={registrationMin}
                error={tm(errors.registrationExpiresOn?.message)}
                {...form.register('registrationExpiresOn')}
              />
              <FileBrowseField
                label={t('vehicles.form.registrationImage')}
                accept="image/*,.pdf"
                onFilesChange={(files) =>
                  form.setValue('registrationImageName', files?.[0]?.name ?? '', {
                    shouldDirty: true,
                  })
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('vehicles.form.insuranceExpiresOn')}
                type="date"
                dir="ltr"
                min={insuranceMin}
                error={tm(errors.insuranceExpiresOn?.message)}
                {...form.register('insuranceExpiresOn')}
              />
              <FileBrowseField
                label={t('vehicles.form.insuranceImage')}
                accept="image/*,.pdf"
                onFilesChange={(files) =>
                  form.setValue('insuranceImageName', files?.[0]?.name ?? '', { shouldDirty: true })
                }
              />
            </div>
            <Input
              label={t('vehicles.form.mulkiyaNumber')}
              dir="ltr"
              error={tm(errors.mulkiyaNumber?.message)}
              {...form.register('mulkiyaNumber')}
            />
            <Input
              label={t('vehicles.form.mulkiyaExpiresOn')}
              type="date"
              dir="ltr"
              min={inspectionMin}
              error={tm(errors.inspectionExpiresOn?.message)}
              {...form.register('inspectionExpiresOn')}
            />
            <Input
              label={t('vehicles.form.mileageKm')}
              dir="ltr"
              inputMode="numeric"
              error={tm(errors.mileageKm?.message)}
              {...form.register('mileageKm')}
            />
            <Input
              label={t('vehicles.form.dailyKmLimit')}
              dir="ltr"
              inputMode="numeric"
              error={tm(errors.dailyKmLimit?.message)}
              {...form.register('dailyKmLimit')}
            />
            <Select
              label={t('vehicles.form.ownershipType')}
              options={options.formOwnershipOptions}
              error={tm(errors.ownershipType?.message)}
              {...form.register('ownershipType')}
            />
            <FileBrowseField
              label={t('vehicles.form.additionalImages')}
              accept="image/*"
              multiple
              onFilesChange={(files) =>
                form.setValue(
                  'additionalImagesName',
                  files?.length
                    ? Array.from(files)
                        .map((file) => file.name)
                        .join(', ')
                    : '',
                  { shouldDirty: true },
                )
              }
            />
            <label className="text-ink flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="border-line text-brand size-4 rounded accent-[var(--ui-brand)]"
                checked={Boolean(form.watch('featureOnWebsite'))}
                onChange={(event) =>
                  form.setValue('featureOnWebsite', event.target.checked, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
              {t('vehicles.form.featureOnWebsite')}
            </label>
          </div>
        </div>

        {ownershipType === 'company' ? (
          <div className="border-line grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Input
              label={t('vehicles.form.purchasePrice')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.vehicleCost?.message)}
              {...form.register('vehicleCost')}
            />
            <Input
              label={t('vehicles.form.purchasingDate')}
              type="date"
              dir="ltr"
              error={tm(errors.purchasingDate?.message)}
              {...form.register('purchasingDate')}
            />
            <Input
              label={t('vehicles.form.supplierName')}
              error={tm(errors.supplierName?.message)}
              {...form.register('supplierName')}
            />
            <Input
              label={t('vehicles.form.acquisitionExpenses')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.acquisitionExpenses?.message)}
              {...form.register('acquisitionExpenses')}
            />
            <Select
              label={t('vehicles.form.depreciationMethod')}
              options={[
                { value: '', label: t('common.notSet') },
                { value: 'straight_line', label: t('vehicles.form.depreciationStraightLine') },
                { value: 'declining_balance', label: t('vehicles.form.depreciationDeclining') },
              ]}
              error={tm(errors.depreciationMethod?.message)}
              {...form.register('depreciationMethod')}
            />
            <Input
              label={t('vehicles.form.usefulLifeMonths')}
              dir="ltr"
              inputMode="numeric"
              error={tm(errors.usefulLifeMonths?.message)}
              {...form.register('usefulLifeMonths')}
            />
            <Input
              label={t('vehicles.form.residualValue')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.residualValue?.message)}
              {...form.register('residualValue')}
            />
            <Input
              label={t('vehicles.form.decliningRatePercent')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.decliningRatePercent?.message)}
              {...form.register('decliningRatePercent')}
            />
          </div>
        ) : null}
        {ownershipType === 'financed' ? (
          <div className="border-line grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Input
              label={t('vehicles.form.financingCompany')}
              required
              error={tm(errors.financingCompany?.message)}
              {...form.register('financingCompany')}
            />
            <Input
              label={t('vehicles.form.purchasePrice')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.purchasePrice?.message)}
              {...form.register('purchasePrice')}
            />
            <Input
              label={t('vehicles.form.downPayment')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.downPayment?.message)}
              {...form.register('downPayment')}
            />
            <Input
              label={t('vehicles.form.financedAmount')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.financedAmount?.message)}
              {...form.register('financedAmount')}
            />
            <Input
              label={t('vehicles.form.interestRate')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.interestRate?.message)}
              {...form.register('interestRate')}
            />
            <Input
              label={t('vehicles.form.financingStartsOn')}
              type="date"
              dir="ltr"
              error={tm(errors.financingStartsOn?.message)}
              {...form.register('financingStartsOn')}
            />
            <Input
              label={t('vehicles.form.financingEndsOn')}
              type="date"
              dir="ltr"
              error={tm(errors.financingEndsOn?.message)}
              {...form.register('financingEndsOn')}
            />
            <Input
              label={t('vehicles.form.installmentAmount')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.installmentAmount?.message)}
              {...form.register('installmentAmount')}
            />
            <Input
              label={t('vehicles.form.numberOfInstallments')}
              dir="ltr"
              inputMode="numeric"
              error={tm(errors.numberOfInstallments?.message)}
              {...form.register('numberOfInstallments')}
            />
            <Input
              label={t('vehicles.form.outstandingBalance')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.outstandingBalance?.message)}
              {...form.register('outstandingBalance')}
            />
            <Input
              label={t('vehicles.form.installmentPrincipal')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.installmentPrincipal?.message)}
              {...form.register('installmentPrincipal')}
            />
            <Input
              label={t('vehicles.form.installmentInterest')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.installmentInterest?.message)}
              {...form.register('installmentInterest')}
            />
            <Input
              label={t('vehicles.form.repaymentSchedule')}
              error={tm(errors.repaymentSchedule?.message)}
              {...form.register('repaymentSchedule')}
            />
          </div>
        ) : null}
        {ownershipType === 'leased' ? (
          <div className="border-line grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Input
              label={t('vehicles.form.lessorName')}
              required
              error={tm(errors.lessorName?.message)}
              {...form.register('lessorName')}
            />
            <Input
              label={t('vehicles.form.leaseAgreement')}
              error={tm(errors.leaseAgreement?.message)}
              {...form.register('leaseAgreement')}
            />
            <Input
              label={t('vehicles.form.leaseAmount')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.leaseAmount?.message)}
              {...form.register('leaseAmount')}
            />
            <Input
              label={t('vehicles.form.securityDeposit')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.securityDeposit?.message)}
              {...form.register('securityDeposit')}
            />
            <Input
              label={t('vehicles.form.leaseStartsOn')}
              type="date"
              dir="ltr"
              error={tm(errors.leaseStartsOn?.message)}
              {...form.register('leaseStartsOn')}
            />
            <Input
              label={t('vehicles.form.leaseEndsOn')}
              type="date"
              dir="ltr"
              error={tm(errors.leaseEndsOn?.message)}
              {...form.register('leaseEndsOn')}
            />
            <Select
              label={t('vehicles.form.paymentFrequency')}
              options={[
                { value: 'weekly', label: t('vehicles.form.frequencyWeekly') },
                { value: 'monthly', label: t('vehicles.form.frequencyMonthly') },
                { value: 'quarterly', label: t('vehicles.form.frequencyQuarterly') },
                { value: 'yearly', label: t('vehicles.form.frequencyYearly') },
              ]}
              error={tm(errors.paymentFrequency?.message)}
              {...form.register('paymentFrequency')}
            />
          </div>
        ) : null}
        {ownershipType === 'borrowed' ? (
          <div className="border-line grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Input
              label={t('vehicles.form.lenderName')}
              required
              error={tm(errors.lenderName?.message)}
              {...form.register('lenderName')}
            />
            <Input
              label={t('vehicles.form.borrowingAgreement')}
              error={tm(errors.borrowingAgreement?.message)}
              {...form.register('borrowingAgreement')}
            />
            <Input
              label={t('vehicles.form.borrowStartsOn')}
              type="date"
              dir="ltr"
              error={tm(errors.borrowStartsOn?.message)}
              {...form.register('borrowStartsOn')}
            />
            <Input
              label={t('vehicles.form.expectedReturnOn')}
              type="date"
              dir="ltr"
              error={tm(errors.expectedReturnOn?.message)}
              {...form.register('expectedReturnOn')}
            />
            <Input
              label={t('vehicles.form.agreedCharges')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.agreedCharges?.message)}
              {...form.register('agreedCharges')}
            />
            <Input
              label={t('vehicles.form.returnConditions')}
              error={tm(errors.returnConditions?.message)}
              {...form.register('returnConditions')}
            />
          </div>
        ) : null}
        {ownershipType === 'investor' ? (
          <div className="border-line grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Input
              label={t('vehicles.form.investorName')}
              required
              error={tm(errors.investorName?.message)}
              {...form.register('investorName')}
            />
            <Input
              label={t('vehicles.form.investorReference')}
              dir="ltr"
              error={tm(errors.investorReference?.message)}
              {...form.register('investorReference')}
            />
            <Input
              label={t('vehicles.form.investmentAgreement')}
              error={tm(errors.investmentAgreement?.message)}
              {...form.register('investmentAgreement')}
            />
            <Input
              label={t('vehicles.form.ownershipPercentage')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.ownershipPercentage?.message)}
              {...form.register('ownershipPercentage')}
            />
            <Input
              label={t('vehicles.form.revenueSharePercent')}
              dir="ltr"
              inputMode="decimal"
              error={tm(errors.revenueSharePercent?.message)}
              {...form.register('revenueSharePercent')}
            />
            <Input
              label={t('vehicles.form.profitDistribution')}
              error={tm(errors.profitDistribution?.message)}
              {...form.register('profitDistribution')}
            />
            <Input
              label={t('vehicles.form.settlementNotes')}
              error={tm(errors.settlementNotes?.message)}
              {...form.register('settlementNotes')}
            />
          </div>
        ) : null}

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={submitting}>
            {isEdit ? t('vehicles.edit.submit') : t('vehicles.create.submit')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
