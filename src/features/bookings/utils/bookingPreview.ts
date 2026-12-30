import type { Addon } from '@/features/addons/schemas/addon.schema'
import { resolveAddonFeeForPeriod } from '@/features/addons/utils/addonPeriodFee'
import { applyVat, money, toNumber, VAT_RATE } from '@/features/contracts/utils/contractPricing'

const MS_PER_DAY = 24 * 60 * 60 * 1000

export type BookingAddonSelection = {
  code: string
  qty: number
}

export type BookingPreviewLine = {
  code: string
  name: string
  qty: number
  fee: string
  amount: string
  oneTime: boolean
}

export function billableDays(startsAt: string, endsAt: string): number {
  const span = new Date(endsAt).getTime() - new Date(startsAt).getTime()
  if (!(span > 0)) return 0
  return Math.max(1, Math.ceil(span / MS_PER_DAY))
}

export function addonIsOneTime(addon: Addon): boolean {
  return addon.chargeType === 'address_fee' || addon.chargeType === 'fixed' || addon.chargeType === 'none'
}

export function quoteBookingPreview(input: {
  dailyRate?: string
  currency?: string
  startsAt: string
  endsAt: string
  addons: Addon[]
  selections: BookingAddonSelection[]
  addVat: boolean
  amountContainsVat: boolean
}) {
  const days = billableDays(input.startsAt, input.endsAt)
  const rate = toNumber(input.dailyRate ?? '')
  const rental = rate * days
  const byCode = new Map(input.addons.map((row) => [row.code, row]))
  const lines: BookingPreviewLine[] = []
  let extras = 0

  for (const selection of input.selections) {
    const addon = byCode.get(selection.code)
    if (!addon) continue
    const qty = Math.max(1, Math.trunc(selection.qty || 1))
    const fee = resolveAddonFeeForPeriod(addon, 'daily') ?? 0
    const oneTime = addonIsOneTime(addon)
    const amount = oneTime ? fee * qty : fee * days * qty
    extras += amount
    lines.push({
      code: addon.code,
      name: addon.name,
      qty,
      fee: money(fee),
      amount: money(amount),
      oneTime,
    })
  }

  const taxable = rental + extras
  const priced = applyVat(
    taxable,
    {
      addVat: input.addVat,
      amountContainsVat: input.amountContainsVat,
    },
    VAT_RATE * 100,
  )

  return {
    days,
    currency: input.currency || 'AED',
    dailyRate: money(rate),
    rental: money(rental),
    extrasTotal: money(extras),
    lines,
    net: money(priced.net),
    vat: money(priced.vat),
    total: money(priced.total),
  }
}
