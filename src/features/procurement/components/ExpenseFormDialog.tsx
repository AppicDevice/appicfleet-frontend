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
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type {
  ExpenseDetail,
  ExpenseWriteBody,
} from '@/features/procurement/schemas/procurement.schema'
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

type Props = {
  open: boolean
  expense?: ExpenseDetail
  onClose: () => void
  onSubmit: (body: ExpenseWriteBody) => Promise<void>
}

const today = () => new Date().toISOString().slice(0, 10)

function money(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2)
}

function toNumber(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Keep amount as entered; VAT = amount × 5/105; total = amount + VAT unless amount already includes VAT. */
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
  const [expenseDate, setExpenseDate] = useState(today())
  const [expiresOn, setExpiresOn] = useState('')
  const [description, setDescription] = useState('')
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([])
  const [additionalImageFiles, setAdditionalImageFiles] = useState<File[]>([])
  const [savedAttachmentName, setSavedAttachmentName] = useState('')
  const [savedAdditionalImageNames, setSavedAdditionalImageNames] = useState<string[]>([])
  const [expenseByEmployeeId, setExpenseByEmployeeId] = useState('')
  const [emirate, setEmirate] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      setSavedAdditionalImageNames(expense.additionalAttachmentKeys ?? [])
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
    setExpenseDate(today())
    setExpiresOn('')
    setDescription('')
    setAttachmentFiles([])
    setAdditionalImageFiles([])
    setSavedAttachmentName('')
    setSavedAdditionalImageNames([])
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

  const submit = async () => {
    setError('')
    if (!legalEntityId || !branchId || !expenseType.trim() || !amount.trim() || !description.trim()) {
      setError(t('procurement.form.required'))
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
        attachmentKey:
          attachmentFiles[0]?.name || savedAttachmentName || undefined,
        additionalAttachmentKeys: (() => {
          const names =
            additionalImageFiles.length > 0
              ? additionalImageFiles.map((file) => file.name)
              : savedAdditionalImageNames
          return names.length ? names : undefined
        })(),
      })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message || t('procurement.form.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      size="wide"
      onClose={onClose}
      title={isEdit ? t('procurement.expenses.editTitle') : t('procurement.expenses.createTitle')}
      description={t('procurement.expenses.formDescription')}
    >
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
            <div className="grid min-w-0 gap-2">
              <FileField
                label={t('procurement.fields.attachment')}
                accept="image/jpeg,image/png,image/webp,application/pdf"
                files={attachmentFiles}
                onChange={(files) => {
                  setAttachmentFiles(files)
                  if (files.length > 0) setSavedAttachmentName('')
                }}
              />
              {savedAttachmentName && attachmentFiles.length === 0 ? (
                <p className="text-muted text-xs">
                  {t('procurement.fields.savedAttachment', { name: savedAttachmentName })}
                </p>
              ) : null}
            </div>
            <div className="grid min-w-0 gap-2">
              <FileField
                label={t('procurement.fields.additionalImages')}
                accept="image/jpeg,image/png,image/webp"
                multiple
                files={additionalImageFiles}
                onChange={(files) => {
                  setAdditionalImageFiles(files)
                  if (files.length > 0) setSavedAdditionalImageNames([])
                }}
              />
              {savedAdditionalImageNames.length > 0 && additionalImageFiles.length === 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {savedAdditionalImageNames.map((name) => (
                    <li
                      key={name}
                      className="border-line text-muted rounded-md border px-2 py-1 text-xs"
                    >
                      {name}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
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
  )
}
