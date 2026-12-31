import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import '@/features/vehicles/styles/fleet-calendar.css'
import { SearchField } from '@/components/common/SearchField'
import { EmptyState } from '@/components/feedback/EmptyState'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { FilterDropdown } from '@/components/ui/FilterDropdown'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { FleetCalendarDaySummary } from '@/features/vehicles/components/FleetCalendarDaySummary'
import { FleetCalendarEventDrawer } from '@/features/vehicles/components/FleetCalendarEventDrawer'
import { FleetCalendarStatCards } from '@/features/vehicles/components/FleetCalendarStatCards'
import { FleetCalendarTimeline } from '@/features/vehicles/components/FleetCalendarTimeline'
import {
  useGetFleetCalendarQuery,
  useGetVehiclesQuery,
  useGetVehicleTypesQuery,
} from '@/features/vehicles/api/vehiclesApi'
import { useVehicleOptions } from '@/features/vehicles/hooks/useVehicleOptions'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import {
  addZonedDays,
  addZonedMonths,
  eachZonedDay,
  formatZoned,
  getZonedYmd,
  startOfZonedDay,
  zonedLocalToUtc,
  startOfZonedMonth,
  startOfZonedWeek,
} from '@/features/vehicles/utils/fleetTimezone'
import { FLEET_DEFAULT_TIMEZONE } from '@/features/vehicles/utils/fleetTimezone'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

type RangeMode = 'month' | 'week' | 'day'

const LEGEND = [
  { key: 'in_use', color: 'bg-blue-500' },
  { key: 'reserved', color: 'bg-violet-500' },
  { key: 'available', color: 'bg-emerald-500' },
  { key: 'maintenance', color: 'bg-orange-500' },
  { key: 'blocked', color: 'bg-slate-400' },
  { key: 'not_in_fleet', color: 'bg-stone-400' },
] as const

function rangeForMode(
  anchor: Date,
  mode: RangeMode,
  timeZone: string,
): { from: Date; to: Date; days: Date[] } {
  if (mode === 'day') {
    const from = startOfZonedDay(anchor, timeZone)
    return { from, to: addZonedDays(from, 1, timeZone), days: [from] }
  }
  if (mode === 'week') {
    const from = startOfZonedWeek(anchor, timeZone)
    const last = addZonedDays(from, 6, timeZone)
    return {
      from,
      to: addZonedDays(from, 7, timeZone),
      days: eachZonedDay(from, last, timeZone),
    }
  }
  const from = startOfZonedMonth(anchor, timeZone)
  const nextMonth = addZonedMonths(from, 1, timeZone)
  const last = addZonedDays(nextMonth, -1, timeZone)
  return {
    from,
    to: nextMonth,
    days: eachZonedDay(from, last, timeZone),
  }
}

function shiftAnchor(anchor: Date, mode: RangeMode, direction: -1 | 1, timeZone: string): Date {
  if (mode === 'day') return addZonedDays(anchor, direction, timeZone)
  if (mode === 'week') return addZonedDays(anchor, direction * 7, timeZone)
  return addZonedMonths(anchor, direction, timeZone)
}

