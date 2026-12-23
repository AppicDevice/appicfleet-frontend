import { useEffect, useMemo, useRef, useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { SparklesIcon } from '@/components/ui/icons'
import {
  useAbortContractCreateMutation,
  useContractAiAssistantCreateMutation,
  useContractAiAssistantTurnMutation,
  useGetContractAiAssistantStatusQuery,
} from '@/features/contracts/api/contractsApi'
import { ContractDocumentOcrDialog } from '@/features/contracts/components/ContractDocumentOcrDialog'
import type {
  ContractAiAssistantDraft,
  ContractAiAssistantTurnResult,
} from '@/features/contracts/schemas/contractAiAssistant.schema'
import type { ContractOcrField, ContractOcrKind } from '@/features/contracts/utils/contractOcrApply'
import { money } from '@/features/contracts/utils/contractPricing'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import type { MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { formatInZone, zonedLocalToUtc } from '@/features/bookings/utils/zonedTime'
import { cn } from '@/utils/cn'

const FLEET_TIMEZONE = 'Asia/Dubai'

function isCustomerReference(value?: string): boolean {
  return Boolean(value && /^CUS-\d+$/i.test(value.trim()))
}

function displayPhone(value?: string): string | undefined {
  if (!value?.trim() || isCustomerReference(value)) return undefined
  return value.trim()
}

function assistantInstantIso(value?: string): string | undefined {
  if (!value?.trim()) return undefined
  const raw = value.trim()
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(raw)) return raw
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/)
  if (!match) return raw
  const instant = zonedLocalToUtc(match[1]!, match[2]!, FLEET_TIMEZONE)
  return Number.isNaN(instant.getTime()) ? raw : instant.toISOString()
}

function assistantInstantMs(value?: string): number {
  const iso = assistantInstantIso(value)
  return iso ? Date.parse(iso) : Number.NaN
}

function formatAssistantInstant(value: string | undefined, locale: string): string {
  const iso = assistantInstantIso(value)
  return iso ? formatInZone(iso, FLEET_TIMEZONE, locale) : ''
}

const CURRENCY = 'AED'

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

const CONTRACT_TYPES = ['b2c', 'b2b', 'draft_b2c', 'draft_b2b', 'lpo', 'borrow', 'old_contract', 'non_revenue'] as const
const RENTAL_PERIODS = ['daily', 'weekly', 'monthly', 'yearly'] as const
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
const PAYMENT_METHODS = [
  'Cash',
  'Online Transfer',
  'Cheque',
  'Banker Draft',
  'Bank Deposit',
  'Pre Auth',
  'POS',
  'Crypto',
] as const
const ADVANCE_TYPES = ['full', 'custom', 'none'] as const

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

function isCorporate(type: ContractAiAssistantDraft['type']): boolean {
  return type === 'b2b' || type === 'draft_b2b' || type === 'lpo'
}

function requiresPricing(type: ContractAiAssistantDraft['type']): boolean {
  return type !== 'non_revenue' && type !== 'borrow'
}

function computeMissing(draft: ContractAiAssistantDraft): string[] {
  const missing: string[] = []
  if (!draft.type) missing.push('type')
  if (!draft.emirate?.trim()) missing.push('emirate')
  if (draft.ocrPending) missing.push('ocr')
  const existingReady = Boolean(draft.customerId) && draft.customerVerified === true
  const newReady =
    Boolean(draft.createNewCustomer) &&
    draft.customerVerified === true &&
    Boolean(draft.customerName?.trim()) &&
    Boolean(displayPhone(draft.customerPhone)) &&
    (!isCorporate(draft.type) || Boolean(draft.companyName?.trim() || draft.customerName?.trim()))
  if (!existingReady && !newReady) missing.push('customer')
  if (draft.createNewVehicle) {
    if (
      !draft.vehiclePlate?.trim() ||
      !draft.vehicleMake?.trim() ||
      !draft.vehicleModel?.trim() ||
      !draft.vehicleYear?.trim() ||
      !draft.vehicleCategory?.trim() ||
      !draft.vehicleTransmission ||
      !draft.vehicleFuelType ||
      !draft.vehicleSeatingCapacity?.trim()
    ) {
      missing.push('vehicle')
    }
  } else if (!draft.vehicleId || draft.vehicleVerified !== true) {
    missing.push('vehicle')
  }
  if (draft.driverConfirmed !== true || !draft.driverName?.trim()) missing.push('driver')
  if (!draft.startsAt || Number.isNaN(assistantInstantMs(draft.startsAt))) missing.push('startsAt')
  if (!draft.endsAt || Number.isNaN(assistantInstantMs(draft.endsAt))) missing.push('endsAt')
  if (
    draft.startsAt &&
    draft.endsAt &&
    !Number.isNaN(assistantInstantMs(draft.startsAt)) &&
    !Number.isNaN(assistantInstantMs(draft.endsAt)) &&
    assistantInstantMs(draft.endsAt) <= assistantInstantMs(draft.startsAt)
  ) {
    missing.push('endsAt')
  }
  if (requiresPricing(draft.type)) {
    if (!draft.rentalPeriod) missing.push('rentalPeriod')
    if (!draft.dailyRate?.trim() || !(Number(draft.dailyRate) > 0)) missing.push('rate')
    if (draft.discountConfirmed !== true) missing.push('discount')
    if (!draft.vatMode) missing.push('vat')
  }
  if (draft.wantAddons === undefined || !draft.addonsConfirmed) missing.push('addons')
  if (draft.paymentConfirmed !== true) missing.push('payment')
  return missing
}

