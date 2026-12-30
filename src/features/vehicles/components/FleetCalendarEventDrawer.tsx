import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { EyeIcon, FleetIcon } from '@/components/ui/icons'
import { appConfig } from '@/config/app.config'
import { VehicleThumbnail } from '@/features/vehicles/components/VehicleThumbnail'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import { useTranslation } from '@/i18n'
import { formatZonedDateTime } from '@/features/vehicles/utils/fleetTimezone'
import { cn } from '@/utils/cn'

function ratePeriodKey(period?: string): 'dailyRate' | 'weeklyRate' | 'monthlyRate' | 'yearlyRate' {
  const value = (period ?? 'daily').toLowerCase()
  if (value.includes('month')) return 'monthlyRate'
  if (value.includes('week')) return 'weeklyRate'
  if (value.includes('year')) return 'yearlyRate'
  return 'dailyRate'
}

function durationDays(startsAt: string, endsAt: string): number {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.max(1, Math.ceil((end - start) / (24 * 60 * 60 * 1000)))
}

function kindBadgeClass(kind: FleetCalendarEvent['kind']): string {
  if (kind === 'in_use') return 'text-blue-700 dark:text-blue-300'
  if (kind === 'available') return 'text-violet-700 dark:text-violet-300'
  if (kind === 'maintenance') return 'text-orange-700 dark:text-orange-300'
  return 'text-red-700 dark:text-red-300'
}

function drawerTitleKey(
  kind: FleetCalendarEvent['kind'],
):
  | 'vehicles.calendar.details.title'
  | 'vehicles.calendar.details.reservationTitle'
  | 'vehicles.calendar.details.maintenanceTitle'
  | 'vehicles.calendar.details.blockedTitle' {
  if (kind === 'maintenance') return 'vehicles.calendar.details.maintenanceTitle'
  if (kind === 'blocked') return 'vehicles.calendar.details.blockedTitle'
  if (kind === 'available') return 'vehicles.calendar.details.reservationTitle'
  return 'vehicles.calendar.details.title'
}

