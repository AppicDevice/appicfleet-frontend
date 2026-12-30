import { useEffect, useState } from 'react'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { useLazyLookupFinancialOperationQuery } from '@/features/finance/api/financialOperationsApi'
import {
  clearFinancialIdempotencyKey,
} from '@/features/finance/utils/financialIdempotency'
import {
  isUnknownFinancialOutcome,
  reconcileFinancialOperation,
} from '@/features/finance/utils/reconcileFinancialAction'
import type { FinancialOperation } from '@/features/finance/schemas/financialOperation.schema'

export function useReconciledFinancialAction(input: {
  operationType: string
  sourceId: string
  refetch: () => Promise<{ data?: { status?: string; documentNumber?: string; accountingJournalId?: string } }>
  isPosted: (status?: string, document?: { status?: string; accountingJournalId?: string }) => boolean
}) {
  const { t } = useTranslation()
  const [lookup] = useLazyLookupFinancialOperationQuery()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [tone, setTone] = useState<'danger' | 'warning' | 'success'>('danger')
  const [confirmation, setConfirmation] = useState<FinancialOperation | null>(null)

  useEffect(() => {
    if (!input.sourceId) return
    let cancelled = false
    void lookup({ operationType: input.operationType, sourceId: input.sourceId })
      .unwrap()
      .then(async (operation) => {
        if (cancelled || operation.status !== 'processing') return
        setBusy(true)
        setTone('warning')
        setMessage('errors.outcomeUnknown')
        const outcome = await reconcileFinancialOperation({
          lookup: () =>
            lookup({ operationType: input.operationType, sourceId: input.sourceId }).unwrap(),
          refetchDocument: async () => {
            const refreshed = await input.refetch()
            return refreshed.data
          },
          isComplete: (document, current) =>
            input.isPosted(document?.status, document) || current.status === 'completed',
        })
        if (cancelled) return
        if (outcome.kind === 'completed') {
          setConfirmation(outcome.operation ?? null)
          setTone('success')
          setMessage(
            t('finance.posting.confirmed', {
              number: outcome.operation?.documentNumber ?? input.sourceId,
              status: outcome.operation?.documentStatus ?? 'posted',
              journal: outcome.operation?.journalNumber ?? outcome.operation?.journalId ?? '—',
            }),
          )
          clearFinancialIdempotencyKey(input.operationType, input.sourceId)
        }
        setBusy(false)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [input.operationType, input.sourceId])

  async function run(submit: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    setConfirmation(null)
    try {
      await submit()
      const refreshed = await input.refetch()
      let operation: FinancialOperation | undefined
      try {
        operation = await lookup({
          operationType: input.operationType,
          sourceId: input.sourceId,
        }).unwrap()
      } catch {
        operation = undefined
      }
      setConfirmation(operation ?? null)
      setTone('success')
      setMessage(
        t('finance.posting.confirmed', {
          number: operation?.documentNumber ?? refreshed.data?.documentNumber ?? input.sourceId,
          status: operation?.documentStatus ?? refreshed.data?.status ?? 'posted',
          journal:
            operation?.journalNumber ??
            operation?.journalId ??
            refreshed.data?.accountingJournalId ??
            '—',
        }),
      )
      clearFinancialIdempotencyKey(input.operationType, input.sourceId)
    } catch (caught) {
      if (!isUnknownFinancialOutcome(caught)) {
        setTone('danger')
        setMessage(normalizeApiError(caught).message)
        return
      }
      setTone('warning')
      setMessage('errors.outcomeUnknown')
      const outcome = await reconcileFinancialOperation({
        lookup: () =>
          lookup({ operationType: input.operationType, sourceId: input.sourceId }).unwrap(),
        refetchDocument: async () => {
          const refreshed = await input.refetch()
          return refreshed.data
        },
        isComplete: (document, operation) =>
          input.isPosted(document?.status, document) || operation.status === 'completed',
      })
      if (outcome.kind === 'completed') {
        setConfirmation(outcome.operation ?? null)
        setTone('success')
        setMessage(
          t('finance.posting.confirmed', {
            number: outcome.operation?.documentNumber ?? input.sourceId,
            status: outcome.operation?.documentStatus ?? 'posted',
            journal: outcome.operation?.journalNumber ?? outcome.operation?.journalId ?? '—',
          }),
        )
        clearFinancialIdempotencyKey(input.operationType, input.sourceId)
        return
      }
      if (outcome.kind === 'failed') {
        setTone('danger')
        setMessage(outcome.message)
        return
      }
      setTone('warning')
      setMessage('errors.outcomeUnknown')
    } finally {
      setBusy(false)
    }
  }

  return { busy, message, tone, confirmation, run }
}
