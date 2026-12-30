/**
 * Client-side preview of replacement rental allocation.
 * Backend `quoteReplacementBilling` is authoritative for charging.
 */
import {
  extensionRentalAmount,
  money,
  periodDayBasis,
  periodUnits,
  toNumber,
  type RentalPeriod,
} from '@/features/contracts/utils/contractPricing'

export type ReplacementBillingMethod = 'adjust_amount' | 'additional_amount' | 'recalculate'
export type AdditionalCalcType = 'fixed' | 'daily' | 'weekly' | 'monthly'

const MS_PER_DAY = 24 * 60 * 60 * 1000

export function chargeableDaysBetween(startsAt: string | Date, endsAt: string | Date): number {
  const start = typeof startsAt === 'string' ? Date.parse(startsAt) : startsAt.getTime()
  const end = typeof endsAt === 'string' ? Date.parse(endsAt) : endsAt.getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.max(1, Math.ceil((end - start) / MS_PER_DAY))
}

/** Match backend allocateMoneyByDays (integer cents, remainder on first days). */
function allocateByDays(total: number, totalDays: number, takeDays: number): number {
  if (!(totalDays > 0) || takeDays <= 0) return 0
  if (takeDays >= totalDays) return total
  const cents = Math.round(total * 100)
  const base = Math.floor(cents / totalDays)
  const remainder = cents % totalDays
  const extra = Math.min(takeDays, remainder)
  return (base * takeDays + extra) / 100
}

export type ReplacementPricingSegment = {
  startsAt: string
  endsAt: string
  unitRate: string
  rentalPeriod?: string
  agreedAmount?: string
}

export type ReplacementBillingPreviewInput = {
  billingMethod: ReplacementBillingMethod
  contractStartsAt: string
  contractEndsAt: string
  occurredAt: string
  originalRentalAmount: number
  originalUnitRate: number
  rentalPeriod: RentalPeriod
  replacementUnitRate: number
  additionalCalcType: AdditionalCalcType
  additionalAmount: number
  addVat: boolean
  amountContainsVat: boolean
  otherChargesTotal: number
  segments?: ReplacementPricingSegment[]
}

export type ReplacementBillingPreview = {
  totalDays: number
  previousDays: number
  remainingDays: number
  previousAllocation: number
  replacementAllocation: number
  revisedRental: number
  additionalRental: number
  creditAmount: number
  vatOnDelta: number
  newInvoiceAmount: number
  otherChargesTotal: number
  outstandingPreview: number
}

