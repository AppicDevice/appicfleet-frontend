import { resolveAddonFeeString } from '@/features/addons/utils/addonPeriodFee'
import {
  extensionPeriodMultiplier,
  toNumber,
  type RentalPeriod,
} from '@/features/contracts/utils/contractPricing'

type CustomAddonRow = {
  enabled?: boolean
  fee?: string
  qty?: string
  oneTime?: boolean
}

type CatalogFees = {
  dailyFee?: number | null
  weeklyFee?: number | null
  monthlyFee?: number | null
  defaultFee?: number | null
  chargeType?: string
}

type CatalogHints = {
  babySeats?: CatalogFees | null
  insurance?: CatalogFees | null
  protectionOptions?: Array<{ value: string } & CatalogFees>
  customExtras?: Array<{ code: string; chargeType?: string } & CatalogFees>
}

/**
 * Recurring add-on / protection totals for an extension window.
 * Prefers catalog fees for the selected rental period; falls back to fees stored on the contract.
 * Period fees are pro-rated by calendar days (monthly ÷30, weekly ÷7, daily × days).
 * Skips one-time delivery/address fees. VAT is applied by the caller on the combined total.
 */
export function extensionAddonsTotalFromDetails(
  details: Record<string, unknown> | undefined,
  calendarDays: number,
  period: RentalPeriod,
  catalog?: CatalogHints,
): number {
  if (!details) return 0
  const billUnits = extensionPeriodMultiplier(calendarDays, period)

  const babyCatalog = catalog?.babySeats
    ? resolveAddonFeeString(catalog.babySeats, period)
    : ''
  const babySeats =
    details.babySeats === true
      ? toNumber(String(babyCatalog || details.babySeatFee || '0')) *
        Math.max(1, toNumber(String(details.babySeatCount ?? '1')) || 1) *
        billUnits
      : 0

  const insuranceCatalog = catalog?.insurance
    ? resolveAddonFeeString(catalog.insurance, period)
    : ''
  const insurance =
    details.insurance === true
      ? toNumber(String(insuranceCatalog || details.insuranceFee || '0')) * billUnits
      : 0

  const protection = Array.isArray(details.protection) ? details.protection : []
  const protectionFees =
    details.protectionFees && typeof details.protectionFees === 'object'
      ? (details.protectionFees as Record<string, unknown>)
      : {}
  const protectionTotal = protection.reduce((sum, code) => {
    const key = String(code)
    const override = protectionFees[key] ?? protectionFees[key.toUpperCase()]
    const option = catalog?.protectionOptions?.find(
      (row) => row.value === key || row.value.toUpperCase() === key.toUpperCase(),
    )
    const catalogFee = option ? resolveAddonFeeString(option, period) : ''
    const fee = toNumber(String(override ?? catalogFee ?? '0'))
    return sum + fee * billUnits
  }, 0)

  const customAddons =
    details.customAddons && typeof details.customAddons === 'object'
      ? (details.customAddons as Record<string, CustomAddonRow>)
      : {}
  const customTotal = Object.entries(customAddons).reduce((sum, [code, row]) => {
    if (!row?.enabled) return sum
    const catalogItem = catalog?.customExtras?.find(
      (item) => item.code.toUpperCase() === code.toUpperCase(),
    )
    const oneTime = row.oneTime || catalogItem?.chargeType === 'address_fee'
    if (oneTime) return sum
    const catalogFee = catalogItem ? resolveAddonFeeString(catalogItem, period) : ''
    const qty = Math.max(1, toNumber(row.qty || '1') || 1)
    return sum + toNumber(String(catalogFee || row.fee || '0')) * qty * billUnits
  }, 0)

  // Delivery / address fees are one-shot on the original contract — not rebilled on extend.
  return babySeats + insurance + protectionTotal + customTotal
}
