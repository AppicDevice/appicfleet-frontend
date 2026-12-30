import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { Select } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appConfig } from '@/config/app.config'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useGetBookingCalendarQuery } from '@/features/bookings/api/bookingsApi'
import { useBookingOptions } from '@/features/bookings/hooks/useBookingOptions'
import type { Booking } from '@/features/bookings/schemas/booking.schema'
import { formatInZone } from '@/features/bookings/utils/zonedTime'
import { operationalTimeZone } from '@/features/bookings/utils/operationalTime'
import {
  addZonedDays,
  FLEET_DEFAULT_TIMEZONE,
  getZonedYmd,
  startOfZonedDay,
  startOfZonedMonth,
} from '@/features/vehicles/utils/fleetTimezone'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useVehicleOptions } from '@/features/vehicles/hooks/useVehicleOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation, type MessageKey } from '@/i18n'

type Mode = 'month' | 'week' | 'day'

export function BookingCalendarPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('bookings.calendar.title'))
  const options = useBookingOptions()
  const vehicles = useVehicleOptions()
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [anchor, setAnchor] = useState(() => startOfZonedDay(new Date(), FLEET_DEFAULT_TIMEZONE))
  const [mode, setMode] = useState<Mode>('week')
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const calendarZone = operationalTimeZone(undefined, branches.timezoneById.get(branchId))

  const range = useMemo(() => {
    if (mode === 'day') return { from: anchor, to: addZonedDays(anchor, 1, calendarZone) }
    if (mode === 'week') return { from: anchor, to: addZonedDays(anchor, 7, calendarZone) }
    const monthStart = startOfZonedMonth(anchor, calendarZone)
    return { from: monthStart, to: startOfZonedMonth(addZonedDays(monthStart, 32, calendarZone), calendarZone) }
  }, [anchor, mode, calendarZone])

  const needsOrganization = organizationScope.needsOrganization
  const query = useGetBookingCalendarQuery(
    {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      branchId: branchId || undefined,
      status: status || undefined,
      category: category || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: needsOrganization },
  )

  const days = useMemo(() => {
    const days: Date[] = []
    for (let cursor = range.from; cursor < range.to; cursor = addZonedDays(cursor, 1, calendarZone)) {
      days.push(cursor)
    }
    return days
  }, [range, calendarZone])

  function shift(direction: -1 | 1) {
    if (mode === 'month') {
      setAnchor(startOfZonedMonth(addZonedDays(anchor, direction * 32, calendarZone), calendarZone))
      return
    }
    setAnchor(addZonedDays(anchor, direction * (mode === 'week' ? 7 : 1), calendarZone))
  }

  const zone = (booking: Booking) =>
    operationalTimeZone(booking.timezone, branches.timezoneById.get(booking.branchId))

  return (
    <>
      <PageHeader
        title={t('bookings.calendar.title')}
        description={t('bookings.calendar.description')}
        action={
          <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.bookings}>
            {t('bookings.calendar.list')}
          </Link>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="flex gap-2" role="group" aria-label={t('bookings.calendar.mode')}>
          {(['day', 'week', 'month'] as const).map((value) => (
            <Button
              key={value}
              type="button"
              variant={mode === value ? 'primary' : 'secondary'}
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {t(`bookings.calendar.${value}` as MessageKey)}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => shift(-1)}>
            {t('bookings.calendar.previous')}
          </Button>
          <Button type="button" variant="secondary" onClick={() => shift(1)}>
            {t('bookings.calendar.next')}
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {branches.allowed ? (
          <Select
            label={t('bookings.columns.branch')}
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            options={[
              { value: '', label: t('bookings.filters.allBranches') },
              ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
            ]}
          />
        ) : null}
        <Select
          label={t('common.status')}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={[{ value: '', label: t('bookings.filters.allStatuses') }, ...options.statusOptions]}
        />
        <Select
          label={t('bookings.filters.category')}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          options={[{ value: '', label: t('bookings.filters.allCategories') }, ...vehicles.categoryOptions]}
        />
      </div>
      {query.data?.truncated ? <Alert tone="warning">{t('bookings.calendar.truncated')}</Alert> : null}
      {needsOrganization ? (
        <p className="text-muted text-sm">{t('bookings.form.organizationPlaceholder')}</p>
      ) : (
        <QueryState
          data={query.data}
          isLoading={query.isLoading}
          isFetching={query.isFetching && !query.isLoading}
          error={query.error}
          onRetry={query.refetch}
          isEmpty={(data) => data.items.length === 0}
          emptyTitle={t('bookings.calendar.empty')}
          emptyDescription={t('bookings.calendar.emptyDescription')}
        >
          {(data) => (
            <>
              <div className="grid gap-3 md:hidden">
                {data.items.map((booking) => (
                  <BookingChip key={booking.id} booking={booking} zone={zone(booking)} locale={locale} />
                ))}
              </div>
              <div className={`hidden gap-2 md:grid ${mode === 'day' ? 'md:grid-cols-1' : 'md:grid-cols-7'}`}>
                {days.map((day) => {
                  const dayKey = getZonedYmd(day, calendarZone)
                  const items = data.items.filter((booking) => {
                    return getZonedYmd(new Date(booking.startsAt), zone(booking)) === dayKey
                  })
                  return (
                    <section key={day.toISOString()} className="border-line grid content-start gap-2 rounded-lg border p-2">
                      <h2 className="text-sm font-medium" dir="ltr">
                        {getZonedYmd(day, calendarZone)}
                      </h2>
                      {items.length === 0 ? (
                        <p className="text-muted text-xs">{t('bookings.calendar.none')}</p>
                      ) : (
                        items.map((booking) => (
                          <BookingChip key={booking.id} booking={booking} zone={zone(booking)} locale={locale} />
                        ))
                      )}
                    </section>
                  )
                })}
              </div>
            </>
          )}
        </QueryState>
      )}
    </>
  )
}

function BookingChip({ booking, zone, locale }: { booking: Booking; zone: string; locale: string }) {
  const options = useBookingOptions()
  return (
    <Link
      to={`${appConfig.routes.bookings}/${encodeURIComponent(booking.id)}`}
      className="border-line bg-surface hover:bg-canvas focus-visible:outline-brand grid gap-1 rounded-md border p-2 text-start text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span className="font-medium" dir="ltr">
        {booking.bookingNumber}
      </span>
      <span>{booking.customerDisplayName}</span>
      {booking.vehiclePlate ? <span dir="ltr">{booking.vehiclePlate}</span> : null}
      <span dir="ltr">{formatInZone(booking.startsAt, zone, locale)}</span>
      <StatusBadge value={booking.status} options={options.statusOptions} />
      <span className="text-muted text-xs">{options.labelOf(options.sourceOptions, booking.source)}</span>
    </Link>
  )
}
