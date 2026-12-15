import { useMemo } from 'react'
import {
  addDays,
  differenceInCalendarDays,
  format,
  isSameDay,
  max as maxDate,
  min as minDate,
  startOfDay,
} from 'date-fns'
import { arSA, enUS } from 'date-fns/locale'
import { CalendarIcon, CheckCircleIcon, WrenchIcon } from '@/components/ui/icons'
import { VehicleThumbnail } from '@/features/vehicles/components/VehicleThumbnail'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

export type TimelineVehicle = {
  id: string
  name: string
  plateNumber: string
  hasPhoto: boolean
  status: string
}

type LaneEvent = {
  event: FleetCalendarEvent
  startIndex: number
  endIndex: number
  lane: number
  synthetic?: boolean
}

function dayIndex(day: Date, rangeStart: Date): number {
  return differenceInCalendarDays(startOfDay(day), startOfDay(rangeStart))
}

function clampRange(
  startsAt: string,
  endsAt: string,
  rangeStart: Date,
  rangeEnd: Date,
): { startIndex: number; endIndex: number } | null {
  const start = startOfDay(new Date(startsAt))
  const end = startOfDay(new Date(endsAt))
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return null
  const clippedStart = maxDate([start, rangeStart])
  const clippedEnd = minDate([end, rangeEnd])
  if (clippedEnd < clippedStart) return null
  return {
    startIndex: dayIndex(clippedStart, rangeStart),
    endIndex: dayIndex(clippedEnd, rangeStart),
  }
}

function packLanes(
  items: Array<Omit<LaneEvent, 'lane'>>,
): { lanes: LaneEvent[]; laneCount: number } {
  const sorted = [...items].sort(
    (a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex,
  )
  const laneEnds: number[] = []
  const lanes: LaneEvent[] = []

  for (const item of sorted) {
    let lane = laneEnds.findIndex((end) => end < item.startIndex)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(item.endIndex)
    } else {
      laneEnds[lane] = item.endIndex
    }
    lanes.push({ ...item, lane })
  }

  return { lanes, laneCount: Math.max(1, laneEnds.length) }
}

function eventTone(kind: FleetCalendarEvent['kind'] | 'free'): string {
  if (kind === 'in_use') return 'fleet-tl-event-contract'
  if (kind === 'available') return 'fleet-tl-event-reserved'
  if (kind === 'maintenance') return 'fleet-tl-event-maintenance'
  if (kind === 'blocked') return 'fleet-tl-event-blocked'
  return 'fleet-tl-event-available'
}

function EventIcon({ kind }: { kind: FleetCalendarEvent['kind'] | 'free' }) {
  if (kind === 'maintenance') return <WrenchIcon className="size-3.5 shrink-0" />
  if (kind === 'available' || kind === 'free') return <CheckCircleIcon className="size-3.5 shrink-0" />
  return <CalendarIcon className="size-3.5 shrink-0" />
}

function eventLabel(
  event: FleetCalendarEvent,
  t: (key: string) => string,
): string {
  if (event.kind === 'maintenance') return t('vehicles.calendar.legend.maintenance')
  if (event.kind === 'blocked') return t('vehicles.calendar.legend.blocked')
  if (event.kind === 'available') {
    return event.contractNumber
      ? `#${event.contractNumber}`
      : t('vehicles.calendar.legend.reserved')
  }
  return event.contractNumber
    ? `#${event.contractNumber}`
    : t('vehicles.calendar.legend.in_use')
}

