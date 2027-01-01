import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { CloseIcon } from '@/components/ui/icons'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import {
  useArchiveEmployeeDocumentMutation,
  useCreateEmployeeMutation,
  useGetDepartmentsQuery,
  useGetEmployeeDocumentsQuery,
  useGetEmployeesQuery,
  useGetPositionsQuery,
  useLinkEmployeeUserMutation,
  usePreviewEmployeeDocumentMutation,
  useUpdateEmployeeMutation,
  useUploadEmployeeDocumentMutation,
} from '@/features/hr/api/hrApi'
import { useGetUsersQuery } from '@/features/users/api/usersApi'
import { useGetCommissionPlansQuery } from '@/features/hr-finance/api/hrFinanceApi'
import { asRows, text } from '@/features/hr-finance/hrFinanceShared'
import { useGetCompensationStructuresQuery } from '@/features/payroll/api/payrollApi'
import {
  useGetLeavePoliciesQuery,
  useGetSchedulesQuery,
  useGetShiftsQuery,
} from '@/features/workforce/api/workforceApi'
import {
  EMPLOYEE_ACCESS_MODULES,
  type EmployeeAccessModuleKey,
} from '@/features/hr/constants/employeeAccessModules'
import type { Employee, HrDocument } from '@/features/hr/schemas/hr.schema'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { applyApiFieldErrors } from '@/utils/forms'

const MAX_IMAGE_BYTES = 5_000_000
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const documentSlots = [
  { key: 'signature', type: 'SIGNATURE' },
  { key: 'licenseImage', type: 'DRIVING_LICENSE' },
  { key: 'passportImage', type: 'PASSPORT' },
  { key: 'emiratesImage', type: 'EMIRATES_ID' },
  { key: 'visaImage', type: 'VISA' },
  { key: 'labourCardImage', type: 'LABOUR_PERMIT' },
  { key: 'contractImage', type: 'EMPLOYMENT_CONTRACT' },
] as const

type DocumentSlotKey = (typeof documentSlots)[number]['key']
type SelectedEmployeeFile = { file: File; previewUrl: string }
type FormValues = {
  legalEntityId: string
  branchId: string
  employeeCategory: string
  name: string
  workEmail: string
  nationality: string
  drivingLicenseNumber: string
  address: string
  personalPhone: string
  emiratesId: string
  emiratesExpiryDate: string
  dateOfBirth: string
  placeOfIssue: string
  dateOfIssue: string
  dateOfExpiry: string
  bankName: string
  accountName: string
  iban: string
  wpsPersonId: string
  labourCardNumber: string
  labourCardExpiryDate: string
  passportNumber: string
  passportExpiryDate: string
  visaNumber: string
  visaExpiryDate: string
  drivingLicenseExpiryDate: string
  jobTitle: string
  hireDate: string
  employmentType: string
  probationStartsAt: string
  probationEndsAt: string
  employmentContractNumber: string
  contractExpiryDate: string
  employmentStartsAt: string
  employmentEndsAt: string
  departmentId: string
  positionId: string
  managerEmployeeId: string
  costCenter: string
  basicSalary: string
  allowanceAmount: string
  compensationStructureId: string
  paymentFrequency: string
  compensationEffectiveDate: string
  workScheduleId: string
  shiftDefinitionId: string
  leavePolicyId: string
  holidayCalendarKey: string
  commissionPlanId: string
  createLoginAccount: boolean
  password: string
  linkUserId: string
  moduleAccess: EmployeeAccessModuleKey[]
}

function visibleText(value: string | null | undefined): string {
  return value && value !== '[REDACTED]' ? value : ''
}

function dateValue(value: string | null | undefined): string {
  return visibleText(value).slice(0, 10)
}

function dateInstant(value: string): string | undefined {
  return value ? `${value}T00:00:00.000Z` : undefined
}

function employeeFormValues(employee?: Employee): FormValues {
  const allowedKeys = new Set(EMPLOYEE_ACCESS_MODULES.map((module) => module.key))
  return {
    legalEntityId: employee?.legalEntityId ?? '',
    branchId: employee?.branchId ?? '',
    employeeCategory: employee?.employeeCategory ?? 'staff',
    name: [employee?.firstName, employee?.middleName, employee?.lastName]
      .map((value) => visibleText(value))
      .filter(Boolean)
      .join(' '),
    workEmail: visibleText(employee?.workEmail),
    nationality: visibleText(employee?.nationality),
    drivingLicenseNumber: visibleText(employee?.drivingLicenseNumber),
    address: visibleText(employee?.address),
    personalPhone: visibleText(employee?.personalPhone),
    emiratesId: visibleText(employee?.emiratesId),
    emiratesExpiryDate: dateValue(employee?.emiratesExpiryDate),
    dateOfBirth: dateValue(employee?.dateOfBirth),
    placeOfIssue: visibleText(employee?.placeOfIssue),
    dateOfIssue: dateValue(employee?.dateOfIssue),
    dateOfExpiry: dateValue(employee?.dateOfExpiry),
    bankName: visibleText(employee?.bankName),
    accountName: visibleText(employee?.accountName),
    iban: visibleText(employee?.iban),
    wpsPersonId: visibleText(employee?.wpsPersonId),
    labourCardNumber: visibleText(employee?.labourCardNumber),
    labourCardExpiryDate: dateValue(employee?.labourCardExpiryDate),
    passportNumber: visibleText(employee?.passportNumber),
    passportExpiryDate: dateValue(employee?.passportExpiryDate),
    visaNumber: visibleText(employee?.visaNumber),
    visaExpiryDate: dateValue(employee?.visaExpiryDate),
    drivingLicenseExpiryDate: dateValue(employee?.drivingLicenseExpiryDate ?? employee?.dateOfExpiry),
    jobTitle: visibleText(employee?.jobTitle),
    hireDate: dateValue(employee?.hireDate),
    employmentType: employee?.employmentType ?? 'full_time',
    probationStartsAt: dateValue(employee?.probationStartsAt),
    probationEndsAt: dateValue(employee?.probationEndsAt),
    employmentContractNumber: employee?.employmentContractNumber ?? '',
    contractExpiryDate: dateValue(employee?.contractExpiryDate),
    employmentStartsAt: dateValue(employee?.employmentStartsAt),
    employmentEndsAt: dateValue(employee?.employmentEndsAt),
    departmentId: employee?.departmentId ?? '',
    positionId: employee?.positionId ?? '',
    managerEmployeeId: employee?.managerEmployeeId ?? '',
    costCenter: employee?.costCenter ?? '',
    basicSalary: visibleText(employee?.basicSalary),
    allowanceAmount: visibleText(employee?.allowanceAmount),
    compensationStructureId: employee?.compensationStructureId ?? '',
    paymentFrequency: employee?.paymentFrequency ?? 'monthly',
    compensationEffectiveDate: dateValue(employee?.compensationEffectiveDate),
    workScheduleId: employee?.workScheduleId ?? '',
    shiftDefinitionId: employee?.shiftDefinitionId ?? '',
    leavePolicyId: employee?.leavePolicyId ?? '',
    holidayCalendarKey: employee?.holidayCalendarKey ?? 'organization',
    commissionPlanId: employee?.commissionPlanId ?? '',
    createLoginAccount: false,
    password: '',
    linkUserId: '',
    moduleAccess: (employee?.moduleAccess ?? []).filter(
      (key): key is EmployeeAccessModuleKey =>
        allowedKeys.has(key as EmployeeAccessModuleKey),
    ),
  }
}

