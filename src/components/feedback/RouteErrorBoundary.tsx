import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { useTranslation } from '@/i18n'

type RouteErrorBoundaryProps = {
  children: ReactNode
  resetKey?: string
}

type RouteErrorBoundaryState = {
  error?: Error
}

function RouteErrorFallback({
  error,
  onRetry,
}: {
  error: Error
  onRetry: () => void
}) {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className="border-danger/30 bg-danger-soft grid justify-items-start gap-3 rounded-lg border px-5 py-6"
    >
      <div>
        <h2 className="text-danger text-base font-semibold">{t('feedback.pageCrashTitle')}</h2>
        <p className="text-danger mt-1 max-w-lg text-sm">{t('feedback.pageCrashDescription')}</p>
        <p className="text-muted mt-2 max-w-lg break-words text-xs">{error.message}</p>
      </div>
      <Button type="button" variant="secondary" onClick={onRetry}>
        {t('feedback.retry')}
      </Button>
    </div>
  )
}

/** Catches render and lazy-load failures so Accounting/HR pages cannot go completely blank. */
export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page render failed:', error, info.componentStack)
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: undefined })
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <RouteErrorFallback
        error={this.state.error}
        onRetry={() => this.setState({ error: undefined })}
      />
    )
  }
}
