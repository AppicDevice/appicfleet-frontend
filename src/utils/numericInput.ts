/** Keep digits only (counts, mileage, seat counts). */
export function sanitizeIntegerInput(value: string): string {
  return value.replace(/\D/g, '')
}

/** Keep digits and at most one decimal point (money, rates, fees). */
export function sanitizeDecimalInput(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '')
  const dot = cleaned.indexOf('.')
  if (dot === -1) return cleaned
  return `${cleaned.slice(0, dot + 1)}${cleaned.slice(dot + 1).replace(/\./g, '')}`
}

/**
 * Signed decimal for credits/surcharges (e.g. vehicle replacement adjustment).
 * Allows an optional leading `-`, digits, and at most one `.`.
 */
export function sanitizeSignedDecimalInput(value: string): string {
  const negative = value.trimStart().startsWith('-')
  const body = sanitizeDecimalInput(negative ? value.replace('-', '') : value)
  if (negative) return body ? `-${body}` : '-'
  return body
}

export type NumericInputMode = 'decimal' | 'integer' | 'signed-decimal'

export function sanitizeNumericInput(value: string, mode: NumericInputMode): string {
  if (mode === 'integer') return sanitizeIntegerInput(value)
  if (mode === 'signed-decimal') return sanitizeSignedDecimalInput(value)
  return sanitizeDecimalInput(value)
}
