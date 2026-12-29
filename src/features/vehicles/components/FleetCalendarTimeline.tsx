import { useMemo } from 'react'
import { CalendarIcon, CheckCircleIcon, WrenchIcon } from '@/components/ui/icons'
import { VehicleThumbnail } from '@/features/vehicles/components/VehicleThumbnail'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import {
  addZonedDays,
  formatZoned,
  formatZonedTime,
  getZonedYmd,
  isSameZonedDay,
  startOfZonedDay,
  zonedDayDifference,
} from '@/features/vehicles/utils/fleetTimezone'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

export type TimelineVehicle = {
  id: string
  name: string
  plateNumber: string
  hasPhoto: boolean
  status: string
  /** Fleet-entry instant. Days before this calendar day are not shown as available. */
  availableFrom?: string
}

type LaneEvent = {
  event: FleetCalendarEvent
  startIndex: number
  endIndex: number
  lane: number
  synthetic?: boolean
  notInFleet?: boolean
}

function clampRange(
  startsAt: string,
  endsAt: string,
  rangeStart: Date,
  rangeEnd: Date,
  timeZone: string,
): { startIndex: number; endIndex: number } | null {
  const start = startOfZonedDay(new Date(startsAt), timeZone)
  const endInstant = new Date(endsAt)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(endInstant.getTime())) return null
  const lastOccupied = new Date(Math.max(start.getTime(), endInstant.getTime() - 1))
  const end = startOfZonedDay(lastOccupied, timeZone)
  const clippedStart = start.getTime() < rangeStart.getTime() ? rangeStart : start
  const clippedEnd = end.getTime() > rangeEnd.getTime() ? rangeEnd : end
  if (clippedEnd.getTime() < clippedStart.getTime()) return null
  return {
    startIndex: zonedDayDifference(clippedStart, rangeStart, timeZone),
    endIndex: zonedDayDifference(clippedEnd, rangeStart, timeZone),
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

function eventTone(kind: FleetCalendarEvent['kind'] | 'free' | 'not_in_fleet'): string {
  if (kind === 'in_use') return 'fleet-tl-event-contract'
  if (kind === 'available') return 'fleet-tl-event-reserved'
  if (kind === 'maintenance') return 'fleet-tl-event-maintenance'
  if (kind === 'blocked') return 'fleet-tl-event-blocked'
  if (kind === 'not_in_fleet') return 'fleet-tl-event-not-in-fleet'
  return 'fleet-tl-event-available'
}

function EventIcon({ kind }: { kind: FleetCalendarEvent['kind'] | 'free' | 'not_in_fleet' }) {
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
  if (event.assignmentType === 'replacement') return t('vehicles.calendar.details.replacement')
  if (event.overdue) return t('vehicles.calendar.details.overdue')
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
  timeZone,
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
  timeZone: string
}) {
  const { t } = useTranslation()
  const rangeStart = days[0] ? startOfZonedDay(days[0], timeZone) : startOfZonedDay(new Date(), timeZone)
  const rangeEnd = days[days.length - 1]
    ? startOfZonedDay(days[days.length - 1], timeZone)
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
        const renderEndsAt =
          event.openEnded || !event.endsAt
            ? addZonedDays(rangeEnd, 1, timeZone).toISOString()
            : event.endsAt
        const range = clampRange(event.startsAt, renderEndsAt, rangeStart, rangeEnd, timeZone)
        if (!range) continue
        placed.push({ event, ...range })
      }

      const occupied = new Array(dayCount).fill(false)
      for (const item of placed) {
        for (let i = item.startIndex; i <= item.endIndex; i += 1) occupied[i] = true
      }

      const entryInstant = vehicle.availableFrom ? new Date(vehicle.availableFrom) : null
      const entryYmd =
        entryInstant && Number.isFinite(entryInstant.getTime())
          ? getZonedYmd(entryInstant, timeZone)
          : null
      const beforeFleet = (index: number) => {
        if (!entryYmd) return false
        return getZonedYmd(addZonedDays(rangeStart, index, timeZone), timeZone) < entryYmd
      }

      const pushGap = (
        start: number,
        end: number,
        kind: 'available' | 'not_in_fleet',
      ) => {
        const synthetic: FleetCalendarEvent = {
          id: `${kind}-${vehicle.id}-${start}`,
          kind: kind === 'available' ? 'available' : 'blocked',
          vehicleId: vehicle.id,
          vehicleName: vehicle.name,
          plateNumber: vehicle.plateNumber,
          category: '',
          vehicleStatus: vehicle.status,
          hasPhoto: vehicle.hasPhoto,
          startsAt: addZonedDays(rangeStart, start, timeZone).toISOString(),
          endsAt: addZonedDays(rangeStart, end + 1, timeZone).toISOString(),
          title:
            kind === 'available'
              ? `${vehicle.name} · Available`
              : `${vehicle.name} · Not in fleet`,
        }
        placed.push({
          event: synthetic,
          startIndex: start,
          endIndex: end,
          synthetic: true,
          notInFleet: kind === 'not_in_fleet',
        })
      }

      const fillGaps = (kind: 'available' | 'not_in_fleet', include: (index: number) => boolean) => {
        let gapStart: number | null = null
        const flush = (end: number) => {
          if (gapStart == null) return
          pushGap(gapStart, end, kind)
          gapStart = null
        }
        for (let i = 0; i < dayCount; i += 1) {
          if (!occupied[i] && include(i)) {
            if (gapStart == null) gapStart = i
          } else {
            flush(i - 1)
          }
        }
        flush(dayCount - 1)
      }

      fillGaps('not_in_fleet', (index) => beforeFleet(index))
      for (const item of placed) {
        if (!item.notInFleet) continue
        for (let i = item.startIndex; i <= item.endIndex; i += 1) occupied[i] = true
      }

      const status = vehicle.status.toLowerCase()
      if (status === 'available' || status === '') {
        fillGaps('available', (index) => !beforeFleet(index))
      }

      const packed = packLanes(placed)
      return { vehicle, ...packed }
    })
  }, [vehicles, eventsByVehicle, rangeStart, rangeEnd, dayCount, timeZone])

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
            const selected = isSameZonedDay(day, selectedDay, timeZone)
            const today = isSameZonedDay(day, new Date(), timeZone)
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
                  {formatZoned(day, timeZone, locale, { weekday: 'short' })}
                </span>
                <span className="fleet-tl-day-num">
                  {formatZoned(day, timeZone, locale, { day: '2-digit' })}
                </span>
                <span className="fleet-tl-day-mon">
                  {formatZoned(day, timeZone, locale, { month: 'short' })}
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
                        isSameZonedDay(day, selectedDay, timeZone) && 'is-selected',
                      )}
                      onClick={() => onSelectDay(day)}
                      aria-label={formatZoned(day, timeZone, locale, {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    />
                  ))}
                </div>

                {lanes.map((item) => {
                  const span = item.endIndex - item.startIndex + 1
                  const kind = item.notInFleet ? 'not_in_fleet' : item.synthetic ? 'free' : item.event.kind
                  const timeLabel = item.notInFleet
                    ? t('vehicles.calendar.legend.not_in_fleet')
                    : item.synthetic
                      ? t('vehicles.calendar.legend.available')
                      : `${formatZonedTime(item.event.startsAt, timeZone, locale)} – ${
                          item.event.openEnded || !item.event.endsAt
                            ? t('vehicles.calendar.details.ongoing')
                            : formatZonedTime(item.event.endsAt, timeZone, locale)
                        }`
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
                        else onSelectDay(addZonedDays(rangeStart, item.startIndex, timeZone))
                      }}
                    >
                      <EventIcon kind={kind} />
                      <span className="fleet-tl-event-text">
                        <span className="fleet-tl-event-title">
                          {item.notInFleet
                            ? t('vehicles.calendar.legend.not_in_fleet')
                            : item.synthetic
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