function exportEventsCsv(events: readonly FleetCalendarEvent[], filename: string) {
  const header = [
    'Title',
    'Kind',
    'Vehicle',
    'Plate',
    'Customer',
    'Contract',
    'Start',
    'End',
    'Status',
    'Branch',
  ]
  const lines = events.map((event) =>
    [
      event.title,
      event.kind,
      event.vehicleName,
      event.plateNumber,
      event.customerName ?? '',
      event.contractNumber ?? '',
      event.startsAt,
      event.openEnded || !event.endsAt ? 'Ongoing' : event.endsAt,
      event.contractStatus ?? '',
      event.branchName ?? '',
    ]
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(','),
  )
  const blob = new Blob([`\uFEFF${[header.join(','), ...lines].join('\n')}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function Legend({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-2 text-xs font-medium', className)}>
      {LEGEND.map(({ key, color }) => (
        <span key={key} className="text-muted inline-flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-full shadow-sm ring-1 ring-black/5', color)} />
          {t(`vehicles.calendar.legend.${key}`)}
        </span>
      ))}
    </div>
  )
}

export function FleetCalendarPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('vehicles.calendar.title'))
  const organizationScope = useOrganizationScope()
  const vehicleOptions = useVehicleOptions()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const typesQuery = useGetVehicleTypesQuery(
    { organizationId: organizationScope.organizationId },
    { skip: organizationScope.needsOrganization },
  )

  const [branchId, setBranchId] = useState('')
  const [calendarTimeZone, setCalendarTimeZone] = useState('')
  const selectedBranchZone = branchId ? branches.timezoneById.get(branchId) : undefined
  const sharedBranchZone = useMemo(() => {
    const zones = [...new Set(branches.items.map((branch) => branch.timezone?.trim()).filter(Boolean))]
    return zones.length === 1 ? zones[0] : undefined
  }, [branches.items])
  const timeZone = calendarTimeZone || selectedBranchZone || sharedBranchZone || FLEET_DEFAULT_TIMEZONE
  const [anchor, setAnchor] = useState(() => startOfZonedDay(new Date(), timeZone))
  const [mode, setMode] = useState<RangeMode>('month')
  const [selectedDay, setSelectedDay] = useState(() => startOfZonedDay(new Date(), timeZone))
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebouncedValue(searchInput, 300).trim()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusedVehicleId, setFocusedVehicleId] = useState<string | null>(null)

  const previousTimeZone = useRef(timeZone)
  useEffect(() => {
    if (previousTimeZone.current === timeZone) return
    const anchorDay = getZonedYmd(anchor, previousTimeZone.current)
    const selected = getZonedYmd(selectedDay, previousTimeZone.current)
    previousTimeZone.current = timeZone
    setAnchor(zonedLocalToUtc(anchorDay, '00:00', timeZone))
    setSelectedDay(zonedLocalToUtc(selected, '00:00', timeZone))
  }, [anchor, selectedDay, timeZone])

  const range = useMemo(() => rangeForMode(anchor, mode, timeZone), [anchor, mode, timeZone])

  const activeSelectedDay = useMemo(() => {
    const lastDay = range.days[range.days.length - 1] ?? range.from
    if (selectedDay < range.from) return range.from
    if (selectedDay > lastDay) return lastDay
    return selectedDay
  }, [selectedDay, range.days, range.from])

  const calendarQuery = useGetFleetCalendarQuery(
    {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      organizationId: organizationScope.organizationId,
      branchId: branchId || undefined,
      category: category || undefined,
      status: status || undefined,
      search: search || undefined,
    },
    { skip: organizationScope.needsOrganization, refetchOnMountOrArgChange: true },
  )

  const vehiclesQuery = useGetVehiclesQuery(
    {
      organizationId: organizationScope.organizationId,
      branchId: branchId || undefined,
      category: category || undefined,
      status: status || undefined,
      search: search || undefined,
      page: 1,
      pageSize: 100,
      sort: 'plateNumber',
      order: 'asc',
    },
    { skip: organizationScope.needsOrganization, refetchOnMountOrArgChange: true },
  )

  const events = calendarQuery.data?.events ?? []
  useEffect(() => {
    const next = calendarQuery.data?.timezone?.trim()
    if (next) setCalendarTimeZone(next)
  }, [calendarQuery.data?.timezone])

  const timelineVehicles = useMemo(() => {
    const availableFromById = new Map(
      (calendarQuery.data?.vehicles ?? [])
        .filter((vehicle) => Boolean(vehicle.availableFrom))
        .map((vehicle) => [vehicle.id, vehicle.availableFrom as string]),
    )
    const fromList = (vehiclesQuery.data?.items ?? []).map((item) => ({
      id: item.id,
      name: `${item.make} ${item.model}`.trim() || item.plateNumber,
      plateNumber: item.plateNumber,
      hasPhoto: Boolean(item.hasPhoto),
      status: item.status,
      availableFrom: availableFromById.get(item.id) ?? item.createdAt,
    }))
    if (fromList.length > 0) return fromList

    const fromCalendar = (calendarQuery.data?.vehicles ?? []).map((vehicle) => ({
      id: vehicle.id,
      name: vehicle.name || vehicle.plateNumber,
      plateNumber: vehicle.plateNumber,
      hasPhoto: Boolean(vehicle.hasPhoto),
      status: vehicle.status || 'available',
      availableFrom: vehicle.availableFrom,
    }))
    if (fromCalendar.length > 0) return fromCalendar

    const seen = new Map<string, (typeof fromList)[number]>()
    for (const event of events) {
      if (seen.has(event.vehicleId)) continue
      seen.set(event.vehicleId, {
        id: event.vehicleId,
        name: event.vehicleName,
        plateNumber: event.plateNumber,
        hasPhoto: Boolean(event.hasPhoto),
        status: event.vehicleStatus || 'available',
        availableFrom: availableFromById.get(event.vehicleId),
      })
    }
    return [...seen.values()]
  }, [calendarQuery.data?.vehicles, vehiclesQuery.data?.items, events])

  const blockedCount = useMemo(() => {
    const fromList = (vehiclesQuery.data?.items ?? []).filter(
      (item) => item.status.toLowerCase() === 'out_of_service' || item.status.toLowerCase() === 'inactive',
    ).length
    if (vehiclesQuery.data?.items?.length) return fromList
    return new Set(events.filter((e) => e.kind === 'blocked').map((e) => e.vehicleId)).size
  }, [vehiclesQuery.data?.items, events])

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedId) ?? null,
    [events, selectedId],
  )

  const focusedVehicleVisible = Boolean(
    focusedVehicleId && timelineVehicles.some((vehicle) => vehicle.id === focusedVehicleId),
  )
  const activeFocusedVehicleId = focusedVehicleVisible ? focusedVehicleId : null

  useEffect(() => {
    if (!focusedVehicleId) return
    if (vehiclesQuery.isLoading || vehiclesQuery.isFetching || !vehiclesQuery.data) return
    if (calendarQuery.isFetching) return
    if (!timelineVehicles.some((vehicle) => vehicle.id === focusedVehicleId)) {
      setFocusedVehicleId(null)
    }
  }, [
    calendarQuery.isFetching,
    focusedVehicleId,
    timelineVehicles,
    vehiclesQuery.data,
    vehiclesQuery.isFetching,
    vehiclesQuery.isLoading,
  ])

  const visibleVehicles = useMemo(() => {
    if (!activeFocusedVehicleId) return timelineVehicles
    return timelineVehicles.filter((vehicle) => vehicle.id === activeFocusedVehicleId)
  }, [timelineVehicles, activeFocusedVehicleId])

  const visibleEvents = useMemo(() => {
    if (!activeFocusedVehicleId) return events
    return events.filter((event) => event.vehicleId === activeFocusedVehicleId)
  }, [events, activeFocusedVehicleId])

  const hasFilters = Boolean(branchId || category || status || search || activeFocusedVehicleId)
  const monthLabel = formatZoned(
    anchor,
    timeZone,
    locale,
    mode === 'day'
      ? { day: '2-digit', month: 'long', year: 'numeric' }
      : { month: 'long', year: 'numeric' },
  )

  const clearFilters = () => {
    setBranchId('')
    setCategory('')
    setStatus('')
    setSearchInput('')
    setFocusedVehicleId(null)
  }

  const toggleFocusedVehicle = (vehicleId: string) => {
    setFocusedVehicleId((current) => (current === vehicleId ? null : vehicleId))
  }

  const goToday = () => {
    const today = startOfZonedDay(new Date(), timeZone)
    setAnchor(today)
    setSelectedDay(today)
  }

  return (
    <div className="fleet-calendar-page">
      <PageHeader
        title={t('vehicles.calendar.title')}
        description={t('vehicles.calendar.description')}
        status={
          <span className="border-brand/25 bg-brand-soft text-brand inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold">
            {t('vehicles.calendar.badge')}
          </span>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="border-line bg-surface flex items-center gap-0.5 rounded-xl border px-1.5 py-1 shadow-sm">
              <CalendarDays className="text-brand mx-1.5 size-4 shrink-0" />
              <span className="text-ink min-w-[6.5rem] px-1 text-center text-[0.75rem] font-semibold whitespace-nowrap sm:min-w-[8rem]">
                {monthLabel}
              </span>
              <button
                type="button"
                className="text-muted hover:bg-control hover:text-ink inline-flex size-7 items-center justify-center rounded-md transition-colors"
                aria-label={t('vehicles.calendar.prev')}
                onClick={() => setAnchor(shiftAnchor(anchor, mode, -1, timeZone))}
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                className="text-muted hover:bg-control hover:text-ink inline-flex size-7 items-center justify-center rounded-md transition-colors"
                aria-label={t('vehicles.calendar.next')}
                onClick={() => setAnchor(shiftAnchor(anchor, mode, 1, timeZone))}
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
            <Button type="button" variant="secondary" onClick={goToday}>
              {t('vehicles.calendar.today')}
            </Button>
            <Button
              type="button"
              onClick={() =>
                exportEventsCsv(
                  events,
                  `vehicle-calendar-${formatZoned(anchor, timeZone, 'en-CA', { year: 'numeric', month: '2-digit' })}.csv`,
                )
              }
              disabled={!events.length}
            >
              <Download className="size-4" />
              {t('vehicles.calendar.export')}
            </Button>
          </div>
        }
      />

      <FleetCalendarStatCards
        summary={calendarQuery.data?.summary}
        blocked={blockedCount}
        isLoading={calendarQuery.isLoading || organizationScope.needsOrganization}
      />

      <section className="fleet-cal-toolbar border-line bg-surface shadow-card rounded-2xl border">
        <div className="fleet-cal-toolbar-head">
          <div className="fleet-cal-views bg-canvas border-line" role="tablist">
            {(
              [
                ['month', t('vehicles.calendar.views.month')],
                ['week', t('vehicles.calendar.views.week')],
                ['day', t('vehicles.calendar.views.day')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                className={cn(
                  'fleet-cal-view',
                  mode === value ? 'is-active bg-brand text-white shadow-sm' : 'text-muted hover:text-ink hover:bg-surface',
                )}
                onClick={() => setMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <Legend className="fleet-cal-legend" />
        </div>

        <div
          className={cn(
            'fleet-cal-filters',
            branches.allowed ? 'has-branch' : 'no-branch',
          )}
        >
          <div className="fleet-cal-search">
            <SearchField
              value={searchInput}
              onChange={setSearchInput}
              label={t('vehicles.calendar.searchLabel')}
              placeholder={t('vehicles.calendar.searchPlaceholder')}
              showLabel={false}
            />
          </div>
          <FilterDropdown
            aria-label={t('vehicles.filters.category')}
            value={category}
            onChange={setCategory}
            options={[
              { value: '', label: t('vehicles.filters.allCategories') },
              ...(typesQuery.data ?? []).map((item) => ({
                value: item.name,
                label: item.name,
              })),
            ]}
          />
          {branches.allowed ? (
            <FilterDropdown
              aria-label={t('vehicles.filters.branch')}
              value={branchId}
              onChange={setBranchId}
              options={[
                { value: '', label: t('vehicles.filters.allBranches') },
                ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          ) : null}
          <FilterDropdown
            aria-label={t('vehicles.filters.status')}
            value={status}
            onChange={setStatus}
            options={[
              { value: '', label: t('vehicles.filters.allStatuses') },
              ...vehicleOptions.statusOptions,
            ]}
          />
        </div>

        {hasFilters ? (
          <div className="fleet-cal-clear">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              {t('vehicles.calendar.clearFilters')}
            </Button>
          </div>
        ) : null}
      </section>

      <QueryState
        data={calendarQuery.data}
        isLoading={calendarQuery.isLoading || vehiclesQuery.isLoading}
        isFetching={
          (calendarQuery.isFetching || vehiclesQuery.isFetching) &&
          !calendarQuery.isLoading &&
          !vehiclesQuery.isLoading
        }
        error={calendarQuery.error ?? vehiclesQuery.error}
        onRetry={() => {
          void calendarQuery.refetch()
          void vehiclesQuery.refetch()
        }}
        isEmpty={() => false}
        emptyTitle=""
      >
        {() => (
          <div className="grid gap-4" style={{ ['--fleet-tl-days' as string]: range.days.length }}>
            <p className="text-muted text-xs">
              {t('vehicles.calendar.details.timezone', {
                timezone: timeZone,
              })}
              {' · '}
              {t('vehicles.calendar.details.turnaround', {
                minutes: String(calendarQuery.data?.turnaroundBufferMinutes ?? 60),
              })}
            </p>
            {visibleVehicles.length === 0 ? (
              <EmptyState
                title={
                  hasFilters
                    ? t('vehicles.calendar.emptyVehicles')
                    : t('vehicles.calendar.emptyTitle')
                }
                description={
                  hasFilters
                    ? t('vehicles.calendar.emptyVehiclesDescription')
                    : t('vehicles.calendar.emptyDescription')
                }
              />
            ) : (
              <FleetCalendarTimeline
                days={range.days}
                vehicles={visibleVehicles}
                events={visibleEvents}
                selectedDay={activeSelectedDay}
                selectedVehicleId={activeFocusedVehicleId}
                onSelectDay={setSelectedDay}
                onSelectVehicle={toggleFocusedVehicle}
                onSelectEvent={(event) => setSelectedId(event.id)}
                locale={locale}
                timeZone={timeZone}
              />
            )}
            <FleetCalendarDaySummary
              day={activeSelectedDay}
              events={visibleEvents}
              locale={locale}
              timeZone={timeZone}
              onSelectEvent={(event) => setSelectedId(event.id)}
              vehicleScoped={Boolean(activeFocusedVehicleId)}
            />
          </div>
        )}
      </QueryState>

      <FleetCalendarEventDrawer
        open={Boolean(selectedEvent)}
        event={selectedEvent}
        timeZone={timeZone}
        onClose={() => setSelectedId(null)}
      />
    </div>
  )
}
