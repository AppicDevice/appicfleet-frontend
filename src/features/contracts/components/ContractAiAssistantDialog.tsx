import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { SparklesIcon } from '@/components/ui/icons'
import {
  useContractAiAssistantCreateMutation,
  useContractAiAssistantTurnMutation,
  useGetContractAiAssistantStatusQuery,
} from '@/features/contracts/api/contractsApi'
import { ContractDocumentOcrDialog } from '@/features/contracts/components/ContractDocumentOcrDialog'
import type { ContractAiAssistantDraft } from '@/features/contracts/schemas/contractAiAssistant.schema'
import type { ContractOcrField } from '@/features/contracts/utils/contractOcrApply'
import {
  computeContractTotals,
  money,
  periodUnits,
  toNumber,
  type RentalPeriod,
} from '@/features/contracts/utils/contractPricing'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import type { MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { cn } from '@/utils/cn'

const MS_PER_DAY = 86_400_000
const CURRENCY = 'AED'

function vatFlags(mode: ContractAiAssistantDraft['vatMode']): {
  addVat: boolean
  amountContainsVat: boolean
} {
  if (mode === 'add') return { addVat: true, amountContainsVat: false }
  if (mode === 'included') return { addVat: true, amountContainsVat: true }
  return { addVat: false, amountContainsVat: false }
}

function draftPricingPreview(draft: ContractAiAssistantDraft) {
  const rate = toNumber(draft.dailyRate ?? '')
  const startMs = draft.startsAt ? Date.parse(draft.startsAt) : Number.NaN
  const endMs = draft.endsAt ? Date.parse(draft.endsAt) : Number.NaN
  if (!(rate > 0) || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null
  }
  const days = Math.max(1, Math.ceil((endMs - startMs) / MS_PER_DAY))
  const period = (draft.rentalPeriod ?? 'daily') as RentalPeriod
  const units = periodUnits(days, period)
  const flags = vatFlags(draft.vatMode)
  const extrasTotal = (draft.selectedAddons ?? []).reduce((sum, row) => {
    const qty = Math.max(1, toNumber(row.qty ?? '') || 1)
    return sum + toNumber(row.fee ?? '') * qty
  }, 0)
  const pricing = computeContractTotals({
    rate,
    units,
    amountOverride: '',
    extrasTotal,
    addVat: flags.addVat,
    amountContainsVat: flags.amountContainsVat,
  })
  return {
    days,
    units,
    period,
    baseRental: pricing.baseRental,
    rentalAmount: pricing.rentalAmount,
    net: pricing.net,
    vat: pricing.vat,
    extrasTotal,
    amountContainsVat: flags.amountContainsVat,
    grandTotal: pricing.total,
  }
}

type ChatRow = {
  id: string
  role: 'user' | 'assistant'
  content: string
}

type Props = {
  open: boolean
  onClose: () => void
  onCreated: (contractId: string) => void
}

const emptyDraft: ContractAiAssistantDraft = {}

const CONTRACT_TYPES = [
  'b2c',
  'b2b',
  'lpo',
  'borrow',
  'old_contract',
  'draft_b2c',
  'draft_b2b',
  'non_revenue',
] as const

const RENTAL_PERIODS = ['daily', 'weekly', 'monthly'] as const

const EMIRATES = [
  'Abu Dhabi',
  'Ajman',
  'Dubai',
  'Fujairah',
  'Ras Al Khaimah',
  'Sharjah',
  'Umm Al Quwain',
] as const

const VAT_MODES = ['none', 'add', 'included'] as const

const EMIRATE_I18N: Record<(typeof EMIRATES)[number], MessageKey> = {
  'Abu Dhabi': 'contracts.form.emirates.abuDhabi',
  Ajman: 'contracts.form.emirates.ajman',
  Dubai: 'contracts.form.emirates.dubai',
  Fujairah: 'contracts.form.emirates.fujairah',
  'Ras Al Khaimah': 'contracts.form.emirates.rasAlKhaimah',
  Sharjah: 'contracts.form.emirates.sharjah',
  'Umm Al Quwain': 'contracts.form.emirates.ummAlQuwain',
}

function ocrFieldMap(fields: readonly ContractOcrField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    if (field.value.trim()) map[field.key] = field.value.trim()
  }
  return map
}

