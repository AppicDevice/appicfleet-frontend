import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { EyeIcon, FleetIcon } from '@/components/ui/icons'
import { appConfig } from '@/config/app.config'
import { VehicleThumbnail } from '@/features/vehicles/components/VehicleThumbnail'
import type { FleetCalendarEvent } from '@/features/vehicles/schemas/fleetCalendar.schema'
import { useTranslation } from '@/i18n'
import { formatDateTime } from '@/utils/formatDate'
import { cn } from '@/utils/cn'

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

export function FleetCalendarEventDrawer({
  open,
  event,
  onClose,
}: {
  open: boolean
  event: FleetCalendarEvent | null
  onClose: () => void
}) {
  const { t, locale } = useTranslation()
  if (!event) return null

  const days = durationDays(event.startsAt, event.endsAt)
  const currency = event.currency || 'AED'
  const rate =
    event.dailyRate != null && event.dailyRate !== ''
      ? `${currency} ${event.dailyRate}${
          event.rentalPeriod ? ` / ${event.rentalPeriod}` : ` / ${t('vehicles.calendar.details.day')}`
        }`
      : t('common.notSet')
  const total =
    event.totalAmount != null && event.totalAmount !== ''
      ? `${currency} ${event.totalAmount}`
      : t('common.notSet')
  const statusLabel =
    event.kind === 'available'
      ? t('vehicles.calendar.legend.reserved')
      : t(`vehicles.calendar.legend.${event.kind}` as 'vehicles.calendar.legend.in_use')

  return (
    <Drawer open={open} title={t('vehicles.calendar.details.title')} onClose={onClose}>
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
                event.contractStatus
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
          </dl>
        </section>

        <section className="grid gap-1.5">
          <h4 className="text-ink text-sm font-semibold">
            {t('vehicles.calendar.details.scheduleSection')}
          </h4>
          <dl className="border-line bg-canvas/60 grid overflow-hidden rounded-xl border">
            <Row
              label={t('vehicles.calendar.details.pickup')}
              value={formatDateTime(event.startsAt, locale)}
            />
            <Row
              label={t('vehicles.calendar.details.return')}
              value={formatDateTime(event.endsAt, locale)}
            />
            <Row
              label={t('vehicles.calendar.details.duration')}
              value={
                days > 0
                  ? `${days} ${t('vehicles.calendar.details.days')}`
                  : t('common.notSet')
              }
            />
            <Row label={t('vehicles.calendar.details.rate')} value={rate} />
            <Row label={t('vehicles.calendar.details.total')} value={total} mono />
          </dl>
        </section>

        <div className="grid gap-2 pt-1">
          {event.contractId ? (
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
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="border-line grid grid-cols-[7.25rem_1fr] gap-3 border-b px-3.5 py-2.5 last:border-b-0 sm:grid-cols-[8.5rem_1fr]">
      <dt className="text-muted text-xs font-medium">{label}</dt>
      <dd className={cn('text-ink text-sm font-medium capitalize', mono && 'tabular-nums')}>
        {value}
      </dd>
    </div>
  )
}