function nextMissingPrompt(missing: string[], t: (key: MessageKey) => string): string {
  const first = missing[0]
  if (first === 'type') return t('contracts.aiAssistant.next.type')
  if (first === 'emirate') return t('contracts.aiAssistant.next.emirate')
  if (first === 'ocr') return t('contracts.aiAssistant.next.ocr')
  if (first === 'customer') return t('contracts.aiAssistant.next.customer')
  if (first === 'vehicle') return t('contracts.aiAssistant.next.vehicle')
  if (first === 'driver') return t('contracts.aiAssistant.next.driver')
  if (first === 'startsAt' || first === 'endsAt') return t('contracts.aiAssistant.next.start')
  if (first === 'rentalPeriod') return t('contracts.aiAssistant.next.rentalPeriod')
  if (first === 'rate') return t('contracts.aiAssistant.next.rate')
  if (first === 'discount') return t('contracts.aiAssistant.next.discount')
  if (first === 'vat') return t('contracts.aiAssistant.next.vat')
  if (first === 'addons') return t('contracts.aiAssistant.next.addons')
  if (first === 'payment') return t('contracts.aiAssistant.next.payment')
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

function sanitizeDraftForApi(input: ContractAiAssistantDraft): ContractAiAssistantDraft {
  const objectId = /^[a-f\d]{24}$/i
  const next = { ...input }
  if (next.customerId && !objectId.test(next.customerId)) next.customerId = undefined
  if (next.vehicleId && !objectId.test(next.vehicleId)) next.vehicleId = undefined
  if (next.createNewCustomer) next.customerId = undefined
  if (next.createNewVehicle) next.vehicleId = undefined
  if (isCustomerReference(next.customerPhone)) next.customerPhone = undefined
  return next
}

export function ContractAiAssistantDialog({ open, onClose, onCreated }: Props) {
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const statusQuery = useGetContractAiAssistantStatusQuery(undefined, { skip: !open })
  const [turn, turnState] = useContractAiAssistantTurnMutation()
  const [createContract, createState] = useContractAiAssistantCreateMutation()
  const [abortContractCreate] = useAbortContractCreateMutation()
  const [messages, setMessages] = useState<ChatRow[]>([])
  const [draft, setDraft] = useState<ContractAiAssistantDraft>(emptyDraft)
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [readyToCreate, setReadyToCreate] = useState(false)
  const [pricing, setPricing] = useState<ContractAiAssistantTurnResult['pricing']>(null)
  const [customerVerification, setCustomerVerification] =
    useState<ContractAiAssistantTurnResult['customerVerification']>(null)
  const [suggestions, setSuggestions] = useState<{
    customers: Array<{ id: string; label: string }>
    vehicles: Array<{ id: string; label: string }>
    addons: Array<{ id: string; label: string; fee?: string; category?: string }>
  }>({ customers: [], vehicles: [], addons: [] })
  const [input, setInput] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [error, setError] = useState<string>()
  const [ocrKind, setOcrKind] = useState<ContractOcrKind | null>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wasOpenRef = useRef(false)
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      setOcrKind(null)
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
    setPricing(null)
    setCustomerVerification(null)
    setSuggestions({ customers: [], vehicles: [], addons: [] })
    setInput('')
    setCustomerSearch('')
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
  const canReview = can(PERMISSIONS.contractUpdate)

  const draftRows = useMemo(
    () =>
      [
        draft.type
          ? {
              key: 'type',
              label: t('contracts.aiAssistant.fields.type'),
              value: t(`contracts.type.${draft.type}` as MessageKey),
            }
          : null,
        draft.emirate
          ? {
              key: 'emirate',
              label: t('contracts.aiAssistant.fields.emirate'),
              value: (EMIRATES as readonly string[]).includes(draft.emirate)
                ? t(EMIRATE_I18N[draft.emirate as (typeof EMIRATES)[number]])
                : draft.emirate,
            }
          : null,
        draft.customerName || draft.customerId
          ? {
              key: 'customer',
              label: t('contracts.aiAssistant.fields.customer'),
              value: [
                draft.companyName || draft.customerName || draft.customerId,
                draft.customerNumber,
                draft.customerVerified ? t('contracts.aiAssistant.verified') : t('contracts.aiAssistant.unverified'),
              ]
                .filter(Boolean)
                .join(' · '),
            }
          : null,
        displayPhone(draft.customerPhone)
          ? { key: 'phone', label: t('contracts.aiAssistant.fields.phone'), value: displayPhone(draft.customerPhone)! }
          : null,
        draft.customerEmail
          ? { key: 'email', label: t('contracts.aiAssistant.fields.email'), value: draft.customerEmail }
          : null,
        draft.billingAddress
          ? { key: 'billing', label: t('contracts.aiAssistant.fields.billing'), value: draft.billingAddress }
          : null,
        draft.driverName
          ? { key: 'driver', label: t('contracts.aiAssistant.fields.driver'), value: draft.driverName }
          : null,
        draft.identityNumber
          ? {
              key: 'identity',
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
        draft.licenseNumber
          ? { key: 'license', label: t('contracts.aiAssistant.fields.license'), value: draft.licenseNumber }
          : null,
        draft.nationality
          ? { key: 'nationality', label: t('contracts.aiAssistant.fields.nationality'), value: draft.nationality }
          : null,
        draft.vehiclePlate || draft.vehicleName || draft.vehicleId || draft.createNewVehicle
          ? {
              key: 'vehicle',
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
                : [draft.vehiclePlate, draft.vehicleName].filter(Boolean).join(' · ') || draft.vehicleId || '',
            }
          : null,
        draft.startsAt
          ? { key: 'start', label: t('contracts.aiAssistant.fields.start'), value: formatAssistantInstant(draft.startsAt, locale) }
          : null,
        draft.endsAt
          ? { key: 'end', label: t('contracts.aiAssistant.fields.end'), value: formatAssistantInstant(draft.endsAt, locale) }
          : null,
        draft.rentalPeriod
          ? {
              key: 'rentalPeriod',
              label: t('contracts.aiAssistant.fields.rentalPeriod'),
              value: t(`contracts.aiAssistant.period.${draft.rentalPeriod}` as MessageKey),
            }
          : null,
        draft.dailyRate
          ? {
              key: 'rate',
              label: t('contracts.aiAssistant.fields.rate'),
              value: `${draft.dailyRate} AED${
                draft.rentalPeriod
                  ? ` / ${t(`contracts.aiAssistant.period.${draft.rentalPeriod}` as MessageKey)}`
                  : ''
              }`,
            }
          : null,
        draft.discountConfirmed
          ? {
              key: 'discount',
              label: t('contracts.aiAssistant.fields.discount'),
              value: `${draft.discount ?? '0.00'} AED`,
            }
          : null,
        draft.vatMode
          ? {
              key: 'vat',
              label: t('contracts.aiAssistant.fields.vat'),
              value: t(`contracts.aiAssistant.vat.${draft.vatMode}` as MessageKey),
            }
          : null,
        draft.addonsConfirmed
          ? {
              key: 'addons',
              label: t('contracts.aiAssistant.fields.addons'),
              value:
                draft.wantAddons && (draft.selectedAddons?.length ?? 0) > 0
                  ? (draft.selectedAddons ?? [])
                      .map((row) => (row.fee ? `${row.name} (${row.fee})` : row.name))
                      .join(', ')
                  : t('contracts.aiAssistant.noAddons'),
            }
          : null,
        draft.paymentConfirmed
          ? {
              key: 'payment',
              label: t('contracts.aiAssistant.fields.payment'),
              value: [
                draft.advanceMethod,
                draft.advanceType,
                draft.advanceAmount,
                draft.depositMethod,
                draft.depositAmount,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          : null,
      ].filter(Boolean) as Array<{ key: string; label: string; value: string }>,
    [draft, locale, t],
  )

  function applyTurnResult(result: ContractAiAssistantTurnResult, fallback: ContractAiAssistantDraft) {
    const merged = sanitizeDraftForApi({ ...fallback, ...(result.draft ?? {}) })
    if (!merged.rentalPeriod && fallback.rentalPeriod) merged.rentalPeriod = fallback.rentalPeriod
    if (!merged.dailyRate && fallback.dailyRate) merged.dailyRate = fallback.dailyRate
    if (merged.wantAddons === undefined && fallback.wantAddons !== undefined) {
      merged.wantAddons = fallback.wantAddons
    }
    if (merged.addonsConfirmed === undefined && fallback.addonsConfirmed !== undefined) {
      merged.addonsConfirmed = fallback.addonsConfirmed
    }
    if (!merged.selectedAddons?.length && fallback.selectedAddons?.length) {
      merged.selectedAddons = fallback.selectedAddons
    }
    if (merged.createNewCustomer === undefined && fallback.createNewCustomer !== undefined) {
      merged.createNewCustomer = fallback.createNewCustomer
    }
    if (merged.createNewVehicle === undefined && fallback.createNewVehicle !== undefined) {
      merged.createNewVehicle = fallback.createNewVehicle
    }
    if (!merged.vehicleMake && fallback.vehicleMake) merged.vehicleMake = fallback.vehicleMake
    if (!merged.vehicleModel && fallback.vehicleModel) merged.vehicleModel = fallback.vehicleModel
    if (!merged.vehicleYear && fallback.vehicleYear) merged.vehicleYear = fallback.vehicleYear
    if (!merged.emirate && fallback.emirate) merged.emirate = fallback.emirate
    if (!merged.vatMode && fallback.vatMode) merged.vatMode = fallback.vatMode
    if (fallback.customerVerified && fallback.customerId === merged.customerId) {
      merged.customerVerified = true
    }
    if (result.draft?.vehicleVerified === false) {
      merged.vehicleVerified = false
    } else if (fallback.vehicleVerified && fallback.vehicleId === merged.vehicleId) {
      merged.vehicleVerified = true
    }
    if (fallback.ocrConfirmed && !merged.ocrPending) merged.ocrConfirmed = true
    if (fallback.hirerActingAsDriver === false && merged.hirerActingAsDriver !== true) {
      merged.hirerActingAsDriver = false
    }
    if (fallback.driverConfirmed && (merged.driverName ?? fallback.driverName) === fallback.driverName) {
      merged.driverConfirmed = true
      merged.driverName = fallback.driverName ?? merged.driverName
      merged.hirerActingAsDriver = fallback.hirerActingAsDriver ?? merged.hirerActingAsDriver
    }
    if (result.draft) {
      merged.customerNumber = result.draft.customerNumber
      merged.customerPhone = displayPhone(result.draft.customerPhone)
      merged.customerEmail = result.draft.customerEmail
      merged.billingAddress = result.draft.billingAddress
      merged.vatNumber = result.draft.vatNumber
      merged.creditLimitAmount = result.draft.creditLimitAmount
    }
    if (result.customerVerification && merged.customerId === result.customerVerification.id) {
      merged.customerNumber = result.customerVerification.customerNumber ?? merged.customerNumber
      merged.customerName = result.customerVerification.displayName || merged.customerName
      merged.customerPhone = displayPhone(result.customerVerification.phone ?? undefined)
      merged.customerEmail = result.customerVerification.email ?? merged.customerEmail
      merged.billingAddress = result.customerVerification.billingAddress ?? merged.billingAddress
      merged.vatNumber = result.customerVerification.vatNumber ?? merged.vatNumber
      merged.creditLimitAmount = result.customerVerification.creditLimitAmount ?? merged.creditLimitAmount
      merged.companyName = result.customerVerification.companyName ?? merged.companyName
    }
    if (merged.startsAt) merged.startsAt = assistantInstantIso(merged.startsAt)
    if (merged.endsAt) merged.endsAt = assistantInstantIso(merged.endsAt)
    const missing = result.missingFields?.length ? result.missingFields : computeMissing(merged)
    setDraft(merged)
    setMissingFields(missing)
    setReadyToCreate(missing.length === 0 && (Boolean(merged.vehicleId) || Boolean(merged.createNewVehicle)))
    setPricing(result.pricing ?? null)
    setCustomerVerification(result.customerVerification ?? null)
    setSuggestions({
      customers:
        missing[0] === 'customer' && !merged.createNewCustomer ? (result.suggestions?.customers ?? []) : [],
      vehicles:
        missing[0] === 'vehicle' && !merged.createNewVehicle ? (result.suggestions?.vehicles ?? []) : [],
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
      timezone: FLEET_TIMEZONE,
      messages: history,
      draft: safeDraft,
    }).unwrap()
    applyTurnResult(result, safeDraft)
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
        ? {
            ...draftRef.current,
            customerId: id,
            createNewCustomer: false,
            customerVerified: false,
            customerName: label.split(' · ')[0] || draftRef.current.customerName,
            customerPhone: undefined,
            customerEmail: undefined,
            billingAddress: undefined,
            vatNumber: undefined,
            creditLimitAmount: undefined,
            customerNumber: label.split(' · ').find((part) => isCustomerReference(part)),
          }
        : {
            ...draftRef.current,
            vehicleId: id,
            createNewVehicle: false,
            vehicleVerified: true,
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

  async function confirmCustomer() {
    const nextDraft = { ...draftRef.current, customerVerified: true }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t('contracts.aiAssistant.confirmCustomer'), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function startNewCustomer() {
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      createNewCustomer: true,
      customerId: undefined,
      customerVerified: false,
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
      vehicleVerified: false,
      vehiclePlate: undefined,
      vehicleName: undefined,
      vehicleMake: undefined,
      vehicleModel: undefined,
      vehicleYear: undefined,
      vehicleCategory: undefined,
      vehicleTransmission: undefined,
      vehicleFuelType: undefined,
      vehicleSeatingCapacity: undefined,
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
    const nextDraft = { ...draftRef.current, type }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t(`contracts.type.${type}` as MessageKey), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function choosePeriod(period: (typeof RENTAL_PERIODS)[number]) {
    const nextDraft = { ...draftRef.current, rentalPeriod: period }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t(`contracts.aiAssistant.period.${period}` as MessageKey), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseEmirate(emirate: (typeof EMIRATES)[number]) {
    const nextDraft = { ...draftRef.current, emirate }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t(EMIRATE_I18N[emirate]), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseVat(vatMode: (typeof VAT_MODES)[number]) {
    const nextDraft = { ...draftRef.current, vatMode }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t(`contracts.aiAssistant.vat.${vatMode}` as MessageKey), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function chooseDriver(hirerActingAsDriver: boolean) {
    const nextDraft: ContractAiAssistantDraft = hirerActingAsDriver
      ? {
          ...draftRef.current,
          hirerActingAsDriver: true,
          driverName: draftRef.current.customerName,
          driverPhone: draftRef.current.customerPhone,
          driverConfirmed: Boolean(draftRef.current.customerName),
        }
      : {
          ...draftRef.current,
          hirerActingAsDriver: false,
          driverName: undefined,
          driverPhone: undefined,
          driverConfirmed: false,
        }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(
        hirerActingAsDriver
          ? t('contracts.aiAssistant.hirerIsDriver')
          : t('contracts.aiAssistant.otherDriver'),
        nextDraft,
      )
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function confirmNoDiscount() {
    const nextDraft = { ...draftRef.current, discount: '0.00', discountConfirmed: true }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(t('contracts.aiAssistant.noDiscount'), nextDraft)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function choosePayment(method: (typeof PAYMENT_METHODS)[number], advanceType: (typeof ADVANCE_TYPES)[number]) {
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      advanceMethod: method,
      advanceType,
      depositMethod: draftRef.current.depositMethod ?? method,
      depositAmount: draftRef.current.depositAmount ?? '0.00',
      paymentConfirmed: true,
    }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(`${method} · ${advanceType}`, nextDraft)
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
    try {
      await runTurn(
        none ? t('contracts.aiAssistant.noAddons') : t('contracts.aiAssistant.confirmAddons'),
        nextDraft,
      )
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  function applyIdentityOcr(result: { kind: ContractOcrKind; detectedType: string; fields: ContractOcrField[] }) {
    const values = ocrFieldMap(result.fields)
    const kind = result.kind
    const docType =
      result.detectedType === 'passport' || result.detectedType === 'emirates_id'
        ? result.detectedType
        : kind === 'license'
          ? undefined
          : 'emirates_id'
    const pending = {
      kind,
      detectedType: result.detectedType,
      fullName: values.fullName,
      identityDocumentType: docType,
      identityNumber: kind === 'identity' ? values.documentNumber : undefined,
      nationality: values.nationality,
      dateOfBirth: values.dateOfBirth,
      identityIssuedOn: kind === 'identity' ? values.issueDate : undefined,
      identityExpiresOn: kind === 'identity' ? values.expiryDate : undefined,
      identityIssuePlace: values.issuePlace,
      licenseNumber: kind === 'license' ? values.documentNumber : undefined,
      licenseIssuedOn: kind === 'license' ? values.issueDate : undefined,
      licenseExpiresOn: kind === 'license' ? values.expiryDate : undefined,
    }
    const nextDraft: ContractAiAssistantDraft = {
      ...draftRef.current,
      ocrPending: pending,
      ocrConfirmed: false,
    }
    setDraft(nextDraft)
    setOcrKind(null)
    setError(undefined)
    const missing = computeMissing(nextDraft)
    setMissingFields(missing)
    setReadyToCreate(false)

    const lines: string[] = [t('contracts.aiAssistant.ocr.intro')]
    if (pending.fullName) lines.push(`• ${t('contracts.aiAssistant.fields.customer')}: ${pending.fullName}`)
    if (pending.identityNumber) {
      lines.push(`• ${t('contracts.aiAssistant.fields.identity')}: ${pending.identityNumber}`)
    }
    if (pending.licenseNumber) {
      lines.push(`• ${t('contracts.aiAssistant.fields.license')}: ${pending.licenseNumber}`)
    }
    if (pending.nationality) {
      lines.push(`• ${t('contracts.aiAssistant.fields.nationality')}: ${pending.nationality}`)
    }
    if (pending.dateOfBirth) lines.push(`• ${t('contracts.aiAssistant.fields.dob')}: ${pending.dateOfBirth}`)
    lines.push('')
    lines.push(t('contracts.aiAssistant.ocr.confirm'))
    lines.push(nextMissingPrompt(missing, t))

    setMessages((prev) => [
      ...prev,
      {
        id: `user-ocr-${Date.now()}`,
        role: 'user',
        content:
          kind === 'license'
            ? t('contracts.aiAssistant.ocr.uploadedLicense')
            : docType === 'passport'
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

  async function confirmOcr(accept: boolean) {
    const current = draftRef.current
    const pending = current.ocrPending
    if (!pending) return
    const nextDraft: ContractAiAssistantDraft = accept
      ? {
          ...current,
          ocrPending: undefined,
          ocrConfirmed: true,
          createNewCustomer: current.customerId ? current.createNewCustomer : true,
          customerName: pending.fullName || current.customerName,
          identityDocumentType: pending.identityDocumentType || current.identityDocumentType,
          identityNumber: pending.identityNumber || current.identityNumber,
          nationality: pending.nationality || current.nationality,
          dateOfBirth: pending.dateOfBirth || current.dateOfBirth,
          identityIssuedOn: pending.identityIssuedOn || current.identityIssuedOn,
          identityExpiresOn: pending.identityExpiresOn || current.identityExpiresOn,
          identityIssuePlace: pending.identityIssuePlace || current.identityIssuePlace,
          licenseNumber: pending.licenseNumber || current.licenseNumber,
          licenseIssuedOn: pending.licenseIssuedOn || current.licenseIssuedOn,
          licenseExpiresOn: pending.licenseExpiresOn || current.licenseExpiresOn,
        }
      : { ...current, ocrPending: undefined }
    setDraft(nextDraft)
    setError(undefined)
    try {
      await runTurn(
        accept ? t('contracts.aiAssistant.ocr.confirmed') : t('contracts.aiAssistant.ocr.rejected'),
        nextDraft,
      )
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function editCapturedField(key: string) {
    const current = { ...draftRef.current }
    if (key === 'type') current.type = undefined
    if (key === 'emirate') current.emirate = undefined
    if (key === 'customer' || key === 'phone' || key === 'email' || key === 'billing') {
      current.customerVerified = false
      current.customerId = undefined
      current.customerNumber = undefined
    }
    if (key === 'driver') current.driverConfirmed = false
    if (key === 'vehicle') {
      current.vehicleVerified = false
      current.vehicleId = undefined
    }
    if (key === 'start') current.startsAt = undefined
    if (key === 'end') current.endsAt = undefined
    if (key === 'rentalPeriod') current.rentalPeriod = undefined
    if (key === 'rate') current.dailyRate = undefined
    if (key === 'discount') current.discountConfirmed = false
    if (key === 'vat') current.vatMode = undefined
    if (key === 'addons') current.addonsConfirmed = false
    if (key === 'payment') current.paymentConfirmed = false
    setDraft(current)
    setReadyToCreate(false)
    setMissingFields(computeMissing(current))
    setError(undefined)
    try {
      await runTurn(t('contracts.aiAssistant.editField', { field: key }), current)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function createFromDraft(action: 'draft' | 'review') {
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
    const createKey = crypto.randomUUID()
    try {
      const contract = await createContract({
        organizationId: organizationScope.organizationId,
        draft: current,
        action,
        createKey,
      }).unwrap()
      onCreated(contract.id)
      onClose()
    } catch (caught) {
      await abortContractCreate({
        organizationId: organizationScope.organizationId || undefined,
        createKey,
      })
        .unwrap()
        .catch(() => undefined)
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
              variant="secondary"
              onClick={() => void createFromDraft('draft')}
              disabled={!readyToCreate || busy}
            >
              {createState.isLoading ? t('contracts.aiAssistant.creating') : t('contracts.aiAssistant.saveDraft')}
            </Button>
            <Button
              type="button"
              onClick={() => void createFromDraft('review')}
              disabled={!readyToCreate || busy || !canReview}
            >
              {createState.isLoading
                ? t('contracts.aiAssistant.creating')
                : t('contracts.aiAssistant.reviewActivate')}
            </Button>
          </div>
        }
      >
        <div className="grid min-h-[28rem] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.9fr)]">
          <div className="border-line flex min-h-0 flex-col overflow-hidden rounded-2xl border">
            <div ref={scrollerRef} className="bg-control/30 min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {messages.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    'max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                    row.role === 'user' ? 'bg-brand text-white ms-auto' : 'border-line bg-surface text-ink border',
                  )}
                >
                  {row.content}
                </div>
              ))}

              {showChatChoices && nextMissing === 'type' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.type')}</p>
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
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.emirate')}</p>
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

              {showChatChoices && nextMissing === 'ocr' && draft.ocrPending ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.ocr.pendingTitle')}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" disabled={busy} onClick={() => void confirmOcr(true)}>
                      {t('contracts.aiAssistant.ocr.accept')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void confirmOcr(false)}
                    >
                      {t('contracts.aiAssistant.ocr.reject')}
                    </Button>
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'customer' && !draft.createNewCustomer ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.customerSearch')}</p>
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void sendMessage(customerSearch)
                    }}
                  >
                    <input
                      value={customerSearch}
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder={t('contracts.aiAssistant.customerSearchPlaceholder')}
                      disabled={busy}
                      className="border-line bg-surface text-ink placeholder:text-muted h-9 min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none"
                    />
                    <Button type="submit" size="sm" disabled={busy || customerSearch.trim().length < 2}>
                      {t('common.search')}
                    </Button>
                  </form>
                  {suggestions.customers.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.customers.map((item) => (
                        <ChoiceChip
                          key={item.id}
                          label={item.label}
                          disabled={busy}
                          onClick={() => void applySuggestion('customer', item.id, item.label)}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted text-xs">{t('contracts.aiAssistant.customerSearchHint')}</p>
                  )}
                  <ChoiceChip
                    label={t('contracts.aiAssistant.addNewCustomer')}
                    disabled={busy}
                    onClick={() => void startNewCustomer()}
                  />
                </div>
              ) : null}

              {showChatChoices &&
              nextMissing === 'customer' &&
              (draft.customerId || (draft.createNewCustomer && draft.customerName && displayPhone(draft.customerPhone))) &&
              !draft.customerVerified ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-sm">
                    {customerVerification
                      ? [
                          customerVerification.displayName,
                          customerVerification.customerNumber,
                          displayPhone(customerVerification.phone ?? undefined),
                          customerVerification.email,
                          customerVerification.status,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : [draft.companyName, draft.customerName, draft.customerNumber, displayPhone(draft.customerPhone)]
                          .filter(Boolean)
                          .join(' · ')}
                  </p>
                  <Button type="button" size="sm" disabled={busy} onClick={() => void confirmCustomer()}>
                    {t('contracts.aiAssistant.confirmCustomer')}
                  </Button>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'vehicle' && !draft.createNewVehicle ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.vehicleMatches')}</p>
                  {draft.vehicleId && draft.vehicleVerified !== true ? (
                    <p className="text-sm">
                      {t('contracts.aiAssistant.vehicleUnavailable', {
                        vehicle: [draft.vehiclePlate, draft.vehicleName].filter(Boolean).join(' · ') || draft.vehicleId,
                      })}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.vehicles.map((item) => (
                      <ChoiceChip
                        key={item.id}
                        label={item.label}
                        disabled={busy}
                        onClick={() => void applySuggestion('vehicle', item.id, item.label)}
                      />
                    ))}
                    {draft.type !== 'borrow' ? (
                      <ChoiceChip
                        label={t('contracts.aiAssistant.addNewVehicle')}
                        disabled={busy}
                        onClick={() => void startNewVehicle()}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'driver' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.driver')}</p>
                  {draft.hirerActingAsDriver === false ? (
                    <p className="text-sm">{t('contracts.aiAssistant.driverNameHint')}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <ChoiceChip
                        label={t('contracts.aiAssistant.hirerIsDriver')}
                        disabled={busy}
                        onClick={() => void chooseDriver(true)}
                      />
                      <ChoiceChip
                        label={t('contracts.aiAssistant.otherDriver')}
                        disabled={busy}
                        onClick={() => void chooseDriver(false)}
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'rentalPeriod' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.rentalPeriod')}</p>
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

              {showChatChoices && nextMissing === 'discount' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <ChoiceChip
                    label={t('contracts.aiAssistant.noDiscount')}
                    disabled={busy}
                    onClick={() => void confirmNoDiscount()}
                  />
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'vat' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.vat')}</p>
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
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.addonMatches')}</p>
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
                    <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void confirmAddons(true)}>
                      {t('contracts.aiAssistant.noAddons')}
                    </Button>
                    <Button type="button" size="sm" disabled={busy} onClick={() => void confirmAddons(false)}>
                      {t('contracts.aiAssistant.confirmAddons')}
                    </Button>
                  </div>
                </div>
              ) : null}

              {showChatChoices && nextMissing === 'payment' ? (
                <div className="border-line bg-surface max-w-[92%] space-y-2 rounded-2xl border p-3">
                  <p className="text-muted text-xs font-medium">{t('contracts.aiAssistant.fields.payment')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PAYMENT_METHODS.map((method) => (
                      <ChoiceChip
                        key={method}
                        label={method}
                        disabled={busy}
                        onClick={() => void choosePayment(method, 'full')}
                      />
                    ))}
                    <ChoiceChip
                      label={t('contracts.aiAssistant.noAdvance')}
                      disabled={busy}
                      onClick={() => void choosePayment('Cash', 'none')}
                    />
                  </div>
                </div>
              ) : null}

              {turnState.isLoading ? <p className="text-muted text-sm">{t('contracts.aiAssistant.thinking')}</p> : null}
            </div>
            <div className="border-line space-y-2 border-t p-3">
              {statusPending ? <Alert tone="info">{t('contracts.aiAssistant.checking')}</Alert> : null}
              {!statusPending && statusQuery.isSuccess && !openaiReady ? (
                <Alert tone="warning">{t('contracts.aiAssistant.notConfigured')}</Alert>
              ) : null}
              {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setOcrKind('identity')}>
                  {t('contracts.aiAssistant.uploadId')}
                </Button>
                <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setOcrKind('license')}>
                  {t('contracts.aiAssistant.uploadLicense')}
                </Button>
                <p className="text-muted self-center text-xs">{t('contracts.aiAssistant.uploadHint')}</p>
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
                  <div key={row.key} className="grid gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted text-xs font-medium">{row.label}</dt>
                      <button
                        type="button"
                        className="text-brand text-xs"
                        disabled={busy}
                        onClick={() => void editCapturedField(row.key)}
                      >
                        {t('contracts.aiAssistant.edit')}
                      </button>
                    </div>
                    <dd className="font-medium break-words" dir="ltr">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-muted text-sm">{t('contracts.aiAssistant.draftEmpty')}</p>
            )}
            {pricing ? (
              <div className="border-line bg-canvas grid gap-2 rounded-xl border p-3 text-sm" aria-live="polite">
                <p className="text-xs font-semibold tracking-wide uppercase">{t('contracts.aiAssistant.pricing.title')}</p>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">
                    {t('contracts.aiAssistant.pricing.rental', {
                      units: String(pricing.rentalUnits),
                      unit: pricing.billingFrequency,
                    })}
                  </span>
                  <span className="font-medium tabular-nums" dir="ltr">
                    {money(Number(pricing.rentalAmount))} {CURRENCY}
                  </span>
                </div>
                {Number(pricing.extrasTotal) > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.pricing.addons')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(Number(pricing.extrasTotal))} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                {Number(pricing.discount) > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.fields.discount')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(Number(pricing.discount))} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">{t('contracts.aiAssistant.pricing.net')}</span>
                  <span className="font-medium tabular-nums" dir="ltr">
                    {money(Number(pricing.netAmount))} {CURRENCY}
                  </span>
                </div>
                {Number(pricing.vatAmount) > 0 ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted">{t('contracts.aiAssistant.pricing.vat')}</span>
                    <span className="font-medium tabular-nums" dir="ltr">
                      {money(Number(pricing.vatAmount))} {CURRENCY}
                    </span>
                  </div>
                ) : null}
                <div className="border-line flex items-center justify-between gap-3 border-t pt-2">
                  <span className="font-semibold">{t('contracts.aiAssistant.pricing.total')}</span>
                  <span className="text-brand font-semibold tabular-nums" dir="ltr">
                    {money(Number(pricing.grandTotal))} {CURRENCY}
                  </span>
                </div>
              </div>
            ) : null}
            {readyToCreate ? (
              <div className="border-line grid gap-1 rounded-xl border p-3 text-sm">
                <p className="text-xs font-semibold tracking-wide uppercase">{t('contracts.aiAssistant.reviewTitle')}</p>
                <p>
                  {[draft.customerName, draft.customerNumber, displayPhone(draft.customerPhone), draft.customerEmail]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {draft.billingAddress ? <p>{draft.billingAddress}</p> : null}
                <p>{draft.driverName}</p>
                <p>{[draft.vehiclePlate, draft.vehicleName].filter(Boolean).join(' · ')}</p>
                <p>
                  {formatAssistantInstant(draft.startsAt, locale)} →{' '}
                  {formatAssistantInstant(draft.endsAt, locale)}
                </p>
                <p>
                  {draft.dailyRate} · {draft.rentalPeriod}
                </p>
                <p>{draft.paymentConfirmed ? draft.advanceMethod : null}</p>
              </div>
            ) : null}
            {missingFields.length ? (
              <p className="text-muted text-xs">{t('contracts.aiAssistant.missing', { fields: missingFields.join(', ') })}</p>
            ) : null}
            {readyToCreate ? <Alert tone="success">{t('contracts.aiAssistant.ready')}</Alert> : null}
          </aside>
        </div>
      </Modal>

      <ContractDocumentOcrDialog
        open={ocrKind != null}
        kind={ocrKind ?? 'identity'}
        onClose={() => setOcrKind(null)}
        onApply={(result) => {
          applyIdentityOcr(result)
        }}
      />
    </>
  )
}
