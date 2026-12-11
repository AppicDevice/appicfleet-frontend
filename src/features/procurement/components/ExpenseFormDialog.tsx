import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useGetEmployeesQuery } from '@/features/hr/api/hrApi'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import {
  useGetExpenseCategoriesQuery,
  useGetVendorsQuery,
} from '@/features/procurement/api/procurementApi'
import { ExpenseOcrDialog } from '@/features/procurement/components/ExpenseOcrDialog'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type {
  ExpenseDetail,
  ExpenseWriteBody,
} from '@/features/procurement/schemas/procurement.schema'
import {
  matchVehicleIdByPlate,
  type ExpenseOcrApplyResult,
  type ExpenseOcrField,
} from '@/features/procurement/utils/expenseOcrApply'
import { CatalogCombobox } from '@/features/vehicles/components/CatalogCombobox'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import {
  Check,
  FieldGrid,
  FileField,
  Section,
  SummaryRow,
} from '@/features/contracts/components/ContractFormFields'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { isTodayOrFutureDate, todayDateInput } from '@/utils/dates'

type Props = {
  open: boolean
  expense?: ExpenseDetail
  onClose: () => void
  onSubmit: (body: ExpenseWriteBody) => Promise<void>
}

function money(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2)
}

function toNumber(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'))
    reader.readAsDataURL(file)
  })
}

/** Keep amount as entered; VAT = amount × 5/105 everywhere; total = amount + VAT unless amount already includes VAT. */
function computeVat(amountValue: string, addVat: boolean, amountContainsVat: boolean) {
  const amount = toNumber(amountValue)
  if (!addVat) return { vat: 0, total: amount, amountWithVat: amount }
  const vat = amount * (5 / 105)
  if (amountContainsVat) return { vat, total: amount, amountWithVat: amount }
  return { vat, total: amount + vat, amountWithVat: amount + vat }
}

const EMIRATE_OPTIONS = [
  ['', 'none'],
  ['Abu Dhabi', 'abuDhabi'],
  ['Ajman', 'ajman'],
  ['Dubai', 'dubai'],
  ['Fujairah', 'fujairah'],
  ['Ras Al Khaimah', 'rasAlKhaimah'],
  ['Sharjah', 'sharjah'],
  ['Umm Al Quwain', 'ummAlQuwain'],
] as const

