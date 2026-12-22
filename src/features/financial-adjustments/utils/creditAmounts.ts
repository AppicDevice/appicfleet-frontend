const MONEY_PATTERN = /^\d{1,12}(\.\d{1,2})?$/

export function isMoneyInput(value: string): boolean {
  return MONEY_PATTERN.test(value.trim())
}

export function toCents(value: string): bigint | null {
  const trimmed = value.trim()
  if (!MONEY_PATTERN.test(trimmed)) return null
  const [whole = '0', fraction = ''] = trimmed.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2))
}

export function fromCents(cents: bigint): string {
  const negative = cents < 0n
  const absolute = negative ? -cents : cents
  const whole = absolute / 100n
  const fraction = (absolute % 100n).toString().padStart(2, '0')
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`
}

export function compareMoneyInput(left: string, right: string): number | null {
  const a = toCents(left)
  const b = toCents(right)
  if (a == null || b == null) return null
  if (a === b) return 0
  return a > b ? 1 : -1
}

export function addMoneyInput(left: string, right: string): string {
  return fromCents((toCents(left) ?? 0n) + (toCents(right) ?? 0n))
}

export function creditExceedsRemaining(requested: string, remaining: string): boolean {
  const comparison = compareMoneyInput(requested, remaining)
  return comparison == null || comparison > 0
}

export function splitInclusiveCredit(total: string, taxRatePercent: string): {
  taxableAmount: string
  vatAmount: string
  totalAmount: string
} {
  const gross = toCents(total)
  const rate = toCents(taxRatePercent)
  if (gross == null) return { taxableAmount: '0.00', vatAmount: '0.00', totalAmount: '0.00' }
  if (rate == null || rate === 0n || gross === 0n) {
    return { taxableAmount: fromCents(gross), vatAmount: '0.00', totalAmount: fromCents(gross) }
  }
  const taxable = (gross * 10000n + (10000n + rate) / 2n) / (10000n + rate)
  return {
    taxableAmount: fromCents(taxable),
    vatAmount: fromCents(gross - taxable),
    totalAmount: fromCents(gross),
  }
}

export function splitExclusiveCharge(amount: string, taxRatePercent: string): {
  taxableAmount: string
  vatAmount: string
  totalAmount: string
} {
  const taxable = toCents(amount)
  const rate = toCents(taxRatePercent)
  if (taxable == null) return { taxableAmount: '0.00', vatAmount: '0.00', totalAmount: '0.00' }
  if (rate == null || rate === 0n) {
    return { taxableAmount: fromCents(taxable), vatAmount: '0.00', totalAmount: fromCents(taxable) }
  }
  const vat = (taxable * rate + 5000n) / 10000n
  return {
    taxableAmount: fromCents(taxable),
    vatAmount: fromCents(vat),
    totalAmount: fromCents(taxable + vat),
  }
}