export function FleetCalendarEventDrawer({
  open,
  event,
  timeZone,
  onClose,
}: {
  open: boolean
  event: FleetCalendarEvent | null
  timeZone: string
  onClose: () => void
}) {
  const { t, locale } = useTranslation()
  if (!event) return null

  const openEnded = Boolean(event.openEnded) || !event.endsAt
  const days = openEnded || !event.endsAt ? 0 : durationDays(event.startsAt, event.endsAt)
  const currency = event.currency || 'AED'
  const amount = event.rateAmount || event.dailyRate
  const periodKey = ratePeriodKey(event.ratePeriod || event.rentalPeriod)
  const rate =
    amount != null && amount !== ''
      ? `${currency} ${amount}`
      : t('common.notSet')
  const total =
    event.totalAmount != null && event.totalAmount !== ''
      ? `${currency} ${event.totalAmount}`
      : t('common.notSet')
  const statusLabel =
    event.kind === 'available'
      ? t('vehicles.calendar.legend.reserved')
      : t(`vehicles.calendar.legend.${event.kind}` as 'vehicles.calendar.legend.in_use')
  const endLabel = openEnded
    ? t('vehicles.calendar.details.ongoing')
    : event.endsAt
      ? formatZonedDateTime(event.endsAt, timeZone, locale)
      : t('vehicles.calendar.details.unknown')
  const durationLabel = openEnded
    ? t('vehicles.calendar.details.ongoing')
    : days > 0
      ? `${days} ${t('vehicles.calendar.details.days')}`
      : t('vehicles.calendar.details.unknown')
  const bookingEvent = event.kind === 'in_use' || event.kind === 'available'
  const maintenanceCost =
    event.maintenanceCost != null && event.maintenanceCost !== ''
      ? `${currency} ${event.maintenanceCost}`
      : null

  return (
    <Drawer open={open} title={t(drawerTitleKey(event.kind))} onClose={onClose}>
      <div className="grid gap-5">
        <div className="border-line overflow-hidden rounded-2xl border shadow-sm">
          <div className="bg-canvas relative aspect-[16/10]">
            <VehicleThumbnail
              vehicleId={event.vehicleId}
              hasPhoto={event.hasPhoto}
              size="hero"
              alt={event.vehicleName}
              className="!h-full !w-full !rounded-none"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent p-4 pt-12">
              <span
                className={cn(
                  'inline-flex rounded-full bg-white px-2.5 py-1 text-xs font-semibold shadow-sm',
                  kindBadgeClass(event.kind),
                )}
              >
                {statusLabel}
              </span>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-white drop-shadow">
                {event.vehicleName}
              </h3>
              <p className="mt-0.5 text-sm text-white/90" dir="ltr">
                {event.plateNumber}
                {event.category ? ` · ${event.category}` : ''}
                {event.year ? ` · ${event.year}` : ''}
              </p>
            </div>
          </div>
        </div>

        {bookingEvent ? (
          <>
            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.bookingSection')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row
                  label={t('vehicles.calendar.details.contractId')}
                  value={event.contractNumber || t('common.notSet')}
                />
                <Row
                  label={t('vehicles.calendar.details.customer')}
                  value={event.customerName || t('common.notSet')}
                />
                <Row
                  label={t('vehicles.calendar.details.status')}
                  value={
                    event.assignmentStatus
                      ? event.assignmentStatus.replaceAll('_', ' ')
                      : event.contractStatus
                        ? event.contractStatus.replaceAll('_', ' ')
                        : statusLabel
                  }
                />
                <Row
                  label={t('vehicles.calendar.details.assignedTo')}
                  value={event.driverName || t('common.notSet')}
                />
                {event.branchName ? (
                  <Row label={t('vehicles.calendar.details.branch')} value={event.branchName} />
                ) : null}
                {event.assignmentType ? (
                  <Row
                    label={t('vehicles.calendar.details.assignmentType')}
                    value={
                      event.assignmentType === 'replacement'
                        ? t('vehicles.calendar.details.replacement')
                        : event.assignmentType
                    }
                  />
                ) : null}
                {event.overdue ? (
                  <Row
                    label={t('vehicles.calendar.details.status')}
                    value={t('vehicles.calendar.details.overdue')}
                  />
                ) : null}
              </dl>
            </section>

            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.scheduleSection')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row
                  label={t('vehicles.calendar.details.pickup')}
                  value={formatZonedDateTime(event.startsAt, timeZone, locale)}
                  plain
                />
                <Row label={t('vehicles.calendar.details.return')} value={endLabel} plain />
                <Row label={t('vehicles.calendar.details.duration')} value={durationLabel} />
                <Row label={t(`vehicles.calendar.details.${periodKey}`)} value={rate} plain />
                <Row label={t('vehicles.calendar.details.total')} value={total} mono plain />
                {event.kmOut != null || event.kmIn != null ? (
                  <Row
                    label={t('vehicles.calendar.details.km')}
                    value={`${event.kmOut ?? '—'} / ${event.kmIn ?? '—'}`}
                    mono
                  />
                ) : null}
                {event.fuelOut != null || event.fuelIn != null ? (
                  <Row
                    label={t('vehicles.calendar.details.fuel')}
                    value={`${event.fuelOut ?? '—'} / ${event.fuelIn ?? '—'}`}
                    mono
                  />
                ) : null}
              </dl>
            </section>
          </>
        ) : null}

        {event.kind === 'maintenance' ? (
          <>
            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.maintenanceSection')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row label={t('vehicles.calendar.details.status')} value={statusLabel} />
                <Row
                  label={t('vehicles.calendar.details.reason')}
                  value={event.reason?.trim() || t('vehicles.calendar.details.unknown')}
                  plain
                />
                {event.serviceReference ? (
                  <Row
                    label={t('vehicles.calendar.details.serviceReference')}
                    value={event.serviceReference}
                    plain
                  />
                ) : null}
                {event.serviceStatus ? (
                  <Row
                    label={t('vehicles.calendar.details.status')}
                    value={event.serviceStatus.replaceAll('_', ' ')}
                  />
                ) : null}
                {event.branchName ? (
                  <Row label={t('vehicles.calendar.details.branch')} value={event.branchName} />
                ) : null}
              </dl>
            </section>

            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.maintenanceSchedule')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row
                  label={t('vehicles.calendar.details.maintenanceStart')}
                  value={formatZonedDateTime(event.startsAt, timeZone, locale)}
                  plain
                />
                <Row
                  label={t('vehicles.calendar.details.expectedCompletion')}
                  value={endLabel}
                  plain
                />
                <Row label={t('vehicles.calendar.details.duration')} value={durationLabel} />
                {maintenanceCost ? (
                  <Row
                    label={t('vehicles.calendar.details.maintenanceCost')}
                    value={maintenanceCost}
                    mono
                    plain
                  />
                ) : null}
              </dl>
            </section>
          </>
        ) : null}

        {event.kind === 'blocked' ? (
          <>
            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.blockedSection')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row label={t('vehicles.calendar.details.status')} value={statusLabel} />
                <Row
                  label={t('vehicles.calendar.details.blockedReason')}
                  value={event.reason?.trim() || event.title || t('vehicles.calendar.details.unknown')}
                  plain
                />
                {event.branchName ? (
                  <Row label={t('vehicles.calendar.details.branch')} value={event.branchName} />
                ) : null}
              </dl>
            </section>

            <section className="grid gap-1.5">
              <h4 className="text-ink text-sm font-semibold">
                {t('vehicles.calendar.details.blockedSchedule')}
              </h4>
              <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
                <Row
                  label={t('vehicles.calendar.details.blockedStart')}
                  value={formatZonedDateTime(event.startsAt, timeZone, locale)}
                  plain
                />
                <Row label={t('vehicles.calendar.details.blockedEnd')} value={endLabel} plain />
                <Row label={t('vehicles.calendar.details.duration')} value={durationLabel} />
              </dl>
            </section>
          </>
        ) : null}

        <div className="grid gap-2 pt-1">
          {bookingEvent && event.contractId ? (
            <Link to={`${appConfig.routes.contracts}/${encodeURIComponent(event.contractId)}`}>
              <Button type="button" className="w-full">
                <EyeIcon className="size-4" />
                {t('vehicles.calendar.details.viewContract')}
              </Button>
            </Link>
          ) : null}
          <Link to={`${appConfig.routes.vehicles}/${encodeURIComponent(event.vehicleId)}`}>
            <Button type="button" variant="outline" className="w-full">
              <FleetIcon className="size-4" />
              {t('vehicles.calendar.details.viewVehicle')}
            </Button>
          </Link>
          <Button type="button" variant="ghost" className="w-full" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      </div>
    </Drawer>
  )
}

function Row({
  label,
  value,
  mono,
  plain,
}: {
  label: string
  value: string
  mono?: boolean
  plain?: boolean
}) {
  return (
    <div className="border-line grid grid-cols-[7.25rem_1fr] gap-3 border-b px-3.5 py-2.5 last:border-b-0 sm:grid-cols-[8.5rem_1fr]">
      <dt className="text-muted text-xs font-medium">{label}</dt>
      <dd
        className={cn(
          'text-ink text-sm font-medium',
          !plain && 'capitalize',
          mono && 'tabular-nums',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
