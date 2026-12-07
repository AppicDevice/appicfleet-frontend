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
import type { VehicleStats } from '@/features/vehicles/schemas/vehicle.schema'
import { useTranslation } from '@/i18n'

export function VehicleStatCards({
  stats,
  isLoading,
}: {
  stats?: VehicleStats
  isLoading?: boolean
}) {
  const { t } = useTranslation()
  const total = stats?.total ?? 0
  const available = stats?.available ?? 0
  const rented = stats?.rented ?? 0
  const maintenance = stats?.maintenance ?? 0

  return (
    <InteractiveStatCards
      isLoading={isLoading && !stats}
      items={
        stats || !isLoading
          ? [
              {
                label: t('vehicles.stats.total'),
                value: total,
                icon: <FleetIcon className="size-5" />,
                tone: 'up',
              },
              {
                label: t('vehicles.stats.available'),
                value: available,
                icon: <CheckCircleIcon className="size-5" />,
                tone: 'up',
                share: shareOf(available, total),
              },
              {
                label: t('vehicles.stats.rented'),
                value: rented,
                icon: <SteeringWheelIcon className="size-5" />,
                tone: 'up',
                share: shareOf(rented, total),
              },
              {
                label: t('vehicles.stats.maintenance'),
                value: maintenance,
                icon: <WrenchIcon className="size-5" />,
                tone: 'down',
                share: shareOf(maintenance, total),
              },
            ]
          : []
      }
    />
  )
}