export function ExpenseFormDialog({ open, expense, onClose, onSubmit }: Props) {
  const { t } = useTranslation()
  const options = useProcurementOptions()
  const organizations = useOrganizationOptions()
  const legalEntities = useLegalEntityOptions()
  const branches = useBranchOptions()
  const isEdit = Boolean(expense)

  const vehiclesQuery = useGetVehiclesQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE },
    { skip: !open },
  )
  const categoriesQuery = useGetExpenseCategoriesQuery(undefined, { skip: !open })
  const vendorsQuery = useGetVendorsQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' },
    { skip: !open },
  )
  const employeesQuery = useGetEmployeesQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' },
    { skip: !open },
  )

  const [organizationId, setOrganizationId] = useState('')
  const [legalEntityId, setLegalEntityId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [expenseType, setExpenseType] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [amount, setAmount] = useState('')
  const [addVat, setAddVat] = useState(true)
  const [amountContainsVat, setAmountContainsVat] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState('pending')
  const [paymentType, setPaymentType] = useState('cash')
  const [addToVehiclePnL, setAddToVehiclePnL] = useState(false)
  const [expenseDate, setExpenseDate] = useState(() => todayDateInput())
  const [expiresOn, setExpiresOn] = useState('')
  const [description, setDescription] = useState('')
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([])
  const [additionalImageFiles, setAdditionalImageFiles] = useState<File[]>([])
  const [savedAttachmentName, setSavedAttachmentName] = useState('')
  const [savedAttachmentDataUrl, setSavedAttachmentDataUrl] = useState('')
  const [savedAdditionalImages, setSavedAdditionalImages] = useState<
    Array<{ name: string; url: string }>
  >([])
  const [expenseByEmployeeId, setExpenseByEmployeeId] = useState('')
  const [emirate, setEmirate] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ocrOpen, setOcrOpen] = useState(false)
  const sessionKeyRef = useRef('')

  // Reset only when the dialog opens / switches record — never when option lists refresh,
  // or typed values get wiped on every RTK query update.
  useEffect(() => {
    if (!open) {
      sessionKeyRef.current = ''
      return
    }
    const sessionKey = expense?.id ?? 'create'
    if (sessionKeyRef.current === sessionKey) return
    sessionKeyRef.current = sessionKey

    if (expense) {
      setOrganizationId(expense.organizationId)
      setLegalEntityId(expense.legalEntityId)
      setBranchId(expense.branchId)
      setReceiptNumber(expense.receiptNumber ?? '')
      setExpenseType(expense.categoryName || expense.categoryCode || '')
      setVehicleId(expense.vehicleId ?? '')
      setAmount(expense.amount)
      setAddVat(expense.addVat ?? Number(expense.taxAmount) > 0)
      setAmountContainsVat(expense.amountContainsVat ?? false)
      setPaymentStatus(expense.paymentStatus ?? 'pending')
      setPaymentType(expense.paymentType ?? 'cash')
      setAddToVehiclePnL(expense.addToVehiclePnL ?? false)
      setExpenseDate(expense.expenseDate.slice(0, 10))
      setExpiresOn(expense.expiresOn ? expense.expiresOn.slice(0, 10) : '')
      setDescription(expense.description)
      setAttachmentFiles([])
      setAdditionalImageFiles([])
      setSavedAttachmentName(expense.attachmentKey ?? '')
      setSavedAttachmentDataUrl(expense.attachmentDataUrl ?? '')
      {
        const names = expense.additionalAttachmentKeys ?? []
        const urls = expense.additionalAttachmentDataUrls ?? []
        setSavedAdditionalImages(
          names.map((name, index) => ({ name, url: urls[index] ?? '' })),
        )
      }
      setExpenseByEmployeeId(expense.expenseByEmployeeId ?? '')
      setEmirate(expense.emirate ?? '')
      setVendorId(expense.vendorId ?? '')
      setError('')
      return
    }

    setOrganizationId('')
    setLegalEntityId('')
    setBranchId('')
    setReceiptNumber('')
    setExpenseType('')
    setVehicleId('')
    setAmount('')
    setAddVat(true)
    setAmountContainsVat(false)
    setPaymentStatus('pending')
    setPaymentType('cash')
    setAddToVehiclePnL(false)
    setExpenseDate(todayDateInput())
    setExpiresOn('')
    setDescription('')
    setAttachmentFiles([])
    setAdditionalImageFiles([])
    setSavedAttachmentName('')
    setSavedAttachmentDataUrl('')
    setSavedAdditionalImages([])
    setExpenseByEmployeeId('')
    setEmirate('')
    setVendorId('')
    setError('')
  }, [open, expense])

  // Fill required scope defaults once options arrive, without clearing user input.
  useEffect(() => {
    if (!open || expense) return
    setOrganizationId((current) => current || organizations.options[0]?.value || '')
    setLegalEntityId((current) => current || legalEntities.options[0]?.value || '')
    setBranchId((current) => current || branches.items[0]?.id || '')
  }, [open, expense, organizations.options, legalEntities.options, branches.items])

  const categoryNames = useMemo(
    () => (categoriesQuery.data ?? []).map((item) => item.name || item.code),
    [categoriesQuery.data],
  )

  const vehicleOptions = [
    { value: '', label: t('common.none') },
    ...(vehiclesQuery.data?.items ?? []).map((item) => ({
      value: item.id,
      label: `${item.plateNumber}${item.make || item.model ? ` — ${`${item.make} ${item.model}`.trim()}` : ''}`,
    })),
  ]

  const vendorOptions = [
    { value: '', label: t('common.none') },
    ...(vendorsQuery.data?.items ?? []).map((item) => ({
      value: item.id,
      label: `${item.name}${item.vendorCode ? ` (${item.vendorCode})` : ''}`,
    })),
  ]

  const employeeLabel = (item: {
    firstName: string
    middleName?: string | null
    lastName: string
    preferredName?: string | null
    employeeNumber: string
  }) => {
    const name =
      item.preferredName?.trim() ||
      [item.firstName, item.middleName, item.lastName].filter(Boolean).join(' ').trim()
    return name ? `${name} (${item.employeeNumber})` : item.employeeNumber
  }

  const employeeOptions = [
    { value: '', label: t('common.none') },
    ...(employeesQuery.data?.items ?? []).map((item) => ({
      value: item.id,
      label: employeeLabel(item),
    })),
  ]

  const emirateOptions = EMIRATE_OPTIONS.map(([value, key]) => ({
    value,
    label:
      key === 'none'
        ? t('common.none')
        : t(`contracts.form.emirates.${key}` as MessageKey),
  }))

  const pricing = computeVat(amount, addVat, amountContainsVat)
  const selectedEmployee = (employeesQuery.data?.items ?? []).find(
    (item) => item.id === expenseByEmployeeId,
  )
  const selectedEmployeeName = selectedEmployee
    ? employeeLabel(selectedEmployee)
    : undefined

  const expiryMin = todayDateInput()

  const applyOcrResult = (
    result: ExpenseOcrApplyResult & { imageFile: File; fields: ExpenseOcrField[] },
  ) => {
    if (result.categoryName) setExpenseType(result.categoryName)
    if (result.receiptNumber) setReceiptNumber(result.receiptNumber)
    if (result.amount) setAmount(result.amount)
    // Ignore absurd OCR dates (e.g. year 6264) so the form keeps a valid date.
    if (
      result.expenseDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(result.expenseDate) &&
      Number(result.expenseDate.slice(0, 4)) >= 1990 &&
      Number(result.expenseDate.slice(0, 4)) <= 2100
    ) {
      setExpenseDate(result.expenseDate)
    }
    // Parking ticket expiry is often already past when the expense is recorded.
    if (result.expiresOn && isTodayOrFutureDate(result.expiresOn)) {
      setExpiresOn(result.expiresOn)
    }
    if (result.description) setDescription(result.description)
    if (result.emirate) setEmirate(result.emirate)
    if (result.addVat != null) setAddVat(result.addVat)
    if (result.amountContainsVat != null) setAmountContainsVat(result.amountContainsVat)
    if (result.paymentType) setPaymentType(result.paymentType)
    if (result.paymentStatus) setPaymentStatus(result.paymentStatus)

    const matchedVehicleId = matchVehicleIdByPlate(
      result.plateNumber,
      vehiclesQuery.data?.items ?? [],
      result.plateMatchCandidates ?? [],
    )
    if (matchedVehicleId) {
      setVehicleId(matchedVehicleId)
      setAddToVehiclePnL(true)
    }

    if (result.vendorName) {
      const vendorMatch = (vendorsQuery.data?.items ?? []).find((item) =>
        item.name.toLowerCase().includes(result.vendorName!.toLowerCase().slice(0, 6)),
      )
      if (vendorMatch) setVendorId(vendorMatch.id)
    }

    setAttachmentFiles([result.imageFile])
    setSavedAttachmentName('')
    setSavedAttachmentDataUrl('')
    setError('')
  }

  const submit = async () => {
    setError('')
    if (!legalEntityId || !branchId || !expenseType.trim() || !amount.trim() || !description.trim()) {
      setError(t('procurement.form.required'))
      return
    }
    if (expiresOn && !isTodayOrFutureDate(expiresOn)) {
      setError(t('procurement.form.expiryMustBeFuture'))
      return
    }
    setBusy(true)
    try {
      const categoryCode = expenseType
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40)
      await onSubmit({
        organizationId: organizationId || undefined,
        legalEntityId,
        branchId,
        categoryCode: categoryCode || 'OTHER',
        categoryName: expenseType.trim(),
        receiptNumber: receiptNumber.trim() || undefined,
        vendorId: vendorId || undefined,
        vehicleId: vehicleId || undefined,
        expenseByEmployeeId: expenseByEmployeeId || undefined,
        expenseByName: selectedEmployeeName,
        expenseDate: new Date(`${expenseDate}T00:00:00.000Z`).toISOString(),
        expiresOn: expiresOn
          ? new Date(`${expiresOn}T00:00:00.000Z`).toISOString()
          : undefined,
        description: description.trim(),
        amount: money(toNumber(amount)),
        taxRatePercent: addVat ? '5.00' : '0.00',
        addVat,
        amountContainsVat,
        addToVehiclePnL,
        paymentStatus,
        paymentType,
        emirate: emirate || undefined,
        ...(await (async () => {
          let attachmentKey = savedAttachmentName || undefined
          let attachmentDataUrl = savedAttachmentDataUrl || undefined
          if (attachmentFiles[0]) {
            attachmentKey = attachmentFiles[0].name
            attachmentDataUrl = await fileToDataUrl(attachmentFiles[0])
          }

          const additionalNames = [
            ...savedAdditionalImages.map((item) => item.name),
            ...additionalImageFiles.map((file) => file.name),
          ]
          const additionalUrls = [
            ...savedAdditionalImages.map((item) => item.url),
            ...(await Promise.all(additionalImageFiles.map((file) => fileToDataUrl(file)))),
          ]

          return {
            attachmentKey: attachmentKey ?? '',
            attachmentDataUrl: attachmentDataUrl ?? '',
            additionalAttachmentKeys: additionalNames,
            additionalAttachmentDataUrls: additionalUrls,
          }
        })()),
      })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message || t('procurement.form.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <Modal
      open={open}
      size="wide"
      onClose={onClose}
      title={isEdit ? t('procurement.expenses.editTitle') : t('procurement.expenses.createTitle')}
      description={t('procurement.expenses.formDescription')}
    >
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => setOcrOpen(true)}>
          {t('procurement.ocr.scanExpense')}
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Section title={t('procurement.expenses.sections.details')} wide>
          <FieldGrid>
            {organizations.required ? (
              <Select
                label={t('procurement.fields.organization')}
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
                options={[
                  { value: '', label: t('common.none') },
                  ...organizations.options,
                ]}
              />
            ) : null}
            <Select
              label={t('procurement.fields.legalEntity')}
              value={legalEntityId}
              onChange={(event) => setLegalEntityId(event.target.value)}
              options={[
                { value: '', label: t('common.none') },
                ...legalEntities.options,
              ]}
            />
            <Select
              label={t('procurement.fields.branch')}
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              options={[
                { value: '', label: t('common.none') },
                ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
            <Input
              label={t('procurement.fields.receiptNumber')}
              value={receiptNumber}
              onChange={(event) => setReceiptNumber(event.target.value)}
              dir="ltr"
            />
            <CatalogCombobox
              label={t('procurement.fields.expenseType')}
              value={expenseType}
              options={categoryNames}
              required
              placeholder={t('procurement.fields.expenseTypePlaceholder')}
              // hint={t('procurement.fields.expenseTypeHint')}
              onChange={setExpenseType}
            />
            <Select
              label={t('procurement.fields.vehicle')}
              value={vehicleId}
              onChange={(event) => setVehicleId(event.target.value)}
              options={vehicleOptions}
            />
            <Input
              label={t('procurement.fields.amount')}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              numeric="decimal"
              dir="ltr"
              required
            />
            <div className="grid gap-2 sm:col-span-2 xl:col-span-1">
              <Check
                label={t('procurement.fields.addVat')}
                checked={addVat}
                onChange={(value) => {
                  setAddVat(value)
                  if (!value) setAmountContainsVat(false)
                }}
              />
              {addVat ? (
                <Check
                  label={t('procurement.fields.amountContainsVat')}
                  checked={amountContainsVat}
                  onChange={setAmountContainsVat}
                />
              ) : null}
            </div>
            <Input
              label={t('procurement.fields.amountWithVat')}
              value={money(pricing.amountWithVat)}
              readOnly
              dir="ltr"
            />
            <Input
              label={t('procurement.fields.vat')}
              value={money(pricing.vat)}
              readOnly
              dir="ltr"
            />
            <Select
              label={t('procurement.fields.paymentStatus')}
              value={paymentStatus}
              onChange={(event) => setPaymentStatus(event.target.value)}
              options={options.expensePaymentStatusOptions}
            />
            <Select
              label={t('procurement.fields.paymentType')}
              value={paymentType}
              onChange={(event) => setPaymentType(event.target.value)}
              options={options.expensePaymentTypeOptions}
            />
            <Check
              label={t('procurement.fields.addToVehiclePnL')}
              checked={addToVehiclePnL}
              onChange={setAddToVehiclePnL}
            />
            <Input
              label={t('procurement.fields.expenseDate')}
              type="date"
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
              dir="ltr"
              required
            />
            <Input
              label={t('procurement.fields.expiryDate')}
              type="date"
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
              min={expiryMin}
              dir="ltr"
            />
            <div className="sm:col-span-2 xl:col-span-3">
              <Textarea
                label={t('procurement.fields.description')}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                required
              />
            </div>
            <FileField
              label={t('procurement.fields.attachment')}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              files={attachmentFiles}
              onChange={(files) => {
                setAttachmentFiles(files)
                if (files.length > 0) {
                  setSavedAttachmentName('')
                  setSavedAttachmentDataUrl('')
                }
              }}
              existingPreviews={
                savedAttachmentName
                  ? [{ name: savedAttachmentName, url: savedAttachmentDataUrl || undefined }]
                  : undefined
              }
              onRemoveExisting={() => {
                setSavedAttachmentName('')
                setSavedAttachmentDataUrl('')
              }}
            />
            <FileField
              label={t('procurement.fields.additionalImages')}
              accept="image/jpeg,image/png,image/webp"
              multiple
              files={additionalImageFiles}
              onChange={setAdditionalImageFiles}
              existingPreviews={savedAdditionalImages.map((item) => ({
                name: item.name,
                url: item.url || undefined,
              }))}
              onRemoveExisting={(index) => {
                setSavedAdditionalImages((current) => current.filter((_, i) => i !== index))
              }}
            />
            <Select
              label={t('procurement.fields.expenseBy')}
              value={expenseByEmployeeId}
              onChange={(event) => setExpenseByEmployeeId(event.target.value)}
              options={employeeOptions}
            />
            <Select
              label={t('procurement.fields.emirate')}
              value={emirate}
              onChange={(event) => setEmirate(event.target.value)}
              options={emirateOptions}
            />
            <Select
              label={t('procurement.fields.supplier')}
              value={vendorId}
              onChange={(event) => setVendorId(event.target.value)}
              options={vendorOptions}
            />
          </FieldGrid>
        </Section>

        <Section title={t('procurement.expenses.sections.summary')}>
          <div className="grid gap-2">
            <SummaryRow label={t('procurement.fields.amount')} value={money(toNumber(amount))} />
            <SummaryRow label={t('procurement.fields.vat')} value={money(pricing.vat)} />
            <SummaryRow
              label={t('procurement.fields.amountWithVat')}
              value={money(pricing.total)}
              strong
            />
          </div>
        </Section>
      </div>

      {error ? (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <ModalActions>
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="button" onClick={() => void submit()} disabled={busy} loading={busy}>
          {t('common.save')}
        </Button>
      </ModalActions>
    </Modal>

    <ExpenseOcrDialog
      open={ocrOpen}
      onClose={() => setOcrOpen(false)}
      onApply={applyOcrResult}
    />
    </>
  )
}
