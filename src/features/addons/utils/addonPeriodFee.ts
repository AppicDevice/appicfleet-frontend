import type { Addon } from '@/features/addons/schemas/addon.schema'
import type { RentalPeriod } from '@/features/contracts/utils/contractPricing'

export type AddonPeriodFees = {
  dailyFee?: number | null
  weeklyFee?: number | null
  monthlyFee?: number | null
  defaultFee?: number | null
}

function positiveFee(value: number | null | undefined): number | undefined {
  if (value == null) return undefined
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined
}

/** Unit fee for the contract rental period (daily / weekly / monthly). */
export function resolveAddonFeeForPeriod(
  fees: AddonPeriodFees,
  period: RentalPeriod | string | undefined,
): number | undefined {
  const daily = positiveFee(fees.dailyFee) ?? positiveFee(fees.defaultFee)
  const weekly = positiveFee(fees.weeklyFee) ?? daily
  const monthly = positiveFee(fees.monthlyFee) ?? weekly ?? daily
  const key = String(period || 'daily').trim().toLowerCase()
  if (key === 'yearly' || key === 'custom' || key === 'monthly') return monthly
  if (key === 'weekly') return weekly
  return daily
}

export function resolveAddonFeeString(
  fees: AddonPeriodFees | Addon,
  period: RentalPeriod | string | undefined,
): string {
  const amount = resolveAddonFeeForPeriod(fees, period)
  return amount == null ? '' : String(amount)
}