/** Persist the Name field exactly as typed — no first/middle/last splitting. */
function exactNameFields(value: string) {
  const name = value.trim()
  return { firstName: name, middleName: null as string | null, lastName: '' }
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The selected image could not be read.'))
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('The selected image could not be read.'))
        return
      }
      const separator = reader.result.indexOf(',')
      if (separator < 0) {
        reject(new Error('The selected image is invalid.'))
        return
      }
      resolve(reader.result.slice(separator + 1))
    }
    reader.readAsDataURL(file)
  })
}

function EmployeeDocumentPreview({
  employeeId,
  document,
  onRemove,
  removeDisabled,
}: {
  employeeId: string
  document: HrDocument
  onRemove: () => void
  removeDisabled: boolean
}) {
  const { t } = useTranslation()
  const isImage = document.mimeType.startsWith('image/')
  const [loadPreview, fileQuery] = usePreviewEmployeeDocumentMutation()
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [previewError, setPreviewError] = useState<string>()
  const previewUrlRef = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    setPreviewError(undefined)
    setPreviewUrl(undefined)
    if (isImage) {
      void loadPreview({ employeeId, documentId: document.id })
        .unwrap()
        .then((url) => {
          if (active) {
            previewUrlRef.current = url
            setPreviewUrl(url)
          } else {
            URL.revokeObjectURL(url)
          }
        })
        .catch((error: unknown) => {
          if (active) setPreviewError(normalizeApiError(error).message)
        })
    }
    return () => {
      active = false
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = null
      }
    }
  }, [document.id, employeeId, isImage, loadPreview])

  return (
    <div className="border-line bg-canvas flex min-w-0 items-center gap-3 rounded-lg border p-2">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={document.originalFilename}
          className="size-14 shrink-0 rounded-md object-cover"
        />
      ) : (
        <div className="bg-surface text-muted grid size-14 shrink-0 place-items-center rounded-md text-xs">
          {fileQuery.isLoading ? t('common.loading') : t('hr.employees.documents.file')}
        </div>
      )}
      <span className="min-w-0 flex-1 truncate text-sm" title={document.originalFilename}>
        {document.originalFilename}
      </span>
      <button
        type="button"
        className="text-muted hover:bg-danger-soft hover:text-danger inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full"
        aria-label={t('hr.employees.documents.remove')}
        title={t('hr.employees.documents.remove')}
        disabled={removeDisabled}
        onClick={onRemove}
      >
        <CloseIcon className="size-4" />
      </button>
      {previewError ? (
        <span role="alert" className="text-danger text-xs">{previewError}</span>
      ) : null}
    </div>
  )
}

function SelectedImagePreview({
  file,
  onRemove,
  removeDisabled,
}: {
  file: SelectedEmployeeFile
  onRemove: () => void
  removeDisabled: boolean
}) {
  const { t } = useTranslation()

  return (
    <div className="text-muted flex min-w-0 items-center gap-2 text-xs">
      <span className="relative size-12 shrink-0">
        <img
          src={file.previewUrl}
          alt={file.file.name}
          className="size-12 rounded-md object-cover"
        />
        <button
          type="button"
          className="bg-danger text-white absolute -end-1 -top-1 inline-flex size-5 cursor-pointer items-center justify-center rounded-full shadow"
          aria-label={t('hr.employees.documents.remove')}
          title={t('hr.employees.documents.remove')}
          disabled={removeDisabled}
          onClick={onRemove}
        >
          <CloseIcon className="size-3" />
        </button>
      </span>
      <span className="min-w-0 truncate" title={file.file.name}>
        {file.file.name}
      </span>
    </div>
  )
}

