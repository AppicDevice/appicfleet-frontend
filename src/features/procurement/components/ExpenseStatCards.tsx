import type { ReactNode } from 'react'
import { CheckCircleIcon, FleetIcon, WrenchIcon } from '@/components/ui/icons'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

export type ExpenseStatsSummary = {
  total: number
  paid: number
  pending: number
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: number
  icon: ReactNode
  tone: 'up' | 'down'
}) {
  return (
    <article className="border-line bg-surface shadow-card relative overflow-hidden rounded-2xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted text-sm">{label}</p>
          <p className="text-ink mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        </div>
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            tone === 'up' ? 'bg-brand-soft text-brand' : 'bg-control text-muted',
          )}
        >
          {icon}
        </div>
      </div>
    </article>
  )
}

export function ExpenseStatCards({
  stats,
  isLoading,
}: {
  stats?: ExpenseStatsSummary
  isLoading?: boolean
}) {
  const { t } = useTranslation()
  const values = stats ?? { total: 0, paid: 0, pending: 0 }

  return (
    <div
      className={cn(
        'grid gap-3 sm:grid-cols-3',
        isLoading && 'opacity-70',
      )}
    >
      <StatCard
        label={t('procurement.expenses.stats.total')}
        value={values.total}
        icon={<FleetIcon className="size-5" />}
        tone="up"
      />
      <StatCard
        label={t('procurement.expenses.stats.paid')}
        value={values.paid}
        icon={<CheckCircleIcon className="size-5" />}
        tone="up"
      />
      <StatCard
        label={t('procurement.expenses.stats.pending')}
        value={values.pending}
        icon={<WrenchIcon className="size-5" />}
        tone="down"
      />
    </div>
  )
}
