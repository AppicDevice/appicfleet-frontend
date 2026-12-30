/** Inclusive VAT portion for a configured percent, e.g. 5 → 5/105. */
export function vatPortion(ratePercent: number): number {
  const rate = Number.isFinite(ratePercent) ? Math.max(0, ratePercent) : 0
  return rate === 0 ? 0 : rate / (100 + rate)
}

/** Legacy display helpers for screens that have not yet loaded the configured rate. */
export const VAT_RATE = 0.05
export const VAT_PORTION = 5 / 105

export type RentalPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'

export const toNumber = (value: string): number => {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export const money = (value: number): string => (Math.round(value * 100) / 100).toFixed(2)

function toCents(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100)
}

function fromCents(cents: number): number {
  return cents / 100
}

export function resolveCustomPeriodDays(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isInteger(parsed) || parsed < 1) return 1
  return parsed
}

/** How many billing units a rental of `days` covers (ceil leftover days). */
export function periodUnits(days: number, period: RentalPeriod, customPeriodDays = 1): number {
  if (days <= 0) return 0
  if (period === 'weekly') return Math.ceil(days / 7)
  if (period === 'monthly') return Math.ceil(days / 30)
  if (period === 'yearly') return Math.ceil(days / 365)
  if (period === 'custom') return Math.ceil(days / resolveCustomPeriodDays(customPeriodDays))
  return days
}

/** Day divisor for pro-rata extensions (weekly ÷7, monthly ÷30, yearly ÷365). */
export function periodDayBasis(period: RentalPeriod, customPeriodDays = 1): number {
  if (period === 'weekly') return 7
  if (period === 'monthly') return 30
  if (period === 'yearly') return 365
  if (period === 'custom') return resolveCustomPeriodDays(customPeriodDays)
  return 1
}

/** Half-up `amount × numerator / denominator` in cents. Example: 960 × 10 / 7 → 1371.43. */
export function prorateMoneyByCount(amount: number, numerator: number, denominator: number): number {
  if (!(numerator > 0) || !(denominator > 0) || !Number.isFinite(amount)) return 0
  return fromCents(Math.round((toCents(amount) * numerator) / denominator))
}

/**
 * Period rate × calendar days using the prorated policy.
 * Daily: rate × days. Other periods: half-up(rate × days / basis).
 */
export function periodAmountForDays(
  rate: number,
  calendarDays: number,
  period: RentalPeriod,
  customPeriodDays = 1,
): number {
  const days = Math.max(0, calendarDays)
  if (!(rate > 0) || !Number.isFinite(rate) || days <= 0) return 0
  if (period === 'daily') return fromCents(toCents(rate) * days)
  return prorateMoneyByCount(rate, days, periodDayBasis(period, customPeriodDays))
}

/** Recurring period fee for an original rental window. */
export function periodFeeForWindow(
  rate: number,
  calendarDays: number,
  period: RentalPeriod,
  applyProratedRental: boolean,
  customPeriodDays = 1,
): number {
  const days = Math.max(0, calendarDays)
  if (!(rate > 0) || !Number.isFinite(rate) || days <= 0) return 0
  if (applyProratedRental) return periodAmountForDays(rate, days, period, customPeriodDays)
  const units = Math.max(1, periodUnits(days, period, customPeriodDays) || 1)
  return fromCents(toCents(rate) * units)
}

/**
 * Extension rental from a period unit price × calendar days.
 * Half-up cents: weekly 960 for 10 days → 1371.43.
 */
export function extensionRentalAmount(
  rate: number,
  calendarDays: number,
  period: RentalPeriod,
  customPeriodDays = 1,
): number {
  return periodAmountForDays(rate, Math.max(1, calendarDays), period, customPeriodDays)
}

/** Multiplier to apply a period fee across an extension window (fee × result). */
export function extensionPeriodMultiplier(
  calendarDays: number,
  period: RentalPeriod,
  customPeriodDays = 1,
): number {
  const days = Math.max(1, calendarDays)
  if (period === 'daily') return days
  return days / periodDayBasis(period, customPeriodDays)
}

type VatFlags = {
  addVat: boolean
  amountContainsVat: boolean
}

function splitInclusive(gross: number, ratePercent: number): { net: number; vat: number } {
  const grossCents = toCents(gross)
  const rate = Number.isFinite(ratePercent) ? Math.max(0, ratePercent) : 0
  if (rate === 0) return { net: fromCents(grossCents), vat: 0 }
  const denom = 10000 + Math.round(rate * 100)
  const taxableCents = Math.round((grossCents * 10000) / denom)
  return { net: fromCents(taxableCents), vat: fromCents(grossCents - taxableCents) }
}

/**
 * Apply VAT to a taxable total (rental + add-ons) using the configured rate.
 * Including VAT: vat extracted with half-up cents; total = amount.
 * Add VAT: vat = rate% half-up; total = amount + vat.
 */
export function applyVat(
  amount: number,
  { addVat, amountContainsVat }: VatFlags,
  vatRatePercent = 0,
) {
  const base = Number.isFinite(amount) ? amount : 0
  const rate = Number.isFinite(vatRatePercent) ? Math.max(0, vatRatePercent) : 0
  if (amountContainsVat) {
    const split = splitInclusive(base, rate)
    return { net: split.net, vat: split.vat, total: base }
  }
  if (!addVat || rate === 0) return { net: base, vat: 0, total: base }
  const vat = fromCents(Math.round(toCents(base) * (rate / 100)))
  return { net: base, vat, total: fromCents(toCents(base) + toCents(vat)) }
}

type PricingInput = {
  rate: number
  units: number
  amountOverride: string
  addVat: boolean
  amountContainsVat: boolean
  /** When set, used instead of rate × units (prorated original rentals). */
  baseRental?: number
  vatRatePercent?: number
}

export function computePricing({
  rate,
  units,
  amountOverride,
  addVat,
  amountContainsVat,
  baseRental: providedBase,
  vatRatePercent = 0,
}: PricingInput) {
  const baseRental =
    providedBase != null && Number.isFinite(providedBase)
      ? providedBase
      : fromCents(toCents(rate) * Math.max(0, Math.trunc(units)))
  const override = (amountOverride ?? '').trim()
  const amount = override === '' ? baseRental : toNumber(override)
  const priced = applyVat(amount, { addVat, amountContainsVat }, vatRatePercent)
  return { baseRental, amount, ...priced }
}

type ContractTotalsInput = PricingInput & {
  extrasTotal?: number
}

export function computeContractTotals({
  rate,
  units,
  amountOverride,
  extrasTotal = 0,
  addVat,
  amountContainsVat,
  baseRental: providedBase,
  vatRatePercent = 0,
}: ContractTotalsInput) {
  const baseRental =
    providedBase != null && Number.isFinite(providedBase)
      ? providedBase
      : fromCents(toCents(rate) * Math.max(0, Math.trunc(units)))
  const override = (amountOverride ?? '').trim()
  const rentalAmount = override === '' ? baseRental : toNumber(override)
  const extras = Number.isFinite(extrasTotal) ? Math.max(0, extrasTotal) : 0
  const taxableBase = fromCents(toCents(rentalAmount) + toCents(extras))
  const priced = applyVat(taxableBase, { addVat, amountContainsVat }, vatRatePercent)
  return {
    baseRental,
    rentalAmount,
    extrasTotal: extras,
    taxableBase,
    ...priced,
  }
}