export function CreateEmployeeDialog({
  open,
  onClose,
  employee,
  canEditSensitive,
  canViewSensitive,
  canViewDocuments,
  canManageDocuments,
  canUpdateLogin,
  canCreateLogin,
  canLinkLogin,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  employee?: Employee
  canEditSensitive: boolean
  canViewSensitive: boolean
  canViewDocuments: boolean
  canManageDocuments: boolean
  canUpdateLogin: boolean
  canCreateLogin: boolean
  canLinkLogin: boolean
  onSaved?: () => void
}) {
  const { t, tm } = useTranslation()
  const { accessAllOrganizations } = usePermissions()
  const canAssignAdmin = accessAllOrganizations
  const legalEntities = useLegalEntityOptions()
  const branches = useBranchOptions()
  const departments = useGetDepartmentsQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const positions = useGetPositionsQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const managers = useGetEmployeesQuery({ page: 1, pageSize: 100, status: 'active' }, { skip: !open })
  const plans = useGetCommissionPlansQuery(undefined, { skip: !open })
  const structures = useGetCompensationStructuresQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const schedules = useGetSchedulesQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const shifts = useGetShiftsQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const leavePolicies = useGetLeavePoliciesQuery({ page: 1, pageSize: 100 }, { skip: !open })
  const [createEmployee, createState] = useCreateEmployeeMutation()
  const [updateEmployee, updateState] = useUpdateEmployeeMutation()
  const [linkEmployeeUser, linkState] = useLinkEmployeeUserMutation()
  const [uploadDocument, uploadState] = useUploadEmployeeDocumentMutation()
  const [archiveDocument, archiveState] = useArchiveEmployeeDocumentMutation()
  const [files, setFiles] = useState<Partial<Record<DocumentSlotKey, SelectedEmployeeFile>>>({})
  const filesRef = useRef(files)
  filesRef.current = files
  const [uploadedSlots, setUploadedSlots] = useState<ReadonlySet<DocumentSlotKey>>(
    () => new Set(),
  )
  const [replacementDocumentIds, setReplacementDocumentIds] = useState<
    Partial<Record<DocumentSlotKey, string[]>>
  >({})
  const [savedEmployee, setSavedEmployee] = useState<Employee | undefined>()
  const [rootError, setRootError] = useState<string | null>(null)
  const [documentError, setDocumentError] = useState<string | null>(null)
  const form = useForm<FormValues>({ defaultValues: employeeFormValues(employee) })
  const selectedLegalEntityId = form.watch('legalEntityId')
  const selectedCategory = form.watch('employeeCategory')
  const selectedModules = form.watch('moduleAccess')
  const createLoginAccount = form.watch('createLoginAccount')
  const currentEmployee = employee ?? savedEmployee
  const isAdminCategory = selectedCategory === 'admin'
  const showCreateLogin = canCreateLogin && !currentEmployee?.userId
  const emailRequired = Boolean(currentEmployee?.userId || (showCreateLogin && createLoginAccount))
  const usersQuery = useGetUsersQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE },
    { skip: !open || !canLinkLogin || Boolean(currentEmployee?.userId) },
  )
  const showAdminCategoryOption = canAssignAdmin || currentEmployee?.employeeCategory === 'admin'
  const documentsQuery = useGetEmployeeDocumentsQuery(
    { employeeId: currentEmployee?.id ?? '', pageSize: 100 },
    { skip: !currentEmployee || !canViewDocuments },
  )
  const documents = useMemo(() => {
    const available = (documentsQuery.data?.items ?? []).filter((item) => item.status !== 'archived')
    return available.sort((left, right) => right.createdAt.localeCompare(left.createdAt))
  }, [documentsQuery.data?.items])

  useEffect(() => {
    if (open) {
      form.reset(employeeFormValues(employee))
      Object.values(filesRef.current).forEach((selected) => {
        URL.revokeObjectURL(selected.previewUrl)
      })
      filesRef.current = {}
      setFiles({})
      setUploadedSlots(new Set())
      setReplacementDocumentIds({})
      setSavedEmployee(undefined)
      setRootError(null)
      setDocumentError(null)
    }
  }, [employee?.id, form, open])

  useEffect(
    () => () => {
      Object.values(filesRef.current).forEach((selected) => {
        URL.revokeObjectURL(selected.previewUrl)
      })
    },
    [],
  )

  const isSaving =
    createState.isLoading ||
    updateState.isLoading ||
    linkState.isLoading ||
    uploadState.isLoading ||
    archiveState.isLoading ||
    form.formState.isSubmitting
  const canSubmitSensitive =
    canEditSensitive && (!currentEmployee || canViewSensitive)
  const sensitiveDisabled = !canSubmitSensitive

  const documentsFor = (type: string) =>
    documents.filter((document) => document.documentType.toUpperCase() === type)

  const onSubmit = form.handleSubmit(async (values) => {
    setRootError(null)
    setDocumentError(null)
    if (
      currentEmployee &&
      Object.values(files).some(Boolean) &&
      (documentsQuery.isLoading || documentsQuery.isError)
    ) {
      setDocumentError(
        documentsQuery.error
          ? normalizeApiError(documentsQuery.error).message
          : 'hr.loadError',
      )
      return
    }
    const name = exactNameFields(values.name)
    const isCreating = !currentEmployee
    if (!name.firstName) {
      form.setError('name', { message: t('hr.employees.validation.nameRequired') })
      return
    }
    const wantsLogin = Boolean(values.createLoginAccount && showCreateLogin)
    if (wantsLogin && (!values.workEmail.trim() || !values.password)) {
      setRootError(t('hr.employees.validation.loginRequired'))
      return
    }
    if (wantsLogin && !canCreateLogin) {
      setRootError(t('hr.employees.validation.loginPermissionRequired'))
      return
    }
    if (values.employeeCategory === 'admin' && !canAssignAdmin) {
      setRootError(t('hr.employees.adminAccountNotice'))
      return
    }
    if ((currentEmployee?.userId || wantsLogin) && !values.workEmail.trim()) {
      form.setError('workEmail', { message: t('hr.employees.validation.emailRequired') })
      return
    }
    if (values.linkUserId && !wantsLogin && !canLinkLogin) {
      setRootError(t('hr.employees.validation.linkUserRequired'))
      return
    }
    const moduleAccess =
      values.employeeCategory === 'admin'
        ? []
        : values.moduleAccess.filter((key) =>
            EMPLOYEE_ACCESS_MODULES.some((module) => module.key === key),
          )
    try {
      let saved = currentEmployee
      if (!saved) {
        saved = await createEmployee({
          legalEntityId: values.legalEntityId,
          branchId: values.branchId,
          firstName: name.firstName,
          lastName: name.lastName,
          workEmail: values.workEmail.trim() || undefined,
          employeeCategory: values.employeeCategory,
          createLoginAccount: wantsLogin,
          ...(wantsLogin ? { password: values.password } : {}),
          moduleAccess,
          employmentType: values.employmentType || 'full_time',
          jobTitle: values.jobTitle.trim() || undefined,
          personalPhone: values.personalPhone.trim() || undefined,
          hireDate: dateInstant(values.hireDate),
          probationStartsAt: dateInstant(values.probationStartsAt),
          probationEndsAt: dateInstant(values.probationEndsAt),
          employmentStartsAt: dateInstant(values.employmentStartsAt || values.hireDate),
          employmentEndsAt: dateInstant(values.employmentEndsAt),
          departmentId: values.departmentId || undefined,
          positionId: values.positionId || undefined,
          managerEmployeeId: values.managerEmployeeId || undefined,
          costCenter: values.costCenter.trim() || undefined,
          employmentContractNumber: values.employmentContractNumber.trim() || undefined,
          contractExpiryDate: dateInstant(values.contractExpiryDate),
          paymentFrequency: values.paymentFrequency || undefined,
          compensationStructureId: values.compensationStructureId || undefined,
          compensationEffectiveDate: dateInstant(values.compensationEffectiveDate),
          workScheduleId: values.workScheduleId || undefined,
          shiftDefinitionId: values.shiftDefinitionId || undefined,
          leavePolicyId: values.leavePolicyId || undefined,
          holidayCalendarKey: values.holidayCalendarKey || undefined,
          commissionPlanId: values.commissionPlanId || undefined,
          ...(canSubmitSensitive
            ? {
                nationality: values.nationality.trim() || undefined,
                drivingLicenseNumber: values.drivingLicenseNumber.trim() || undefined,
                address: values.address.trim() || undefined,
                personalPhone: values.personalPhone.trim() || undefined,
                emiratesId: values.emiratesId.trim() || undefined,
                emiratesExpiryDate: dateInstant(values.emiratesExpiryDate),
                dateOfBirth: dateInstant(values.dateOfBirth),
                placeOfIssue: values.placeOfIssue.trim() || undefined,
                dateOfIssue: dateInstant(values.dateOfIssue),
                dateOfExpiry: dateInstant(values.dateOfExpiry || values.drivingLicenseExpiryDate),
                drivingLicenseExpiryDate: dateInstant(values.drivingLicenseExpiryDate || values.dateOfExpiry),
                bankName: values.bankName.trim() || undefined,
                accountName: values.accountName.trim() || undefined,
                iban: values.iban.trim() || undefined,
                wpsPersonId: values.wpsPersonId.trim() || undefined,
                labourCardNumber: values.labourCardNumber.trim() || undefined,
                labourCardExpiryDate: dateInstant(values.labourCardExpiryDate),
                passportNumber: values.passportNumber.trim() || undefined,
                passportExpiryDate: dateInstant(values.passportExpiryDate),
                visaNumber: values.visaNumber.trim() || undefined,
                visaExpiryDate: dateInstant(values.visaExpiryDate),
                basicSalary: values.basicSalary.trim() || undefined,
                allowanceAmount: values.allowanceAmount.trim() || undefined,
              }
            : {}),
        }).unwrap()
        setSavedEmployee(saved)
      } else {
        saved = await updateEmployee({
          id: saved.id,
          body: {
            firstName: name.firstName,
            middleName: null,
            lastName: name.lastName,
            ...(!saved.userId || canUpdateLogin
              ? { workEmail: values.workEmail.trim() || null }
              : {}),
            employeeCategory: values.employeeCategory,
            moduleAccess,
            jobTitle: values.jobTitle.trim() || null,
            employmentType: values.employmentType || 'full_time',
            hireDate: dateInstant(values.hireDate) ?? null,
            probationStartsAt: dateInstant(values.probationStartsAt) ?? null,
            probationEndsAt: dateInstant(values.probationEndsAt) ?? null,
            employmentStartsAt: dateInstant(values.employmentStartsAt) ?? null,
            employmentEndsAt: dateInstant(values.employmentEndsAt) ?? null,
            departmentId: values.departmentId || null,
            positionId: values.positionId || null,
            managerEmployeeId: values.managerEmployeeId || null,
            costCenter: values.costCenter.trim() || null,
            employmentContractNumber: values.employmentContractNumber.trim() || null,
            contractExpiryDate: dateInstant(values.contractExpiryDate) ?? null,
            paymentFrequency: values.paymentFrequency || null,
            compensationStructureId: values.compensationStructureId || null,
            compensationEffectiveDate: dateInstant(values.compensationEffectiveDate) ?? null,
            workScheduleId: values.workScheduleId || null,
            shiftDefinitionId: values.shiftDefinitionId || null,
            leavePolicyId: values.leavePolicyId || null,
            holidayCalendarKey: values.holidayCalendarKey || null,
            commissionPlanId: values.commissionPlanId || null,
            ...(wantsLogin ? { createLoginAccount: true, password: values.password } : {}),
            ...(!wantsLogin && saved.userId && values.password ? { password: values.password } : {}),
            ...(canSubmitSensitive
              ? {
                  nationality: values.nationality.trim() || null,
                  drivingLicenseNumber: values.drivingLicenseNumber.trim() || null,
                  address: values.address.trim() || null,
                  personalPhone: values.personalPhone.trim() || null,
                  emiratesId: values.emiratesId.trim() || null,
                  emiratesExpiryDate: dateInstant(values.emiratesExpiryDate) ?? null,
                  dateOfBirth: dateInstant(values.dateOfBirth) ?? null,
                  placeOfIssue: values.placeOfIssue.trim() || null,
                  dateOfIssue: dateInstant(values.dateOfIssue) ?? null,
                  dateOfExpiry: dateInstant(values.dateOfExpiry || values.drivingLicenseExpiryDate) ?? null,
                  drivingLicenseExpiryDate:
                    dateInstant(values.drivingLicenseExpiryDate || values.dateOfExpiry) ?? null,
                  bankName: values.bankName.trim() || null,
                  accountName: values.accountName.trim() || null,
                  iban: values.iban.trim() || null,
                  wpsPersonId: values.wpsPersonId.trim() || null,
                  labourCardNumber: values.labourCardNumber.trim() || null,
                  labourCardExpiryDate: dateInstant(values.labourCardExpiryDate) ?? null,
                  passportNumber: values.passportNumber.trim() || null,
                  passportExpiryDate: dateInstant(values.passportExpiryDate) ?? null,
                  visaNumber: values.visaNumber.trim() || null,
                  visaExpiryDate: dateInstant(values.visaExpiryDate) ?? null,
                  basicSalary: values.basicSalary.trim() || null,
                  allowanceAmount: values.allowanceAmount.trim() || null,
                }
              : {}),
          },
        }).unwrap()
      }

      if (!saved.userId && !wantsLogin && values.linkUserId && canLinkLogin) {
        saved = await linkEmployeeUser({ id: saved.id, userId: values.linkUserId }).unwrap()
        setSavedEmployee(saved)
      }

      for (const slot of documentSlots) {
        const file = files[slot.key]?.file
        let uploaded = uploadedSlots.has(slot.key)
        const identitySlot = slot.type !== 'SIGNATURE'
        if (file && !uploaded && canManageDocuments && (!identitySlot || canEditSensitive)) {
          await uploadDocument({
            employeeId: saved.id,
            body: {
              documentType: slot.type,
              filename: file.name,
              mimeType: file.type,
              contentBase64: await readBase64(file),
              ...(slot.type === 'DRIVING_LICENSE'
                ? {
                    documentNumber: values.drivingLicenseNumber.trim() || undefined,
                    issuedOn: dateInstant(values.dateOfIssue),
                    expiresOn: dateInstant(values.dateOfExpiry),
                    issuingAuthority: values.placeOfIssue.trim() || undefined,
                  }
                : {}),
            },
          }).unwrap()
          uploaded = true
          setUploadedSlots((current) => new Set(current).add(slot.key))
        }
        if (!uploaded) continue
        for (const documentId of replacementDocumentIds[slot.key] ?? []) {
          await archiveDocument({
            employeeId: saved.id,
            documentId,
          }).unwrap()
          setReplacementDocumentIds((current) => {
            const remaining = (current[slot.key] ?? []).filter((id) => id !== documentId)
            if (remaining.length === 0) {
              const next = { ...current }
              delete next[slot.key]
              return next
            }
            return { ...current, [slot.key]: remaining }
          })
        }
      }

      setSavedEmployee(undefined)
      Object.values(filesRef.current).forEach((selected) => {
        URL.revokeObjectURL(selected.previewUrl)
      })
      filesRef.current = {}
      setFiles({})
      setUploadedSlots(new Set())
      setReplacementDocumentIds({})
      form.reset()
      onSaved?.()
      onClose()
    } catch (error) {
      const normalized = normalizeApiError(error)
      if (!applyApiFieldErrors(form.setError, normalized)) {
        setRootError(normalized.message)
      }
    }
  })

  const onChooseFile = (key: DocumentSlotKey, file?: File) => {
    setDocumentError(null)
    if (!file) {
      const current = filesRef.current
      const selected = current[key]
      if (selected) URL.revokeObjectURL(selected.previewUrl)
      const next = { ...current }
      delete next[key]
      filesRef.current = next
      setFiles(next)
      if (!uploadedSlots.has(key)) {
        setReplacementDocumentIds((current) => {
          const next = { ...current }
          delete next[key]
          return next
        })
      }
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setDocumentError(t('hr.employees.documents.sizeError'))
      return
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setDocumentError(t('hr.employees.documents.typeError'))
      return
    }
    const current = filesRef.current
    const previous = current[key]
    if (previous) URL.revokeObjectURL(previous.previewUrl)
    const next = {
      ...current,
      [key]: { file, previewUrl: URL.createObjectURL(file) },
    }
    filesRef.current = next
    setFiles(next)
    setUploadedSlots((current) => {
      const next = new Set(current)
      next.delete(key)
      return next
    })
    const slot = documentSlots.find((item) => item.key === key)
    if (slot) {
      const existingIds = documentsFor(slot.type).map((document) => document.id)
      setReplacementDocumentIds((current) => ({
        ...current,
        [key]: existingIds,
      }))
    }
  }

  const onRemoveExisting = async (document: HrDocument) => {
    if (!currentEmployee) return
    setDocumentError(null)
    try {
      await archiveDocument({
        employeeId: currentEmployee.id,
        documentId: document.id,
      }).unwrap()
    } catch (error) {
      setDocumentError(normalizeApiError(error).message)
    }
  }

  const register = form.register
  const legalEntityField = register('legalEntityId', { required: !currentEmployee })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={currentEmployee ? t('hr.employees.editTitle') : t('hr.employees.createTitle')}
      description={t('hr.employees.formDescription')}
      size="wide"
    >
      <form className="grid gap-5" onSubmit={onSubmit} noValidate>
        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.assignment')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('hr.fields.legalEntity')}
              required={!currentEmployee}
              disabled={Boolean(currentEmployee)}
              error={form.formState.errors.legalEntityId ? t('validation.selectRequired') : undefined}
              options={[
                { value: '', label: t('common.none') },
                ...legalEntities.options,
              ]}
              {...legalEntityField}
              onChange={(event) => {
                void legalEntityField.onChange(event)
                form.setValue('branchId', '')
              }}
            />
            <Select
              label={t('hr.fields.branch')}
              required={!currentEmployee}
              disabled={Boolean(currentEmployee)}
              error={form.formState.errors.branchId ? t('validation.selectRequired') : undefined}
              options={[
                { value: '', label: t('common.none') },
                ...branches.items
                  .filter(
                    (branch) =>
                      !selectedLegalEntityId || branch.legalEntityId === selectedLegalEntityId,
                  )
                  .map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
              {...register('branchId', { required: !currentEmployee })}
            />
            <Select
              label={t('hr.fields.department')}
              options={[
                { value: '', label: t('common.none') },
                ...(departments.data?.items ?? []).map((row) => ({ value: row.id, label: row.name })),
              ]}
              {...register('departmentId')}
            />
            <Select
              label={t('hr.fields.position')}
              options={[
                { value: '', label: t('common.none') },
                ...(positions.data?.items ?? []).map((row) => ({ value: row.id, label: row.name })),
              ]}
              {...register('positionId')}
            />
            <Select
              label={t('hr.fields.manager')}
              options={[
                { value: '', label: t('common.none') },
                ...(managers.data?.items ?? [])
                  .filter((row) => row.id !== currentEmployee?.id)
                  .map((row) => ({
                    value: row.id,
                    label: [row.firstName, row.lastName].filter(Boolean).join(' ') || row.employeeNumber,
                  })),
              ]}
              {...register('managerEmployeeId')}
            />
            <Input label={t('hr.fields.costCenter')} {...register('costCenter')} />
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.employment')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('hr.fields.hireDate')} type="date" {...register('hireDate')} />
            <Select
              label={t('hr.fields.employmentType')}
              options={[
                { value: 'full_time', label: t('hr.employees.employmentTypes.fullTime') },
                { value: 'part_time', label: t('hr.employees.employmentTypes.partTime') },
                { value: 'contract', label: t('hr.employees.employmentTypes.contract') },
                { value: 'temporary', label: t('hr.employees.employmentTypes.temporary') },
                { value: 'intern', label: t('hr.employees.employmentTypes.intern') },
              ]}
              {...register('employmentType')}
            />
            <Input label={t('hr.fields.probationStartsAt')} type="date" {...register('probationStartsAt')} />
            <Input label={t('hr.fields.probationEndsAt')} type="date" {...register('probationEndsAt')} />
            <Input label={t('hr.fields.employmentContractNumber')} {...register('employmentContractNumber')} />
            <Input label={t('hr.fields.contractExpiryDate')} type="date" {...register('contractExpiryDate')} />
            <Input label={t('hr.fields.employmentStartsAt')} type="date" {...register('employmentStartsAt')} />
            <Input label={t('hr.fields.employmentEndsAt')} type="date" {...register('employmentEndsAt')} />
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.compensation')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('hr.fields.basicSalary')} numeric="decimal" disabled={sensitiveDisabled} {...register('basicSalary')} />
            <Input label={t('hr.fields.allowanceAmount')} numeric="decimal" disabled={sensitiveDisabled} {...register('allowanceAmount')} />
            <Select
              label={t('hr.fields.salaryStructure')}
              options={[
                { value: '', label: t('common.none') },
                ...asRows(structures.data).map((row) => ({
                  value: String(row.id),
                  label: text(row.name ?? row.code),
                })),
              ]}
              {...register('compensationStructureId')}
            />
            <Select
              label={t('hr.fields.paymentFrequency')}
              options={[
                { value: 'monthly', label: t('hr.employees.paymentFrequencies.monthly') },
                { value: 'weekly', label: t('hr.employees.paymentFrequencies.weekly') },
                { value: 'biweekly', label: t('hr.employees.paymentFrequencies.biweekly') },
                { value: 'other', label: t('hr.employees.paymentFrequencies.other') },
              ]}
              {...register('paymentFrequency')}
            />
            <Input
              label={t('hr.fields.compensationEffectiveDate')}
              type="date"
              {...register('compensationEffectiveDate')}
            />
            <Select
              label={t('hr.fields.commissionPlan')}
              options={[
                { value: '', label: t('common.none') },
                ...asRows(plans.data)
                  .filter((row) => String(row.status).toLowerCase() === 'active')
                  .map((row) => ({
                    value: String(row.id),
                    label: `${text(row.code)} — ${text(row.name)}`,
                  })),
              ]}
              {...register('commissionPlanId')}
            />
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.policies')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('hr.fields.attendancePolicy')}
              options={[
                { value: '', label: t('common.none') },
                ...asRows(schedules.data).map((row) => ({
                  value: String(row.id),
                  label: text(row.name ?? row.code),
                })),
              ]}
              {...register('workScheduleId')}
            />
            <Select
              label={t('hr.fields.shift')}
              options={[
                { value: '', label: t('common.none') },
                ...asRows(shifts.data).map((row) => ({
                  value: String(row.id),
                  label: text(row.name ?? row.code),
                })),
              ]}
              {...register('shiftDefinitionId')}
            />
            <Select
              label={t('hr.fields.leavePolicy')}
              options={[
                { value: '', label: t('common.none') },
                ...asRows(leavePolicies.data).map((row) => ({
                  value: String(row.id),
                  label: text(row.name),
                })),
              ]}
              {...register('leavePolicyId')}
            />
            <Select
              label={t('hr.fields.holidayCalendar')}
              options={[
                { value: 'organization', label: t('hr.employees.holidayCalendars.organization') },
                { value: 'branch', label: t('hr.employees.holidayCalendars.branch') },
              ]}
              {...register('holidayCalendarKey')}
            />
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.identification')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('hr.fields.employeeCategory')}
              required
              options={[
                { value: 'driver', label: t('hr.employees.categories.driver') },
                { value: 'staff', label: t('hr.employees.categories.staff') },
                ...(showAdminCategoryOption
                  ? [{ value: 'admin', label: t('hr.employees.categories.admin'), disabled: !canAssignAdmin }]
                  : []),
              ]}
              {...register('employeeCategory', {
                required: true,
                onChange: (event) => {
                  if (event.target.value === 'admin') {
                    form.setValue('moduleAccess', [])
                  }
                },
              })}
            />
            <Input
              label={t('hr.fields.name')}
              autoComplete="name"
              required
              error={form.formState.errors.name ? tm(form.formState.errors.name.message) : undefined}
              {...register('name', { required: true })}
            />
            <Input
              label={t('hr.fields.workEmail')}
              type="email"
              autoComplete="email"
              required={emailRequired}
              disabled={Boolean(currentEmployee?.userId) && !canUpdateLogin}
              error={form.formState.errors.workEmail ? t('hr.employees.validation.emailRequired') : undefined}
              {...register('workEmail', {
                required: emailRequired,
                validate: (value) =>
                  !value.trim() ||
                  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ||
                  t('hr.employees.validation.emailRequired'),
              })}
            />
            <Input label={t('hr.fields.nationality')} disabled={sensitiveDisabled} {...register('nationality')} />
            <Input label={t('hr.fields.drivingLicenseNumber')} disabled={sensitiveDisabled} {...register('drivingLicenseNumber')} />
            <Input label={t('hr.fields.personalPhone')} disabled={sensitiveDisabled} {...register('personalPhone')} />
            <div className="sm:col-span-2">
              <Input label={t('hr.fields.address')} disabled={sensitiveDisabled} {...register('address')} />
            </div>
            <Input label={t('hr.fields.emiratesId')} disabled={sensitiveDisabled} {...register('emiratesId')} />
            <Input label={t('hr.fields.emiratesExpiryDate')} type="date" disabled={sensitiveDisabled} {...register('emiratesExpiryDate')} />
            <Input label={t('hr.fields.dateOfBirth')} type="date" disabled={sensitiveDisabled} {...register('dateOfBirth')} />
            <Input label={t('hr.fields.placeOfIssue')} disabled={sensitiveDisabled} {...register('placeOfIssue')} />
            <Input label={t('hr.fields.dateOfIssue')} type="date" disabled={sensitiveDisabled} {...register('dateOfIssue')} />
            <Input label={t('hr.fields.dateOfExpiry')} type="date" disabled={sensitiveDisabled} {...register('dateOfExpiry')} />
            <Input label={t('hr.fields.drivingLicenseExpiryDate')} type="date" disabled={sensitiveDisabled} {...register('drivingLicenseExpiryDate')} />
            <Input label={t('hr.fields.passportNumber')} disabled={sensitiveDisabled} {...register('passportNumber')} />
            <Input label={t('hr.fields.passportExpiryDate')} type="date" disabled={sensitiveDisabled} {...register('passportExpiryDate')} />
            <Input label={t('hr.fields.visaNumber')} disabled={sensitiveDisabled} {...register('visaNumber')} />
            <Input label={t('hr.fields.visaExpiryDate')} type="date" disabled={sensitiveDisabled} {...register('visaExpiryDate')} />
            <Input label={t('hr.fields.bankName')} disabled={sensitiveDisabled} {...register('bankName')} />
            <Input label={t('hr.fields.accountName')} disabled={sensitiveDisabled} {...register('accountName')} />
            <Input label={t('hr.fields.iban')} disabled={sensitiveDisabled} {...register('iban')} />
            <Input label={t('hr.fields.wpsPersonId')} disabled={sensitiveDisabled} {...register('wpsPersonId')} />
            <Input label={t('hr.fields.labourCardNumber')} disabled={sensitiveDisabled} {...register('labourCardNumber')} />
            <Input label={t('hr.fields.labourCardExpiryDate')} type="date" disabled={sensitiveDisabled} {...register('labourCardExpiryDate')} />
            <Input label={t('hr.fields.jobTitle')} {...register('jobTitle')} />
          </div>
          {!canViewSensitive || !canEditSensitive ? (
            <p className="text-muted text-xs">{t('hr.employees.sensitiveNotice')}</p>
          ) : null}
        </section>

        <section className="grid gap-3">
          <div>
            <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.login')}</h3>
            <p className="text-muted mt-1 text-xs">
              {currentEmployee?.userId
                ? t('hr.employees.linkedLoginNotice')
                : isAdminCategory
                  ? t('hr.employees.adminAccountNotice')
                  : t('hr.employees.accountNotice')}
            </p>
          </div>
          {!currentEmployee?.userId ? (
            <p className="text-muted text-xs">
              {canCreateLogin || canLinkLogin
                ? t('hr.employees.createLoginLaterHint')
                : t('hr.employees.noLoginNotice')}
            </p>
          ) : null}
          {showCreateLogin ? (
            <label className="text-ink flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('createLoginAccount')} />
              {t('hr.employees.createLoginAccount')}
            </label>
          ) : null}
          {showCreateLogin && createLoginAccount ? (
            <Input
              label={t('hr.fields.password')}
              type="password"
              autoComplete="new-password"
              required
              hint={form.formState.errors.password ? undefined : t('hr.employees.passwordHint')}
              error={form.formState.errors.password ? t('hr.employees.passwordHint') : undefined}
              {...register('password', {
                required: true,
                validate: (value) =>
                  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/.test(value) ||
                  t('hr.employees.passwordHint'),
              })}
            />
          ) : currentEmployee?.userId && canUpdateLogin ? (
            <Input
              label={t('hr.fields.password')}
              type="password"
              autoComplete="new-password"
              hint={
                form.formState.errors.password
                  ? undefined
                  : t('hr.employees.passwordChangeHint')
              }
              error={form.formState.errors.password ? t('hr.employees.passwordHint') : undefined}
              {...register('password', {
                validate: (value) =>
                  !value ||
                  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/.test(value) ||
                  t('hr.employees.passwordHint'),
              })}
            />
          ) : null}
          {!currentEmployee?.userId && canLinkLogin && !createLoginAccount ? (
            <Select
              label={t('hr.employees.linkExistingAccount')}
              options={[
                { value: '', label: t('hr.employees.selectUserAccount') },
                ...(usersQuery.data?.items ?? []).map((user) => ({
                  value: user.id,
                  label: `${user.name} (${user.email})`,
                })),
              ]}
              {...register('linkUserId')}
            />
          ) : null}
          {!currentEmployee?.userId && canLinkLogin && !createLoginAccount ? (
            <p className="text-muted text-xs">{t('hr.employees.linkExistingAccountHint')}</p>
          ) : null}
        </section>

        <section className="grid gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.modules')}</h3>
              <p className="text-muted mt-1 text-xs">
                {isAdminCategory
                  ? t('hr.employees.modulesAdminHint')
                  : t('hr.employees.modulesHint')}
              </p>
            </div>
            {!isAdminCategory ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() =>
                    form.setValue(
                      'moduleAccess',
                      EMPLOYEE_ACCESS_MODULES.map((module) => module.key),
                      { shouldDirty: true },
                    )
                  }
                >
                  {t('hr.employees.selectAllModules')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSaving || selectedModules.length === 0}
                  onClick={() => form.setValue('moduleAccess', [], { shouldDirty: true })}
                >
                  {t('hr.employees.clearModules')}
                </Button>
              </div>
            ) : null}
          </div>
          {isAdminCategory ? null : (
            <ul className="border-line grid max-h-72 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
              {EMPLOYEE_ACCESS_MODULES.map((module) => {
                const checked = selectedModules.includes(module.key)
                return (
                  <li key={module.key}>
                    <label className="text-ink flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-canvas">
                      <input
                        type="checkbox"
                        className="accent-brand size-4"
                        checked={checked}
                        disabled={isSaving}
                        onChange={(event) => {
                          const next = event.target.checked
                            ? [...selectedModules, module.key]
                            : selectedModules.filter((key) => key !== module.key)
                          form.setValue('moduleAccess', next, { shouldDirty: true })
                        }}
                      />
                      <span>{t(module.labelKey)}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="grid gap-3">
          <div>
            <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.documents')}</h3>
            <p className="text-muted mt-1 text-xs">{t('hr.employees.documents.hint')}</p>
          </div>
          {currentEmployee && canViewDocuments && documentsQuery.error ? (
            <Alert tone="danger">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{tm(normalizeApiError(documentsQuery.error).message)}</span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void documentsQuery.refetch()}
                >
                  {t('common.retry')}
                </Button>
              </div>
            </Alert>
          ) : null}
          {!canManageDocuments ? (
            <p className="text-muted text-sm">{t('hr.employees.documents.permissionNotice')}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {documentSlots.map((slot) => {
                const currentFile = files[slot.key]
                const existing = documentsFor(slot.type)[0]
                return (
                  <div key={slot.key} className="grid min-w-0 gap-2">
                    <span className="text-sm font-medium">
                      {slot.key === 'signature'
                        ? t('hr.fields.signature')
                        : slot.key === 'licenseImage'
                          ? t('hr.fields.licenseImage')
                          : slot.key === 'passportImage'
                            ? t('hr.fields.passportImage')
                            : slot.key === 'emiratesImage'
                              ? t('hr.fields.emiratesImage')
                              : slot.key === 'visaImage'
                                ? t('hr.fields.visaImage')
                                : slot.key === 'labourCardImage'
                                  ? t('hr.fields.labourCardImage')
                                  : t('hr.fields.contractImage')}
                    </span>
                    {currentFile ? (
                      <SelectedImagePreview
                        file={currentFile}
                        removeDisabled={isSaving}
                        onRemove={() =>
                          setFiles((current) => ({ ...current, [slot.key]: undefined }))
                        }
                      />
                    ) : existing && currentEmployee && canViewDocuments ? (
                      <EmployeeDocumentPreview
                        employeeId={currentEmployee.id}
                        document={existing}
                        removeDisabled={isSaving}
                        onRemove={() => void onRemoveExisting(existing)}
                      />
                    ) : null}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="border-line bg-surface w-full rounded-md border p-2 text-sm"
                      disabled={
                        isSaving ||
                        (Boolean(currentEmployee) &&
                          canViewDocuments &&
                          (documentsQuery.isLoading || documentsQuery.isError))
                      }
                      onChange={(event) => {
                        onChooseFile(slot.key, event.currentTarget.files?.[0])
                        event.currentTarget.value = ''
                      }}
                    />
                  </div>
                )
              })}
            </div>
          )}
          {documentError ? <Alert tone="danger">{tm(documentError)}</Alert> : null}
        </section>

        {rootError ? <Alert tone="danger">{tm(rootError)}</Alert> : null}
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            loading={isSaving}
            disabled={
              isSaving ||
              (Boolean(currentEmployee) &&
                canManageDocuments &&
                canViewDocuments &&
                documentsQuery.isLoading)
            }
          >
            {currentEmployee ? t('common.saveChanges') : t('hr.employees.create')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