function computeMissing(draft: ContractAiAssistantDraft): string[] {
  const missing: string[] = []
  if (!draft.type) missing.push('type')
  if (!draft.emirate?.trim()) missing.push('emirate')
  const hasCustomer =
    Boolean(draft.customerId) || (Boolean(draft.customerName) && Boolean(draft.customerPhone))
  if (!hasCustomer) missing.push('customer')
  if (draft.createNewVehicle) {
    if (!draft.vehiclePlate?.trim() || !draft.vehicleMake?.trim() || !draft.vehicleModel?.trim()) {
      missing.push('vehicle')
    }
  } else if (!draft.vehicleId) {
    missing.push('vehicle')
  }
  if (!draft.startsAt) missing.push('startsAt')
  if (!draft.endsAt) missing.push('endsAt')
  if (!draft.rentalPeriod) missing.push('rentalPeriod')
  if (!draft.dailyRate?.trim()) missing.push('rate')
  if (!draft.vatMode) missing.push('vat')
  if (draft.wantAddons === undefined || !draft.addonsConfirmed) missing.push('addons')
  return missing
}

function nextMissingPrompt(missing: string[], t: (key: MessageKey) => string): string {
  const first = missing[0]
  if (first === 'type') return t('contracts.aiAssistant.next.type')
  if (first === 'emirate') return t('contracts.aiAssistant.next.emirate')
  if (first === 'customer') return t('contracts.aiAssistant.next.customer')
  if (first === 'vehicle') return t('contracts.aiAssistant.next.vehicle')
  if (first === 'startsAt') return t('contracts.aiAssistant.next.start')
  if (first === 'endsAt') return t('contracts.aiAssistant.next.end')
  if (first === 'rentalPeriod') return t('contracts.aiAssistant.next.rentalPeriod')
  if (first === 'rate') return t('contracts.aiAssistant.next.rate')
  if (first === 'vat') return t('contracts.aiAssistant.next.vat')
  if (first === 'addons') return t('contracts.aiAssistant.next.addons')
  return t('contracts.aiAssistant.next.generic')
}

function ChoiceChip({
  label,
  selected,
  disabled,
  onClick,
}: {
  label: string
  selected?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded-xl border px-2.5 py-1.5 text-start text-xs transition-colors',
        selected
          ? 'border-brand bg-brand/10 text-ink'
          : 'border-line bg-surface text-ink hover:border-brand/40 hover:bg-brand/5',
        disabled && 'opacity-60',
      )}
    >
      {label}
    </button>
  )
}