export function previewReplacementBilling(input: ReplacementBillingPreviewInput): ReplacementBillingPreview {
  const totalDays = chargeableDaysBetween(input.contractStartsAt, input.contractEndsAt)
  const previousDays = Math.min(
    totalDays,
    chargeableDaysBetween(input.contractStartsAt, input.occurredAt),
  )
  const remainingDays = Math.max(0, totalDays - previousDays)
  const original = Math.max(0, input.originalRentalAmount)
  const period = input.rentalPeriod

  let previousAllocation = 0
  let replacementAllocation = 0
  let revised = original
  let additional = 0
  let credit = 0

  if (input.billingMethod === 'adjust_amount') {
    previousAllocation = allocateByDays(original, totalDays, previousDays)
    replacementAllocation = Math.round((original - previousAllocation) * 100) / 100
    revised = original
  } else if (input.billingMethod === 'additional_amount') {
    previousAllocation = allocateByDays(original, totalDays, previousDays)
    replacementAllocation = Math.round((original - previousAllocation) * 100) / 100
    if (input.additionalCalcType === 'fixed') {
      additional = Math.max(0, input.additionalAmount)
    } else {
      const ratePeriod: RentalPeriod =
        input.additionalCalcType === 'weekly'
          ? 'weekly'
          : input.additionalCalcType === 'monthly'
            ? 'monthly'
            : 'daily'
      additional = extensionRentalAmount(Math.max(0, input.additionalAmount), remainingDays, ratePeriod)
    }
    revised = original + additional
  } else if (input.segments?.length) {
    const occurred = Date.parse(input.occurredAt)
    previousAllocation = 0
    for (const segment of input.segments) {
      const start = Date.parse(segment.startsAt)
      const end = Date.parse(segment.endsAt)
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
      const days = Math.max(1, Math.ceil((end - start) / MS_PER_DAY))
      const ratePeriod = (segment.rentalPeriod as RentalPeriod) || period
      if (end <= occurred) {
        previousAllocation += segment.agreedAmount
          ? toNumber(segment.agreedAmount)
          : extensionRentalAmount(toNumber(segment.unitRate), days, ratePeriod)
        continue
      }
      if (start >= occurred) continue
      const elapsedDays = Math.min(days, Math.max(1, Math.ceil((occurred - start) / MS_PER_DAY)))
      previousAllocation += segment.agreedAmount
        ? allocateByDays(toNumber(segment.agreedAmount), days, elapsedDays)
        : extensionRentalAmount(toNumber(segment.unitRate), elapsedDays, ratePeriod)
    }
    previousAllocation = Math.round(previousAllocation * 100) / 100
    replacementAllocation = extensionRentalAmount(input.replacementUnitRate, remainingDays, period)
    revised = Math.round((previousAllocation + replacementAllocation) * 100) / 100
    if (revised > original) additional = Math.round((revised - original) * 100) / 100
    else if (revised < original) credit = Math.round((original - revised) * 100) / 100
  } else {
    previousAllocation = extensionRentalAmount(input.originalUnitRate, previousDays, period)
    replacementAllocation = extensionRentalAmount(
      input.replacementUnitRate,
      remainingDays,
      period,
    )
    revised = Math.round((previousAllocation + replacementAllocation) * 100) / 100
    if (revised > original) additional = Math.round((revised - original) * 100) / 100
    else if (revised < original) credit = Math.round((original - revised) * 100) / 100
  }

  const delta = additional > 0 ? additional : 0
  let vatOnDelta = 0
  if (delta > 0 && input.addVat && !input.amountContainsVat) vatOnDelta = delta * 0.05
  if (delta > 0 && input.amountContainsVat) {
    vatOnDelta = delta * (5 / 105)
  }
  const newInvoice =
    delta > 0 ? (input.amountContainsVat ? delta : delta + vatOnDelta) : 0

  return {
    totalDays,
    previousDays,
    remainingDays,
    previousAllocation,
    replacementAllocation,
    revisedRental: revised,
    additionalRental: additional,
    creditAmount: credit,
    vatOnDelta: Math.round(vatOnDelta * 100) / 100,
    newInvoiceAmount: Math.round(newInvoice * 100) / 100,
    otherChargesTotal: Math.max(0, input.otherChargesTotal),
    outstandingPreview: Math.round((additional + input.otherChargesTotal + (input.addVat && !input.amountContainsVat ? vatOnDelta : 0) - credit) * 100) / 100,
  }
}

export function resolveOriginalRentalFromDetails(
  details: Record<string, unknown> | undefined,
  fallbackDays: number,
  period: RentalPeriod,
): number {
  if (!details) return 0
  const pricing = details.replacementPricing
  if (pricing && typeof pricing === 'object' && 'obligationNet' in pricing) {
    const obligation = toNumber(String((pricing as { obligationNet?: unknown }).obligationNet ?? ''))
    if (obligation > 0) return obligation
  }
  const obligation = toNumber(String(details.rentalObligationNet ?? ''))
  if (obligation > 0) return obligation
  const originalNet = toNumber(String(details.originalNetAmount ?? ''))
  if (originalNet > 0) return originalNet
  const replacementAlreadyApplied =
    details.replacementBillingMethod != null || details.replacementRevisedRental != null
  const override = toNumber(String(details.amountOverride ?? ''))
  if (!replacementAlreadyApplied && override > 0) return override
  const amount = toNumber(String(details.amount ?? ''))
  if (amount > 0) return amount
  const rate = toNumber(String(details.originalDailyRate ?? details.dailyRate ?? ''))
  if (rate > 0) return extensionRentalAmount(rate, Math.max(1, fallbackDays), period)
  return 0
}

export { money, periodUnits, periodDayBasis, toNumber }