export function FleetCalendarTimeline({
  days,
  vehicles,
  events,
  selectedDay,
  selectedVehicleId,
  onSelectDay,
  onSelectVehicle,
  onSelectEvent,
  locale,
}: {
  days: Date[]
  vehicles: TimelineVehicle[]
  events: FleetCalendarEvent[]
  selectedDay: Date
  selectedVehicleId?: string | null
  onSelectDay: (day: Date) => void
  onSelectVehicle: (vehicleId: string) => void
  onSelectEvent: (event: FleetCalendarEvent) => void
  locale: string
}) {
  const { t } = useTranslation()
  const dfLocale = locale.startsWith('ar') ? arSA : enUS
  const rangeStart = days[0] ? startOfDay(days[0]) : startOfDay(new Date())
  const rangeEnd = days[days.length - 1]
    ? startOfDay(days[days.length - 1])
    : rangeStart
  const dayCount = Math.max(1, days.length)

  const eventsByVehicle = useMemo(() => {
    const map = new Map<string, FleetCalendarEvent[]>()
    for (const event of events) {
      const list = map.get(event.vehicleId) ?? []
      list.push(event)
      map.set(event.vehicleId, list)
    }
    return map
  }, [events])

  const rows = useMemo(() => {
    return vehicles.map((vehicle) => {
      const vehicleEvents = eventsByVehicle.get(vehicle.id) ?? []
      const placed: Array<Omit<LaneEvent, 'lane'>> = []

      for (const event of vehicleEvents) {
        const range = clampRange(event.startsAt, event.endsAt, rangeStart, rangeEnd)
        if (!range) continue
        placed.push({ event, ...range })
      }

      // Fill free gaps as Available for vehicles that are currently available.
      const status = vehicle.status.toLowerCase()
      if (status === 'available' || status === '') {
        const occupied = new Array(dayCount).fill(false)
        for (const item of placed) {
          for (let i = item.startIndex; i <= item.endIndex; i += 1) occupied[i] = true
        }
        let gapStart: number | null = null
        const flush = (end: number) => {
          if (gapStart == null) return
          const synthetic: FleetCalendarEvent = {
            id: `free-${vehicle.id}-${gapStart}`,
            kind: 'available',
            vehicleId: vehicle.id,
            vehicleName: vehicle.name,
            plateNumber: vehicle.plateNumber,
            category: '',
            vehicleStatus: vehicle.status,
            hasPhoto: vehicle.hasPhoto,
            startsAt: addDays(rangeStart, gapStart).toISOString(),
            endsAt: addDays(rangeStart, end).toISOString(),
            title: `${vehicle.name} · Available`,
          }
          placed.push({
            event: synthetic,
            startIndex: gapStart,
            endIndex: end,
            synthetic: true,
          })
          gapStart = null
        }
        for (let i = 0; i < dayCount; i += 1) {
          if (!occupied[i]) {
            if (gapStart == null) gapStart = i
          } else {
            flush(i - 1)
          }
        }
        flush(dayCount - 1)
      }

      const packed = packLanes(placed)
      return { vehicle, ...packed }
    })
  }, [vehicles, eventsByVehicle, rangeStart, rangeEnd, dayCount])

  return (
    <div className="fleet-tl border-line bg-surface overflow-hidden rounded-2xl border shadow-card">
      <div className="fleet-tl-scroll">
        <div
          className="fleet-tl-grid"
          style={{
            gridTemplateColumns: `minmax(13.5rem, 16rem) repeat(${dayCount}, minmax(3.35rem, 1fr))`,
          }}
        >
          <div className="fleet-tl-corner sticky start-0 z-30">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.timeline.vehicles', { count: String(vehicles.length) })}
              </p>
              {selectedVehicleId ? (
                <button
                  type="button"
                  className="text-brand hover:text-brand-strong w-fit text-start text-[0.65rem] font-semibold"
                  onClick={() => onSelectVehicle(selectedVehicleId)}
                >
                  {t('vehicles.calendar.timeline.showAll')}
                </button>
              ) : (
                <p className="text-muted text-[0.65rem]">
                  {t('vehicles.calendar.timeline.clickVehicle')}
                </p>
              )}
            </div>
          </div>

          {days.map((day) => {
            const selected = isSameDay(day, selectedDay)
            const today = isSameDay(day, new Date())
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => onSelectDay(day)}
                className={cn(
                  'fleet-tl-day-head',
                  selected && 'is-selected',
                  today && 'is-today',
                )}
              >
                <span className="fleet-tl-day-name">
                  {format(day, 'EEE', { locale: dfLocale })}
                </span>
                <span className="fleet-tl-day-num">{format(day, 'dd')}</span>
                <span className="fleet-tl-day-mon">
                  {format(day, 'MMM', { locale: dfLocale })}
                </span>
              </button>
            )
          })}

          {rows.map(({ vehicle, lanes, laneCount }) => (
            <div key={vehicle.id} className="contents">
              <button
                type="button"
                className={cn(
                  'fleet-tl-vehicle sticky start-0 z-20 text-start',
                  selectedVehicleId === vehicle.id && 'is-selected',
                )}
                onClick={() => onSelectVehicle(vehicle.id)}
                aria-pressed={selectedVehicleId === vehicle.id}
                title={t('vehicles.calendar.timeline.filterVehicle', { name: vehicle.name })}
              >
                <VehicleThumbnail
                  vehicleId={vehicle.id}
                  hasPhoto={vehicle.hasPhoto}
                  size="sm"
                  alt={vehicle.name}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-sm font-semibold">{vehicle.name}</p>
                  <p className="text-muted truncate text-xs" dir="ltr">
                    {vehicle.plateNumber}
                  </p>
                </div>
              </button>

              <div
                className="fleet-tl-track"
                style={{
                  gridColumn: `2 / span ${dayCount}`,
                  minHeight: `${Math.max(4.25, 1.9 + laneCount * 1.85)}rem`,
                }}
              >
                <div
                  className="fleet-tl-track-grid"
                  style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(3.35rem, 1fr))` }}
                >
                  {days.map((day) => (
                    <button
                      key={`${vehicle.id}-${day.toISOString()}`}
                      type="button"
                      className={cn(
                        'fleet-tl-cell',
                        isSameDay(day, selectedDay) && 'is-selected',
                      )}
                      onClick={() => onSelectDay(day)}
                      aria-label={format(day, 'PPP', { locale: dfLocale })}
                    />
                  ))}
                </div>

                {lanes.map((item) => {
                  const span = item.endIndex - item.startIndex + 1
                  const kind = item.synthetic ? 'free' : item.event.kind
                  const timeLabel = item.synthetic
                    ? t('vehicles.calendar.legend.available')
                    : `${format(new Date(item.event.startsAt), 'HH:mm')} – ${format(new Date(item.event.endsAt), 'HH:mm')}`
                  return (
                    <button
                      key={item.event.id}
                      type="button"
                      className={cn('fleet-tl-event', eventTone(kind))}
                      style={{
                        left: `calc(${(item.startIndex / dayCount) * 100}% + 3px)`,
                        width: `calc(${(span / dayCount) * 100}% - 6px)`,
                        top: `calc(0.45rem + ${item.lane * 1.85}rem)`,
                      }}
                      title={item.event.title}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (!item.synthetic) onSelectEvent(item.event)
                        else onSelectDay(addDays(rangeStart, item.startIndex))
                      }}
                    >
                      <EventIcon kind={kind} />
                      <span className="fleet-tl-event-text">
                        <span className="fleet-tl-event-title">
                          {item.synthetic
                            ? t('vehicles.calendar.legend.available')
                            : eventLabel(item.event, t)}
                        </span>
                        <span className="fleet-tl-event-sub">{timeLabel}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
