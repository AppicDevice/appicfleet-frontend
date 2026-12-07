import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/utils/cn'

/** Electric blue fill from the Appic Fleet V2 KPI reference. */
const FILLED_GRADIENT =
  'linear-gradient(145deg, #3ba3ff 0%, #0773d8 42%, #0557bb 100%)'

export type InteractiveStatItem = {
  label: string
  value: number
  icon: ReactNode
  /** Sparkline direction; defaults to up. */
  tone?: 'up' | 'down'
  share?: string
}

export function shareOf(part: number, total: number): string | undefined {
  if (total <= 0) return undefined
  return `${Math.round((part / total) * 100)}%`
}

function Sparkline({ tone, filled }: { tone: 'up' | 'down'; filled?: boolean }) {
  const reactId = useId().replace(/:/g, '')
  const fillId = `spark-${reactId}`
  const accent = tone === 'up' ? '#3b82f6' : '#f97316'
  return (
    <svg viewBox="0 0 120 40" className="h-10 w-24" aria-hidden>
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d={
          tone === 'up'
            ? 'M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6 L120 40 L0 40 Z'
            : 'M0 12 C20 14, 35 18, 50 22 S75 30, 95 28 S110 32, 120 34 L120 40 L0 40 Z'
        }
        fill={`url(#${fillId})`}
        className={cn(
          'transition-opacity duration-moderate ease-emphasized',
          filled ? 'opacity-0' : 'opacity-100',
        )}
      />
      <path
        d={
          tone === 'up'
            ? 'M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6 L120 40 L0 40 Z'
            : 'M0 12 C20 14, 35 18, 50 22 S75 30, 95 28 S110 32, 120 34 L120 40 L0 40 Z'
        }
        fill="rgba(255,255,255,0.28)"
        className={cn(
          'transition-opacity duration-moderate ease-emphasized',
          filled ? 'opacity-100' : 'opacity-0',
        )}
      />
      <path
        d={
          tone === 'up'
            ? 'M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6'
            : 'M0 12 C20 14, 35 18, 50 22 S75 30, 95 28 S110 32, 120 34'
        }
        fill="none"
        stroke={accent}
        strokeWidth="2"
        strokeLinecap="round"
        className={cn(
          'transition-opacity duration-moderate ease-emphasized',
          filled ? 'opacity-0' : 'opacity-100',
        )}
      />
      <path
        d={
          tone === 'up'
            ? 'M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6'
            : 'M0 12 C20 14, 35 18, 50 22 S75 30, 95 28 S110 32, 120 34'
        }
        fill="none"
        stroke="rgba(255,255,255,0.95)"
        strokeWidth="2"
        strokeLinecap="round"
        className={cn(
          'transition-opacity duration-moderate ease-emphasized',
          filled ? 'opacity-100' : 'opacity-0',
        )}
      />
    </svg>
  )
}

function StatCard({
  item,
  filled,
  onMouseEnter,
}: {
  item: InteractiveStatItem
  filled?: boolean
  onMouseEnter?: () => void
}) {
  const tone = item.tone ?? 'up'
  return (
    <article
      onMouseEnter={onMouseEnter}
      className={cn(
        'border-line bg-surface relative overflow-hidden rounded-2xl border p-4',
        'transition-[border-color,box-shadow] duration-moderate ease-emphasized',
        filled ? 'border-transparent shadow-brand' : 'shadow-card',
      )}
    >
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 transition-opacity duration-moderate ease-emphasized',
          filled ? 'opacity-100' : 'opacity-0',
        )}
        style={{ backgroundImage: FILLED_GRADIENT }}
      />

      <div className="relative z-[1] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              'text-sm transition-colors duration-moderate ease-emphasized',
              filled ? 'text-white/80' : 'text-muted',
            )}
          >
            {item.label}
          </p>
          <p
            className={cn(
              'mt-1 text-3xl font-semibold tracking-tight tabular-nums transition-colors duration-moderate ease-emphasized',
              filled ? 'text-white' : 'text-ink',
            )}
          >
            {item.value.toLocaleString()}
          </p>
          {item.share ? (
            <p
              className={cn(
                'mt-2 text-xs font-medium transition-colors duration-moderate ease-emphasized',
                filled
                  ? 'text-white/85'
                  : tone === 'up'
                    ? 'text-success'
                    : 'text-warning',
              )}
            >
              {item.share}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-moderate ease-emphasized',
            filled ? 'bg-white/15 text-white' : 'bg-brand-soft text-brand',
          )}
        >
          {item.icon}
        </div>
      </div>
      <div className="pointer-events-none absolute end-3 bottom-2 z-[1] opacity-90">
        <Sparkline tone={tone} filled={filled} />
      </div>
    </article>
  )
}

const COLUMN_CLASS: Record<3 | 4 | 5, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
  5: 'sm:grid-cols-2 xl:grid-cols-5',
}

/**
 * KPI row used across directory pages. First card is filled by default; hover
 * moves the electric-blue fill with a smooth opacity crossfade.
 */
export function InteractiveStatCards({
  items,
  isLoading,
  columns = 4,
  className,
}: {
  items: readonly InteractiveStatItem[]
  isLoading?: boolean
  columns?: 3 | 4 | 5
  className?: string
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const filledIndex = hoveredIndex ?? 0

  if (isLoading && items.length === 0) {
    return (
      <div className={cn('grid gap-3', COLUMN_CLASS[columns], className)}>
        {Array.from({ length: columns }).map((_, index) => (
          <div
            key={index}
            className="border-line bg-surface h-28 animate-pulse rounded-2xl border"
          />
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn('grid gap-3', COLUMN_CLASS[columns], className)}
      onMouseLeave={() => setHoveredIndex(null)}
    >
      {items.map((item, index) => (
        <StatCard
          key={item.label}
          item={item}
          filled={filledIndex === index}
          onMouseEnter={() => setHoveredIndex(index)}
        />
      ))}
    </div>
  )
}
