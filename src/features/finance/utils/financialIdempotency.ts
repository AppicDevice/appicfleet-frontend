const PREFIX = 'fleet.financial.idempotency'

export function financialIdempotencyStorageKey(operationType: string, sourceId: string) {
  return `${PREFIX}:${operationType}:${sourceId}`
}

export function financialIdempotencyKey(operationType: string, sourceId: string) {
  const storageKey = financialIdempotencyStorageKey(operationType, sourceId)
  try {
    const existing = sessionStorage.getItem(storageKey)
    if (existing) return existing
    const next = crypto.randomUUID()
    sessionStorage.setItem(storageKey, next)
    return next
  } catch {
    return `${operationType}:${sourceId}`
  }
}

export function clearFinancialIdempotencyKey(operationType: string, sourceId: string) {
  try {
    sessionStorage.removeItem(financialIdempotencyStorageKey(operationType, sourceId))
  } catch {
    // Ignore storage access errors; server-side uniqueness still protects posting.
  }
}

export function financialPostHeaders(operationType: string, sourceId: string) {
  return { 'Idempotency-Key': financialIdempotencyKey(operationType, sourceId) }
}
