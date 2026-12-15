import { useId, useState, type ReactNode } from 'react'
import {
  Calendar,
  CalendarDays,
  ChevronDown,
  Clock3,
  FileMinus,
  Sparkles,
} from 'lucide-react'
import { shareOf } from '@/components/common/InteractiveStatCards'
import { CheckCircleIcon, ContractIcon } from '@/components/ui/icons'
import type { ContractStats } from '@/features/contracts/schemas/contract.schema'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

const FILLED_GRADIENT =
  'linear-gradient(145deg, #3ba3ff 0%, #0773d8 42%, #0557bb 100%)'

function Sparkline({ filled }: { filled?: boolean }) {
  const reactId = useId().replace(/:/g, '')
  const fillId = `contract-spark-${reactId}`
  return (
    <svg viewBox="0 0 120 40" className="h-9 w-20" aria-hidden>
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6 L120 40 L0 40 Z"
        fill={filled ? 'rgba(255,255,255,0.22)' : `url(#${fillId})`}
      />
      <path
        d="M0 28 C20 26, 30 22, 45 20 S70 10, 90 12 S110 8, 120 6"
        fill="none"
        stroke={filled ? 'rgba(255,255,255,0.95)' : '#3b82f6'}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function StandardStatCard({
  label,
  value,
  icon,
  share,
  filled,
  onMouseEnter,
}: {
  label: string
  value: number
  icon: ReactNode
  share?: string
  filled?: boolean
  onMouseEnter?: () => void
}) {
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
          <p className={cn('text-sm', filled ? 'text-white/80' : 'text-muted')}>{label}</p>
          <p
            className={cn(
              'mt-1 text-3xl font-semibold tracking-tight tabular-nums',
              filled ? 'text-white' : 'text-ink',
            )}
          >
            {value.toLocaleString()}
          </p>
          {share ? (
            <p className={cn('mt-2 text-xs font-medium', filled ? 'text-white/85' : 'text-success')}>
              {share}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            filled ? 'bg-white/15 text-white' : 'bg-brand-soft text-brand',
          )}
        >
          {icon}
        </div>
      </div>
      <div className="pointer-events-none absolute end-3 bottom-2 z-[1] opacity-90">
        <Sparkline filled={filled} />
      </div>
    </article>
  )
}

function InactiveContractCard({
  value,
  today,
  tomorrow,
  upcoming,
  filled,
  onMouseEnter,
}: {
  value: number
  today: number
  tomorrow: number
  upcoming: number
  filled?: boolean
  onMouseEnter?: () => void
}) {
  const { t } = useTranslation()
  const footer = [
    {
      key: 'today',
      label: t('contracts.stats.today'),
      value: today,
      icon: <CalendarDays className="size-3.5" strokeWidth={2} />,
    },
    {
      key: 'tomorrow',
      label: t('contracts.stats.tomorrow'),
      value: tomorrow,
      icon: <Clock3 className="size-3.5" strokeWidth={2} />,
    },
    {
      key: 'upcoming',
      label: t('contracts.stats.upcoming'),
      value: upcoming,
      icon: <Sparkles className="size-3.5" strokeWidth={2} />,
    },
  ] as const

  return (
    <article
      onMouseEnter={onMouseEnter}
      className={cn(
        'relative overflow-hidden rounded-2xl border',
        'transition-[border-color,box-shadow] duration-moderate ease-emphasized',
        filled ? 'border-transparent shadow-brand' : 'border-line bg-surface shadow-card',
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

      <div className="relative z-[1] flex flex-col">
        <div className="flex items-start gap-3 px-4 pt-4 pb-3">
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-moderate ease-emphasized',
              filled ? 'bg-white/15 text-white' : 'bg-brand-soft text-brand',
            )}
          >
            <FileMinus className="size-5" strokeWidth={1.75} />
          </div>
          <div
            className={cn(
              'my-1 w-px self-stretch transition-colors duration-moderate ease-emphasized',
              filled ? 'bg-white/25' : 'bg-line',
            )}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-sm font-medium transition-colors duration-moderate ease-emphasized',
                    filled ? 'text-white' : 'text-ink',
                  )}
                >
                  {t('contracts.stats.inactive')}
                </p>
                <div className="mt-1 flex items-end justify-between gap-3">
                  <p
                    className={cn(
                      'text-3xl font-semibold tracking-tight tabular-nums transition-colors duration-moderate ease-emphasized',
                      filled ? 'text-white' : 'text-ink',
                    )}
                  >
                    {value.toLocaleString()}
                  </p>
                  <div className="pointer-events-none mb-0.5 shrink-0 opacity-90">
                    <Sparkline filled={filled} />
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-0.5 pt-0.5 transition-colors duration-moderate ease-emphasized',
                  filled ? 'text-white/80' : 'text-muted',
                )}
                aria-hidden
              >
                <Calendar className="size-3.5" strokeWidth={2} />
                <ChevronDown className="size-3" strokeWidth={2} />
              </span>
            </div>
          </div>
        </div>

        <div
          className={cn(
            'mx-4 border-t transition-colors duration-moderate ease-emphasized',
            filled ? 'border-white/20' : 'border-line',
          )}
          aria-hidden
        />

        <div className="grid grid-cols-3 px-1 py-3">
          {footer.map((row, index) => (
            <div
              key={row.key}
              className={cn(
                'flex flex-col items-center gap-1 px-2 text-center',
                index > 0 &&
                  (filled ? 'border-s border-white/20' : 'border-s border-line'),
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-[11px] font-medium transition-colors duration-moderate ease-emphasized',
                  filled ? 'text-white/75' : 'text-muted',
                )}
              >
                <span className={filled ? 'text-sky-200' : 'text-brand'}>{row.icon}</span>
                {row.label}
              </span>
              <span
                className={cn(
                  'text-xl font-semibold tabular-nums transition-colors duration-moderate ease-emphasized',
                  filled ? 'text-white' : 'text-ink',
                )}
              >
                {row.value.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </article>
  )
}

export function ContractStatCards({ stats }: { stats: ContractStats }) {
  const { t } = useTranslation()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const filledIndex = hoveredIndex ?? 0
  const total = stats.total
  const inactive = stats.inactive ?? 0

  return (
    <div
      className="grid gap-3 sm:grid-cols-3"
      onMouseLeave={() => setHoveredIndex(null)}
    >
      <StandardStatCard
        label={t('contracts.stats.total')}
        value={total}
        icon={<ContractIcon className="size-5" />}
        filled={filledIndex === 0}
        onMouseEnter={() => setHoveredIndex(0)}
      />
      <StandardStatCard
        label={t('contracts.stats.active')}
        value={stats.active}
        icon={<CheckCircleIcon className="size-5" />}
        share={shareOf(stats.active, total)}
        filled={filledIndex === 1}
        onMouseEnter={() => setHoveredIndex(1)}
      />
      <InactiveContractCard
        value={inactive}
        today={stats.inactiveToday ?? 0}
        tomorrow={stats.inactiveTomorrow ?? 0}
        upcoming={stats.inactiveUpcoming ?? 0}
        filled={filledIndex === 2}
        onMouseEnter={() => setHoveredIndex(2)}
      />
    </div>
  )
}
