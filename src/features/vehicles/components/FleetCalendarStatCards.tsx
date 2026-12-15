import {
  InteractiveStatCards,
  shareOf,
} from '@/components/common/InteractiveStatCards'
import {
  CheckCircleIcon,
  FleetIcon,
  SteeringWheelIcon,
  WrenchIcon,
} from '@/components/ui/icons'
import type { FleetCalendarSummary } from '@/features/vehicles/schemas/fleetCalendar.schema'
import { useTranslation } from '@/i18n'

export function FleetCalendarStatCards({
  summary,
  blocked = 0,
  isLoading,
}: {
  summary?: FleetCalendarSummary
  blocked?: number
  isLoading?: boolean
}) {
  const { t } = useTranslation()
  const total = summary?.total ?? 0
  const inUse = summary?.inUse ?? 0
  const available = summary?.available ?? 0
  const maintenance = summary?.maintenance ?? 0

  return (
    <InteractiveStatCards
      columns={5}
      isLoading={isLoading && !summary}
      items={
        summary || !isLoading
          ? [
              {
                label: t('vehicles.calendar.stats.total'),
                value: total,
                icon: <FleetIcon className="size-5" />,
                tone: 'up',
              },
              {
                label: t('vehicles.calendar.stats.inUse'),
                value: inUse,
                icon: <SteeringWheelIcon className="size-5" />,
                tone: 'up',
                share: shareOf(inUse, total),
              },
              {
                label: t('vehicles.calendar.stats.available'),
                value: available,
                icon: <CheckCircleIcon className="size-5" />,
                tone: 'up',
                share: shareOf(available, total),
              },
              {
                label: t('vehicles.calendar.stats.maintenance'),
                value: maintenance,
                icon: <WrenchIcon className="size-5" />,
                tone: 'down',
                share: shareOf(maintenance, total),
              },
              {
                label: t('vehicles.calendar.stats.blocked'),
                value: blocked,
                icon: <FleetIcon className="size-5" />,
                tone: 'down',
                share: shareOf(blocked, total),
              },
            ]
          : []
      }
    />
  )
}
