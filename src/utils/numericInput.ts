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

export type NumericInputMode = 'decimal' | 'integer'

export function sanitizeNumericInput(value: string, mode: NumericInputMode): string {
  return mode === 'integer' ? sanitizeIntegerInput(value) : sanitizeDecimalInput(value)
}
