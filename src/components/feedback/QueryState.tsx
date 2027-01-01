import type { ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingState } from '@/components/feedback/LoadingState'
import { PermissionDeniedState } from '@/components/feedback/PermissionDeniedState'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type QueryStateProps<T> = {
  data: T | null | undefined
  isLoading: boolean
  isFetching?: boolean
  error: unknown
  isEmpty: (data: T) => boolean
  onRetry?: () => void
  emptyTitle: string
  emptyDescription?: string
  skipped?: boolean
  skippedTitle?: string
  skippedDescription?: string
  children: (data: T) => ReactNode
}

export function QueryState<T>({
  data,
  isLoading,
  isFetching = false,
  error,
  isEmpty,
  onRetry,
  emptyTitle,
  emptyDescription,
  skipped = false,
  skippedTitle,
  skippedDescription,
  children,
}: QueryStateProps<T>) {
  const { t, tm } = useTranslation()

  if (skipped) {
    return (
      <EmptyState
        title={skippedTitle ?? emptyTitle}
        description={skippedDescription ?? emptyDescription}
      />
    )
  }

  if (data == null && (isLoading || !error)) {
    return <LoadingState />
  }

  if (data == null && error) {
    const normalized = normalizeApiError(error)
    if (normalized.status === 403) {
      return (
        <div className="grid gap-3">
          <PermissionDeniedState />
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              {t('feedback.retry')}
            </Button>
          ) : null}
        </div>
      )
    }
    return <ErrorState error={error} onRetry={onRetry} />
  }

  if (data == null) return <LoadingState />

  let empty = false
  try {
    empty = isEmpty(data)
  } catch (caught) {
    console.error('QueryState empty check failed:', caught)
    return <ErrorState error={caught} onRetry={onRetry} />
  }

  return (
    <div className="grid gap-4">
      {error ? <Alert tone="danger">{tm(normalizeApiError(error).message)}</Alert> : null}
      {isFetching ? <p className="text-muted text-sm">{t('common.updating')}</p> : null}
      {empty ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        children(data)
      )}
    </div>
  )
}
