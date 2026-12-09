import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { CloseIcon } from '@/components/ui/icons'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import {
  useArchiveEmployeeDocumentMutation,
  useCreateEmployeeMutation,
  useGetEmployeeDocumentsQuery,
  usePreviewEmployeeDocumentMutation,
  useUpdateEmployeeMutation,
  useUploadEmployeeDocumentMutation,
} from '@/features/hr/api/hrApi'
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
  jobTitle: string
  password: string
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
    jobTitle: visibleText(employee?.jobTitle),
    password: '',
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
  onSaved?: () => void
}) {
  const { t, tm } = useTranslation()
  const { can, accessAllOrganizations } = usePermissions()
  const canAssignAdmin = accessAllOrganizations
  const legalEntities = useLegalEntityOptions()
  const branches = useBranchOptions()
  const [createEmployee, createState] = useCreateEmployeeMutation()
  const [updateEmployee, updateState] = useUpdateEmployeeMutation()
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
  const currentEmployee = employee ?? savedEmployee
  const isAdminCategory = selectedCategory === 'admin'
  const grantableModules = useMemo(
    () =>
      EMPLOYEE_ACCESS_MODULES.filter((module) =>
        module.permissionKeys.every((permission) => can(permission)),
      ),
    [can],
  )
  const grantableKeys = useMemo(
    () => new Set(grantableModules.map((module) => module.key)),
    [grantableModules],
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

  const fieldClass = 'border-line bg-surface text-ink w-full rounded-md border px-3 py-2 text-sm'
  const isSaving =
    createState.isLoading ||
    updateState.isLoading ||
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
    if (isCreating && (!values.workEmail.trim() || values.password.length < 8)) {
      setRootError(t('hr.employees.validation.loginRequired'))
      return
    }
    if (values.employeeCategory === 'admin' && !canAssignAdmin) {
      setRootError(t('hr.employees.adminAccountNotice'))
      return
    }
    if (currentEmployee?.userId && !values.workEmail.trim()) {
      form.setError('workEmail', { message: t('hr.employees.validation.emailRequired') })
      return
    }
    const preservedModules = (currentEmployee?.moduleAccess ?? []).filter(
      (key): key is EmployeeAccessModuleKey =>
        !grantableKeys.has(key as EmployeeAccessModuleKey) &&
        EMPLOYEE_ACCESS_MODULES.some((module) => module.key === key),
    )
    const moduleAccess =
      values.employeeCategory === 'admin'
        ? []
        : [
            ...preservedModules,
            ...values.moduleAccess.filter((key) => grantableKeys.has(key)),
          ]
    try {
      let saved = currentEmployee
      if (!saved) {
        saved = await createEmployee({
          legalEntityId: values.legalEntityId,
          branchId: values.branchId,
          firstName: name.firstName,
          lastName: name.lastName,
          workEmail: values.workEmail.trim(),
          employeeCategory: values.employeeCategory,
          createLoginAccount: true,
          password: values.password,
          moduleAccess,
          employmentType: 'full_time',
          jobTitle: values.jobTitle.trim() || undefined,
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
                dateOfExpiry: dateInstant(values.dateOfExpiry),
              }
            : {}),
        }).unwrap()
        setSavedEmployee(saved)
      } else {
        await updateEmployee({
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
            ...(values.password ? { password: values.password } : {}),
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
                  dateOfExpiry: dateInstant(values.dateOfExpiry) ?? null,
                }
              : {}),
          },
        }).unwrap()
      }

      for (const slot of documentSlots) {
        const file = files[slot.key]?.file
        let uploaded = uploadedSlots.has(slot.key)
        if (file && !uploaded && canManageDocuments) {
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
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.legalEntity')}</span>
              <select
                className={fieldClass}
                disabled={Boolean(currentEmployee)}
                {...legalEntityField}
                onChange={(event) => {
                  void legalEntityField.onChange(event)
                  form.setValue('branchId', '')
                }}
              >
                <option value="">{t('common.none')}</option>
                {legalEntities.options.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {form.formState.errors.legalEntityId ? (
                <span className="text-danger text-xs">{t('validation.selectRequired')}</span>
              ) : null}
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.branch')}</span>
              <select
                className={fieldClass}
                disabled={Boolean(currentEmployee)}
                {...register('branchId', { required: !currentEmployee })}
              >
                <option value="">{t('common.none')}</option>
                {branches.items
                  .filter(
                    (branch) =>
                      !selectedLegalEntityId || branch.legalEntityId === selectedLegalEntityId,
                  )
                  .map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
              </select>
              {form.formState.errors.branchId ? (
                <span className="text-danger text-xs">{t('validation.selectRequired')}</span>
              ) : null}
            </label>
          </div>
        </section>

        <section className="grid gap-3">
          <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.identification')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.employeeCategory')}</span>
              <select
                className={fieldClass}
                {...register('employeeCategory', {
                  required: true,
                  onChange: (event) => {
                    if (event.target.value === 'admin') {
                      form.setValue('moduleAccess', [])
                    }
                  },
                })}
              >
                <option value="driver">{t('hr.employees.categories.driver')}</option>
                <option value="staff">{t('hr.employees.categories.staff')}</option>
                {showAdminCategoryOption ? (
                  <option value="admin" disabled={!canAssignAdmin}>
                    {t('hr.employees.categories.admin')}
                  </option>
                ) : null}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.name')} <span className="text-danger">*</span></span>
              <input
                className={fieldClass}
                autoComplete="name"
                {...register('name', { required: true })}
              />
              {form.formState.errors.name ? (
                <span className="text-danger text-xs">{tm(form.formState.errors.name.message)}</span>
              ) : null}
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.workEmail')} <span className="text-danger">*</span></span>
              <input
                type="email"
                className={fieldClass}
                autoComplete="email"
                disabled={Boolean(currentEmployee?.userId) && !canUpdateLogin}
                {...register('workEmail', {
                  required: !currentEmployee || Boolean(currentEmployee.userId),
                  pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                })}
              />
              {form.formState.errors.workEmail ? (
                <span className="text-danger text-xs">{t('hr.employees.validation.emailRequired')}</span>
              ) : null}
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.nationality')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('nationality')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.drivingLicenseNumber')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('drivingLicenseNumber')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.personalPhone')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('personalPhone')} />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              <span className="font-medium">{t('hr.fields.address')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('address')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.emiratesId')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('emiratesId')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.emiratesExpiryDate')}</span>
              <input type="date" className={fieldClass} disabled={sensitiveDisabled} {...register('emiratesExpiryDate')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.dateOfBirth')}</span>
              <input type="date" className={fieldClass} disabled={sensitiveDisabled} {...register('dateOfBirth')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.placeOfIssue')}</span>
              <input className={fieldClass} disabled={sensitiveDisabled} {...register('placeOfIssue')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.dateOfIssue')}</span>
              <input type="date" className={fieldClass} disabled={sensitiveDisabled} {...register('dateOfIssue')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.dateOfExpiry')}</span>
              <input type="date" className={fieldClass} disabled={sensitiveDisabled} {...register('dateOfExpiry')} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.jobTitle')}</span>
              <input className={fieldClass} {...register('jobTitle')} />
            </label>
          </div>
          {!canViewSensitive || !canEditSensitive ? (
            <p className="text-muted text-xs">{t('hr.employees.sensitiveNotice')}</p>
          ) : null}
        </section>

        {!currentEmployee ? (
          <section className="grid gap-3">
            <div>
              <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.login')}</h3>
              <p className="text-muted mt-1 text-xs">
                {isAdminCategory
                  ? t('hr.employees.adminAccountNotice')
                  : t('hr.employees.accountNotice')}
              </p>
            </div>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.password')} <span className="text-danger">*</span></span>
              <input
                type="password"
                autoComplete="new-password"
                className={fieldClass}
                {...register('password', {
                  required: true,
                  minLength: 10,
                  maxLength: 128,
                  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/,
                })}
              />
              <span className="text-muted text-xs">{t('hr.employees.passwordHint')}</span>
              {form.formState.errors.password ? (
                <span className="text-danger text-xs">{t('hr.employees.passwordHint')}</span>
              ) : null}
            </label>
          </section>
        ) : currentEmployee.userId && canUpdateLogin ? (
          <section className="grid gap-3">
            <div>
              <h3 className="text-ink text-sm font-semibold">{t('hr.employees.sections.login')}</h3>
              <p className="text-muted mt-1 text-xs">{t('hr.employees.passwordChangeHint')}</p>
            </div>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('hr.fields.password')}</span>
              <input
                type="password"
                autoComplete="new-password"
                className={fieldClass}
                {...register('password', {
                  minLength: 10,
                  maxLength: 128,
                  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/,
                })}
              />
              {form.formState.errors.password ? (
                <span className="text-danger text-xs">{t('hr.employees.passwordHint')}</span>
              ) : currentEmployee.userId ? (
                <p className="text-muted text-sm">{t('hr.employees.loginPermissionNotice')}</p>
              ) : null}
            </label>
          </section>
        ) : null}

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
            {!isAdminCategory && grantableModules.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() =>
                    form.setValue(
                      'moduleAccess',
                      grantableModules.map((module) => module.key),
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
          {isAdminCategory ? null : grantableModules.length === 0 && selectedModules.length === 0 ? (
            <p className="text-muted text-sm">{t('hr.employees.modulesEmpty')}</p>
          ) : (
            <ul className="border-line grid max-h-56 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
              {EMPLOYEE_ACCESS_MODULES.filter(
                (module) =>
                  grantableKeys.has(module.key) || selectedModules.includes(module.key),
              ).map((module) => {
                const checked = selectedModules.includes(module.key)
                const canToggle = grantableKeys.has(module.key)
                return (
                  <li key={module.key}>
                    <label className="text-ink flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-canvas">
                      <input
                        type="checkbox"
                        className="accent-brand size-4"
                        checked={checked}
                        disabled={isSaving || !canToggle}
                        onChange={(event) => {
                          if (!canToggle) return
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
                          : t('hr.fields.passportImage')}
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
