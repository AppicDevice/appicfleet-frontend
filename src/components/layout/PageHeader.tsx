import type { ReactNode } from 'react'
import { BackLink } from '@/components/navigation/BackLink'
import { cn } from '@/utils/cn'

export function PageHeader({
  title,
  description,
  action,
  secondaryActions,
  status,
  back,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  secondaryActions?: ReactNode
  status?: ReactNode
  /** Vehicle-style arrow back link shown above the title on detail/sub pages. */
  back?: { to: string; label: string }
  className?: string
}) {
  return (
    <header className={cn('grid gap-3', className)}>
      {back ? <BackLink to={back.to} label={back.label} /> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-ink text-2xl font-semibold tracking-tight">{title}</h1>
            {status}
          </div>
          {description ? (
            <p className="text-muted mt-1 max-w-2xl text-sm leading-relaxed">{description}</p>
          ) : null}
        </div>
        {action || secondaryActions ? (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {secondaryActions}
            {action}
          </div>
        ) : null}
      </div>
    </header>
  )
}
