import { normalizeApiError } from '@/lib/api/apiError'
import type { FinancialOperation } from '@/features/finance/schemas/financialOperation.schema'

export type FinancialReconcileOutcome =
  | { kind: 'completed'; operation?: FinancialOperation }
  | { kind: 'failed'; message: string }
  | { kind: 'unknown'; message: string }

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function isUnknownFinancialOutcome(error: unknown) {
  const normalized = normalizeApiError(error)
  return (
    normalized.status === 'TIMEOUT' ||
    normalized.status === 'NETWORK' ||
    normalized.code === 'OPERATION_IN_PROGRESS' ||
    (normalized.status === 409 && /still being processed|already being processed/i.test(normalized.message))
  )
}

export async function reconcileFinancialOperation(input: {
  lookup: () => Promise<FinancialOperation>
  refetchDocument: () => Promise<{ status?: string } | undefined>
  isComplete: (document: { status?: string } | undefined, operation: FinancialOperation) => boolean
  attempts?: number
}): Promise<FinancialReconcileOutcome> {
  const attempts = input.attempts ?? 12
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const [operation, document] = await Promise.all([input.lookup(), input.refetchDocument()])
      if (operation.status === 'completed' || input.isComplete(document, operation)) {
        return { kind: 'completed', operation }
      }
      if (operation.status === 'failed') {
        return { kind: 'failed', message: operation.errorMessage ?? 'errors.http409' }
      }
    } catch {
      // Keep polling; the original request may still be committing.
    }
    await sleep(750)
  }
  return { kind: 'unknown', message: 'errors.outcomeUnknown' }
}
