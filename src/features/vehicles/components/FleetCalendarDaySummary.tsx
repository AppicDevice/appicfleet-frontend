import { format, isSameDay } from 'date-fns'
import { arSA, enUS } from 'date-fns/locale'
import { ChevronIcon } from '@/components/ui/icons'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

function overlapsDay(event: FleetCalendarEvent, day: Date): boolean {
  const start = new Date(event.startsAt).getTime()
  const end = new Date(event.endsAt).getTime()
  const dayStart = new Date(day)
  dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(day)
  dayEnd.setHours(23, 59, 59, 999)
  return start <= dayEnd.getTime() && end >= dayStart.getTime()
}

function kindDot(kind: FleetCalendarEvent['kind']): string {
  if (kind === 'in_use') return 'bg-blue-500'
  if (kind === 'available') return 'bg-violet-500'
  if (kind === 'maintenance') return 'bg-orange-500'
  return 'bg-red-500'
}

function kindLabel(
  kind: FleetCalendarEvent['kind'],
  t: (key: string) => string,
): string {
  if (kind === 'available') return t('vehicles.calendar.legend.reserved')
  if (kind === 'in_use') return t('vehicles.calendar.daySummary.contract')
  return t(`vehicles.calendar.legend.${kind}` as 'vehicles.calendar.legend.maintenance')
}

export function FleetCalendarDaySummary({
  day,
  events,
  locale,
  onSelectEvent,
  vehicleScoped = false,
}: {
  day: Date
  events: FleetCalendarEvent[]
  locale: string
  onSelectEvent: (event: FleetCalendarEvent) => void
  vehicleScoped?: boolean
}) {
  const { t } = useTranslation()
  const dfLocale = locale.startsWith('ar') ? arSA : enUS
  const dayEvents = events.filter((event) => overlapsDay(event, day))

  const contracts = dayEvents.filter((e) => e.kind === 'in_use').length
  const maintenance = dayEvents.filter((e) => e.kind === 'maintenance').length
  const reserved = dayEvents.filter((e) => e.kind === 'available').length
  const blocked = dayEvents.filter((e) => e.kind === 'blocked').length

  const chips = [
    { label: t('vehicles.calendar.daySummary.contracts', { count: String(contracts) }), tone: 'blue' },
    {
      label: t('vehicles.calendar.daySummary.maintenance', { count: String(maintenance) }),
      tone: 'orange',
    },
    {
      label: t('vehicles.calendar.daySummary.reservations', { count: String(reserved) }),
      tone: 'violet',
    },
    {
      label: t('vehicles.calendar.daySummary.blocked', { count: String(blocked) }),
      tone: 'slate',
    },
  ] as const

  return (
    <section className="border-line bg-surface shadow-card grid gap-3 rounded-2xl border p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="grid gap-2.5">
        <div>
          <h3 className="text-ink font-semibold">
            {format(day, 'EEE, dd MMM yyyy', { locale: dfLocale })}
          </h3>
          <p className="text-muted mt-0.5">
            {t('vehicles.calendar.daySummary.totalEvents', {
              count: String(dayEvents.length),
            })}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {chips.map((chip) => (
            <div
              key={chip.label}
              className={cn(
                'border-line rounded-lg border px-2 py-1.5 text-center text-[0.65rem] font-semibold',
                chip.tone === 'blue' && 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
                chip.tone === 'orange' && 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
                chip.tone === 'violet' && 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
                chip.tone === 'slate' && 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
              )}
            >
              {chip.label}
            </div>
          ))}
        </div>
      </div>

      <div className="border-line bg-canvas/50 min-h-0 rounded-xl border p-2.5">
        <h4 className="text-ink mb-1.5 font-semibold">
          {t(
            vehicleScoped
              ? 'vehicles.calendar.daySummary.eventsOnVehicle'
              : 'vehicles.calendar.daySummary.eventsOn',
            {
              date: format(day, 'dd MMM yyyy', { locale: dfLocale }),
            },
          )}
        </h4>
        {dayEvents.length === 0 ? (
          <p className="text-muted py-4 text-center">
            {t('vehicles.calendar.daySummary.empty')}
          </p>
        ) : (
          <ul className="grid max-h-48 gap-1 overflow-y-auto pe-1">
            {dayEvents.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  className="border-line bg-surface hover:border-brand/40 hover:bg-control/60 flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-start transition-colors"
                  onClick={() => onSelectEvent(event)}
                >
                  <span className={cn('size-2 shrink-0 rounded-full', kindDot(event.kind))} />
                  <span className="min-w-0 flex-1">
                    <span className="text-muted block text-[0.6rem] font-medium tabular-nums">
                      {format(new Date(event.startsAt), 'HH:mm')} –{' '}
                      {format(new Date(event.endsAt), 'HH:mm')}
                      {isSameDay(new Date(event.startsAt), new Date(event.endsAt))
                        ? ''
                        : ` · ${format(new Date(event.endsAt), 'dd MMM')}`}
                    </span>
                    <span className="text-ink block truncate text-[0.75rem] font-semibold">
                      {event.vehicleName}
                      <span className="text-muted font-medium">
                        {' '}
                        · {kindLabel(event.kind, t)}
                        {event.contractNumber ? ` #${event.contractNumber}` : ''}
                      </span>
                    </span>
                  </span>
                  <ChevronIcon className="text-muted size-3.5 shrink-0 rotate-90 rtl:-rotate-90" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