export function ContractAiAssistantDialog({ open, onClose, onCreated }: Props) {
  const { t, locale, tm } = useTranslation()
  const organizationScope = useOrganizationScope()
  const statusQuery = useGetContractAiAssistantStatusQuery(undefined, { skip: !open })
  const [turn, turnState] = useContractAiAssistantTurnMutation()
  const [createContract, createState] = useContractAiAssistantCreateMutation()
  const [messages, setMessages] = useState<ChatRow[]>([])
  const [draft, setDraft] = useState<ContractAiAssistantDraft>(emptyDraft)
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [readyToCreate, setReadyToCreate] = useState(false)
  const [suggestions, setSuggestions] = useState<{
    customers: Array<{ id: string; label: string }>
    vehicles: Array<{ id: string; label: string }>
    addons: Array<{ id: string; label: string; fee?: string; category?: string }>
  }>({ customers: [], vehicles: [], addons: [] })
  const [input, setInput] = useState('')
  const [error, setError] = useState<string>()
  const [ocrOpen, setOcrOpen] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      setOcrOpen(false)
      return
    }
    if (wasOpenRef.current) return
    wasOpenRef.current = true
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: t('contracts.aiAssistant.welcome'),
      },
    ])
    setDraft(emptyDraft)
    setMissingFields(['type'])
    setReadyToCreate(false)
    // type is first; emirate follows once type is chosen
    setSuggestions({ customers: [], vehicles: [], addons: [] })
    setInput('')
    setError(undefined)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80)
    return () => window.clearTimeout(timer)
  }, [open, t])

  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [messages, turnState.isLoading, createState.isLoading, missingFields, suggestions])

  const openaiReady = statusQuery.data?.configured === true
  const statusPending = statusQuery.isLoading && statusQuery.data === undefined
  const busy = turnState.isLoading || createState.isLoading
  const nextMissing = missingFields[0]
  const selectedAddonCodes = useMemo(
    () => new Set((draft.selectedAddons ?? []).map((row) => row.code.toUpperCase())),
    [draft.selectedAddons],
  )

  const draftRows = useMemo(
    () =>
      [
        draft.type
          ? {
              label: t('contracts.aiAssistant.fields.type'),
              value: t(`contracts.type.${draft.type}` as MessageKey),
            }
          : null,
        draft.emirate
          ? {
              label: t('contracts.aiAssistant.fields.emirate'),
              value: (EMIRATES as readonly string[]).includes(draft.emirate)
                ? t(EMIRATE_I18N[draft.emirate as (typeof EMIRATES)[number]])
                : draft.emirate,
            }
          : null,
        draft.customerName || draft.customerId
          ? {
              label: t('contracts.aiAssistant.fields.customer'),
              value: draft.customerName || draft.customerId || '',
            }
          : null,
        draft.customerPhone
          ? { label: t('contracts.aiAssistant.fields.phone'), value: draft.customerPhone }
          : null,
        draft.identityNumber
          ? {
              label: t('contracts.aiAssistant.fields.identity'),
              value: [
                draft.identityDocumentType === 'passport'
                  ? t('contracts.aiAssistant.doc.passport')
                  : draft.identityDocumentType === 'emirates_id'
                    ? t('contracts.aiAssistant.doc.emiratesId')
                    : null,
                draft.identityNumber,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          : null,
        draft.nationality
          ? { label: t('contracts.aiAssistant.fields.nationality'), value: draft.nationality }
          : null,
        draft.vehiclePlate || draft.vehicleName || draft.vehicleId || draft.createNewVehicle
          ? {
              label: t('contracts.aiAssistant.fields.vehicle'),
              value: draft.createNewVehicle
                ? [
                    draft.vehiclePlate,
                    [draft.vehicleMake, draft.vehicleModel].filter(Boolean).join(' '),
                    draft.vehicleYear,
                    t('contracts.aiAssistant.addNewVehicle'),
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : [draft.vehiclePlate, draft.vehicleName].filter(Boolean).join(' · ') ||
                  draft.vehicleId ||
                  '',
            }
          : null,
        draft.startsAt
          ? { label: t('contracts.aiAssistant.fields.start'), value: draft.startsAt }
          : null,
        draft.endsAt ? { label: t('contracts.aiAssistant.fields.end'), value: draft.endsAt } : null,
        draft.rentalPeriod
          ? {
              label: t('contracts.aiAssistant.fields.rentalPeriod'),
              value: t(`contracts.aiAssistant.period.${draft.rentalPeriod}` as MessageKey),
            }
          : null,
        draft.dailyRate
          ? {
              label: t('contracts.aiAssistant.fields.rate'),
              value: `${draft.dailyRate} AED${
                draft.rentalPeriod
                  ? ` / ${t(`contracts.aiAssistant.period.${draft.rentalPeriod}` as MessageKey)}`
                  : ''
              }`,
            }
          : null,
        draft.vatMode
          ? {
              label: t('contracts.aiAssistant.fields.vat'),
              value: t(`contracts.aiAssistant.vat.${draft.vatMode}` as MessageKey),
            }
          : null,
        draft.addonsConfirmed
          ? {
              label: t('contracts.aiAssistant.fields.addons'),
              value:
                draft.wantAddons && (draft.selectedAddons?.length ?? 0) > 0
                  ? (draft.selectedAddons ?? [])
                      .map((row) => (row.fee ? `${row.name} (${row.fee})` : row.name))
                      .join(', ')
                  : t('contracts.aiAssistant.noAddons'),
            }
          : null,
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    [draft, t],
  )

  const pricingPreview = useMemo(() => draftPricingPreview(draft), [draft])

  const unitLabel = useMemo(() => {
    if (!pricingPreview) return ''
    if (pricingPreview.period === 'weekly') return t('contracts.form.weeks')
    if (pricingPreview.period === 'monthly') return t('contracts.form.months')
    return t('contracts.form.daysUnit')
  }, [pricingPreview, t])

  async function runTurn(content: string, nextDraft?: ContractAiAssistantDraft) {
    const activeDraft = nextDraft ?? draftRef.current
    const history = [
      ...messages
        .filter((row) => row.id !== 'welcome')
        .map((row) => ({ role: row.role, content: row.content })),
      { role: 'user' as const, content },
    ]
    setMessages((prev) => [...prev, { id: `user-${Date.now()}`, role: 'user', content }])
    const safeDraft = sanitizeDraftForApi(activeDraft)
    const result = await turn({
      organizationId: organizationScope.organizationId,
      locale: locale === 'ar' ? 'ar' : 'en',
      messages: history,
      draft: safeDraft,
    }).unwrap()
    const merged = sanitizeDraftForApi({ ...safeDraft, ...(result.draft ?? {}) })
    // Preserve critical selections if the model omits them.
    if (!merged.rentalPeriod && activeDraft.rentalPeriod) merged.rentalPeriod = activeDraft.rentalPeriod
    if (!merged.dailyRate && activeDraft.dailyRate) merged.dailyRate = activeDraft.dailyRate
    if (merged.wantAddons === undefined && activeDraft.wantAddons !== undefined) {
      merged.wantAddons = activeDraft.wantAddons
    }
    if (merged.addonsConfirmed === undefined && activeDraft.addonsConfirmed !== undefined) {
      merged.addonsConfirmed = activeDraft.addonsConfirmed
    }
    if (!merged.selectedAddons?.length && activeDraft.selectedAddons?.length) {
      merged.selectedAddons = activeDraft.selectedAddons
    }
    if (merged.createNewCustomer === undefined && activeDraft.createNewCustomer !== undefined) {
      merged.createNewCustomer = activeDraft.createNewCustomer
    }
    if (merged.createNewVehicle === undefined && activeDraft.createNewVehicle !== undefined) {
      merged.createNewVehicle = activeDraft.createNewVehicle
    }
    if (!merged.vehicleMake && activeDraft.vehicleMake) merged.vehicleMake = activeDraft.vehicleMake
    if (!merged.vehicleModel && activeDraft.vehicleModel) merged.vehicleModel = activeDraft.vehicleModel
    if (!merged.vehicleYear && activeDraft.vehicleYear) merged.vehicleYear = activeDraft.vehicleYear
    if (!merged.emirate && activeDraft.emirate) merged.emirate = activeDraft.emirate
    if (!merged.vatMode && activeDraft.vatMode) merged.vatMode = activeDraft.vatMode
    const missing = result.missingFields?.length
      ? result.missingFields
      : computeMissing(merged)
    const ready =
      missing.length === 0 && (Boolean(merged.vehicleId) || Boolean(merged.createNewVehicle))
    setDraft(merged)
    setMissingFields(missing)
    setReadyToCreate(ready)
    setSuggestions({
      customers:
        missing[0] === 'customer' && !merged.createNewCustomer
          ? (result.suggestions?.customers ?? [])
          : [],
      vehicles:
        missing[0] === 'vehicle' && !merged.createNewVehicle && !merged.vehicleId
          ? (result.suggestions?.vehicles ?? [])
          : [],
      addons: missing[0] === 'addons' ? (result.suggestions?.addons ?? []) : [],
    })
    setMessages((prev) => [
      ...prev,
      {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
      },
    ])
  }

  async function sendMessage(raw: string) {
    const content = raw.trim()
    if (!content || busy) return
    setError(undefined)
    setInput('')
    try {
      await runTurn(content)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function applySuggestion(kind: 'customer' | 'vehicle', id: string, label: string) {
    const prompt =
      kind === 'customer'
        ? t('contracts.aiAssistant.useCustomer', { label })
        : t('contracts.aiAssistant.useVehicle', { label })
    const nextDraft =
      kind === 'customer'
        ? { ...draftRef.current, customerId: id, createNewCustomer: false }
        : {
            ...draftRef.current,
            vehicleId: id,
            createNewVehicle: false,
            vehiclePlate: label.split(' · ')[0] || draftRef.current.vehiclePlate,
            vehicleName: label,
          }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(prompt, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function startNewCustomer() {
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      createNewCustomer: true,
      customerId: undefined,
    }
    setDraft(nextDraft)
    setSuggestions((prev) => ({ ...prev, customers: [] }))
    setError(undefined)
    try {
      await runTurn(t('contracts.aiAssistant.addNewCustomer'), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function startNewVehicle() {
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      createNewVehicle: true,
      vehicleId: undefined,
      vehiclePlate: undefined,
      vehicleName: undefined,
      vehicleMake: undefined,
      vehicleModel: undefined,
      vehicleYear: undefined,
    }
    setDraft(nextDraft)
    setSuggestions((prev) => ({ ...prev, vehicles: [] }))
    setError(undefined)
    try {
      await runTurn(t('contracts.aiAssistant.addNewVehicle'), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseType(type: (typeof CONTRACT_TYPES)[number]) {
    const label = t(`contracts.type.${type}` as MessageKey)
    const nextDraft = { ...draftRef.current, type }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(label, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function choosePeriod(period: (typeof RENTAL_PERIODS)[number]) {
    const label = t(`contracts.aiAssistant.period.${period}` as MessageKey)
    const nextDraft = { ...draftRef.current, rentalPeriod: period }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(label, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseEmirate(emirate: (typeof EMIRATES)[number]) {
    const label = t(EMIRATE_I18N[emirate])
    const nextDraft = { ...draftRef.current, emirate }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(label, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseVat(vatMode: (typeof VAT_MODES)[number]) {
    const label = t(`contracts.aiAssistant.vat.${vatMode}` as MessageKey)
    const nextDraft = { ...draftRef.current, vatMode }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(label, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  function toggleAddon(addon: { id: string; label: string; fee?: string }) {
    const currentDraft = draftRef.current
    const code = addon.id.toUpperCase()
    const current = currentDraft.selectedAddons ?? []
    const exists = current.some((row) => row.code.toUpperCase() === code)
    const selectedAddons = exists
      ? current.filter((row) => row.code.toUpperCase() !== code)
      : [
          ...current,
          {
            code,
            name: addon.label.split(' · ')[0] || addon.label,
            fee: addon.fee,
            qty: '1',
          },
        ]
    setDraft({
      ...currentDraft,
      wantAddons: true,
      addonsConfirmed: false,
      selectedAddons,
    })
    setReadyToCreate(false)
    setMissingFields((prev) => (prev.includes('addons') ? prev : [...prev, 'addons']))
  }

  async function confirmAddons(none: boolean) {
    const currentDraft = draftRef.current
    const nextDraft: ContractAiAssistantDraft = none
      ? { ...currentDraft, wantAddons: false, addonsConfirmed: true, selectedAddons: [] }
      : {
          ...currentDraft,
          wantAddons: true,
          addonsConfirmed: true,
          selectedAddons: currentDraft.selectedAddons ?? [],
        }
    setDraft(nextDraft)
    setError(undefined)
    const prompt = none
      ? t('contracts.aiAssistant.noAddons')
      : t('contracts.aiAssistant.confirmAddons')
    try {
      await runTurn(prompt, nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  function applyIdentityOcr(result: {
    detectedType: string
    fields: ContractOcrField[]
  }) {
    const values = ocrFieldMap(result.fields)
    const docType =
      result.detectedType === 'passport' || result.detectedType === 'emirates_id'
        ? result.detectedType
        : 'emirates_id'
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      createNewCustomer: draftRef.current.customerId ? draftRef.current.createNewCustomer : true,
      customerName: values.fullName || draftRef.current.customerName,
      driverName: values.fullName || draftRef.current.driverName,
      identityDocumentType: docType,
      identityNumber: values.documentNumber || draftRef.current.identityNumber,
      nationality: values.nationality || draftRef.current.nationality,
      dateOfBirth: values.dateOfBirth || draftRef.current.dateOfBirth,
      identityIssuedOn: values.issueDate || draftRef.current.identityIssuedOn,
      identityExpiresOn: values.expiryDate || draftRef.current.identityExpiresOn,
      identityIssuePlace: values.issuePlace || draftRef.current.identityIssuePlace,
    }
    setDraft(nextDraft)
    setOcrOpen(false)
    setError(undefined)

    const lines: string[] = [t('contracts.aiAssistant.ocr.intro')]
    if (values.fullName) {
      lines.push(`• ${t('contracts.aiAssistant.fields.customer')}: ${values.fullName}`)
    }
    if (values.documentNumber) {
      lines.push(
        `• ${t('contracts.aiAssistant.fields.identity')}: ${
          docType === 'passport'
            ? t('contracts.aiAssistant.doc.passport')
            : t('contracts.aiAssistant.doc.emiratesId')
        } · ${values.documentNumber}`,
      )
    }
    if (values.nationality) {
      lines.push(`• ${t('contracts.aiAssistant.fields.nationality')}: ${values.nationality}`)
    }
    if (values.dateOfBirth) {
      lines.push(`• ${t('contracts.aiAssistant.fields.dob')}: ${values.dateOfBirth}`)
    }
    lines.push('')
    lines.push(t('contracts.aiAssistant.ocr.confirm'))

    const missing = computeMissing(nextDraft)
    if (!nextDraft.customerPhone && nextDraft.customerName && !nextDraft.customerId) {
      lines.push(t('contracts.aiAssistant.next.phone'))
    } else {
      lines.push(nextMissingPrompt(missing, t))
    }

    setMissingFields(missing)
    setReadyToCreate(false)
    setMessages((prev) => [
      ...prev,
      {
        id: `user-ocr-${Date.now()}`,
        role: 'user',
        content:
          docType === 'passport'
            ? t('contracts.aiAssistant.ocr.uploadedPassport')
            : t('contracts.aiAssistant.ocr.uploadedEmiratesId'),
      },
      {
        id: `assistant-ocr-${Date.now()}`,
        role: 'assistant',
        content: lines.join('\n'),
      },
    ])
  }

  function sanitizeDraftForApi(input: ContractAiAssistantDraft): ContractAiAssistantDraft {
    const objectId = /^[a-f\d]{24}$/i
    const next = { ...input }
    if (next.customerId && !objectId.test(next.customerId)) next.customerId = undefined
    if (next.vehicleId && !objectId.test(next.vehicleId)) next.vehicleId = undefined
    if (!next.customerId && next.customerName && next.customerPhone) {
      next.createNewCustomer = true
    }
    if (next.createNewCustomer) next.customerId = undefined
    if (next.createNewVehicle) next.vehicleId = undefined
    return next
  }

  async function createFromDraft() {
    if (busy) return
    const current = sanitizeDraftForApi(draftRef.current)
    const missing = computeMissing(current)
    if (missing.length || (!current.vehicleId && !current.createNewVehicle)) {
      setReadyToCreate(false)
      setMissingFields(missing.length ? missing : ['vehicle'])
      setError('contracts.aiAssistant.incomplete')
      return
    }
    setError(undefined)
    try {
      const contract = await createContract({
        organizationId: organizationScope.organizationId,
        draft: current,
      }).unwrap()
      onCreated(contract.id)
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  const showChatChoices = !busy && !readyToCreate

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="wide"
        title={t('contracts.aiAssistant.title')}
        description={t('contracts.aiAssistant.description')}
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => void createFromDraft()}
              disabled={!readyToCreate || busy}
            >
              {createState.isLoading
                ? t('contracts.aiAssistant.creating')
                : t('contracts.aiAssistant.create')}
            </Button>
          </div>
        }
      >
        <div className="grid min-h-[28rem] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.9fr)]">
          <div className="border-line flex min-h-0 flex-col overflow-hidden rounded-2xl border">
            <div
              ref={scrollerRef}
              className="bg-control/30 min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
            >
              {messages.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    'max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                    row.role === 'user'
                      ? 'bg-brand text-white ms-auto'
                      : 'border-line bg-surface text-ink border',
                  )}
                >
                  {row.content}
                </div>
              ))}

              {showChatChoices && nextMissing === 'type' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.fields.type')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CONTRACT_TYPES.map((type) => (
                      <ChoiceChip
                        key={type}
                        label={t(`contracts.type.${type}` as MessageKey)}
                        disabled={busy}
                        onClick={() => void chooseType(type)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'emirate' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.fields.emirate')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {EMIRATES.map((emirate) => (
                      <ChoiceChip
                        key={emirate}
                        label={t(EMIRATE_I18N[emirate])}
                        disabled={busy}
                        onClick={() => void chooseEmirate(emirate)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'customer' && !draft.createNewCustomer ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.customerMatches')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.customers.map((item) => (
                      <ChoiceChip
                        key={item.id}
                        label={item.label}
                        disabled={busy}
                        onClick={() => void applySuggestion('customer', item.id, item.label)}
                      />
                    ))}
                    <ChoiceChip
                      label={t('contracts.aiAssistant.addNewCustomer')}
                      disabled={busy}
                      onClick={() => void startNewCustomer()}
                    />
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'vehicle' && !draft.createNewVehicle ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.vehicleMatches')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.vehicles.map((item) => (
                      <ChoiceChip
                        key={item.id}
                        label={item.label}
                        disabled={busy}
                        onClick={() => void applySuggestion('vehicle', item.id, item.label)}
                      />
                    ))}
                    <ChoiceChip
                      label={t('contracts.aiAssistant.addNewVehicle')}
                      disabled={busy}
                      onClick={() => void startNewVehicle()}
                    />
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'rentalPeriod' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.fields.rentalPeriod')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {RENTAL_PERIODS.map((period) => (
                      <ChoiceChip
                        key={period}
                        label={t(`contracts.aiAssistant.period.${period}` as MessageKey)}
                        disabled={busy}
                        onClick={() => void choosePeriod(period)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'vat' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.fields.vat')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {VAT_MODES.map((mode) => (
                      <ChoiceChip
                        key={mode}
                        label={t(`contracts.aiAssistant.vat.${mode}` as MessageKey)}
                        disabled={busy}
                        onClick={() => void chooseVat(mode)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'addons' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">
                    {t('contracts.aiAssistant.addonMatches')}
                  </p>
                  {suggestions.addons.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.addons.map((item) => (
                        <ChoiceChip
                          key={item.id}
                          label={item.label}
                          selected={selectedAddonCodes.has(item.id.toUpperCase())}
                          disabled={busy}
                          onClick={() => toggleAddon(item)}
                        />
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void confirmAddons(true)}
                    >
                      {t('contracts.aiAssistant.noAddons')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void confirmAddons(false)}
                    >
                      {t('contracts.aiAssistant.confirmAddons')}
                    </Button>
                  </div>
                </div>
              ) : null}

              {turnState.isLoading ? (
                <p className="text-muted text-sm">{t('contracts.aiAssistant.thinking')}</p>
              ) : null}
            </div>
            <div className="border-line space-y-2 border-t p-3">
              {statusPending ? (
                <Alert tone="info">{t('contracts.aiAssistant.checking')}</Alert>
              ) : null}
              {!statusPending && statusQuery.isSuccess && !openaiReady ? (
                <Alert tone="warning">{t('contracts.aiAssistant.notConfigured')}</Alert>
              ) : null}
              {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => setOcrOpen(true)}
                >
                  {t('contracts.aiAssistant.uploadId')}
                </Button>
                <p className="text-muted self-center text-xs">
                  {t('contracts.aiAssistant.uploadHint')}
                </p>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  void sendMessage(input)
                }}
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={t('contracts.aiAssistant.placeholder')}
                  disabled={busy}
                  autoComplete="off"
                  className="border-line bg-surface text-ink placeholder:text-muted focus-visible:border-brand focus-visible:ring-brand/25 h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 disabled:opacity-60"
                />
                <Button type="submit" disabled={busy || !input.trim()}>
                  {t('contracts.aiAssistant.send')}
                </Button>
              </form>
            </div>
          </div>

          <aside className="border-line bg-surface grid content-start gap-4 rounded-2xl border p-4">
            <div className="flex items-center gap-2">
              <SparklesIcon className="text-brand size-5" />
              <h3 className="text-sm font-semibold">{t('contracts.aiAssistant.draftTitle')}</h3>
            </div>
            {draftRows.length ? (
              <dl className="grid gap-2 text-sm">
                {draftRows.map((row) => (
                  <div key={row.label} className="grid gap-0.5">
                    <dt className="text-muted text-xs font-medium">{row.label}</dt>
                    <dd className="font-medium break-words" dir="ltr">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-muted text-sm">{t('contracts.aiAssistant.draftEmpty')}</p>
            )}
            {pricingPreview ? (
              <div
                className="border-line bg-canvas grid gap-2 rounded-xl border p-3 text-sm"
                aria-live="polite"
              >
                <p className="text-xs font-semibold tracking-wide uppercase">
                  {t('contracts.aiAssistant.pricing.title')}
                </p>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">
                    {t('contracts.aiAssistant.pricing.rental', {
                      units: String(pricingPreview.units),
                      unit: unitLabel.toLowerCase(),
                    })}
                  </span>
                  <span className="font-medium tabular-nums" dir="ltr">
                    {money(pricingPreview.rentalAmount)} {CURRENCY}
                  </span>
                </div>
                {pricingPreview.extrasTotal > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.pricing.addons')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(pricingPreview.extrasTotal)} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                {pricingPreview.amountContainsVat ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.pricing.net')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(pricingPreview.net)} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                {pricingPreview.vat > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.pricing.vat')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(pricingPreview.vat)} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                <div className="border-line flex items-center justify-between gap-3 border-t pt-2">
                  <span className="font-semibold">{t('contracts.aiAssistant.pricing.total')}</span>
                  <span className="text-brand font-semibold tabular-nums" dir="ltr">
                    {money(pricingPreview.grandTotal)} {CURRENCY}
                  </span>
                </div>
              </div>
            ) : null}
            {missingFields.length ? (
              <p className="text-muted text-xs">
                {t('contracts.aiAssistant.missing', { fields: missingFields.join(', ') })}
              </p>
            ) : null}
            {readyToCreate ? (
              <Alert tone="success">{t('contracts.aiAssistant.ready')}</Alert>
            ) : null}
          </aside>
        </div>
      </Modal>

      <ContractDocumentOcrDialog
        open={ocrOpen}
        kind="identity"
        onClose={() => setOcrOpen(false)}
        onApply={(result) => {
          applyIdentityOcr(result)
        }}
      />
    </>
  )
}
