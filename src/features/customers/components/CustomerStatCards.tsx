import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import {
  BuildingIcon,
  CheckCircleIcon,
  MapPinIcon,
  UsersIcon,
} from '@/components/ui/icons'
import type { CustomerStats } from '@/features/customers/schemas/customer.schema'
import { useTranslation } from '@/i18n'

export function CustomerStatCards({ stats }: { stats: CustomerStats }) {
  const { t } = useTranslation()
  const total = stats.total

  return (
    <InteractiveStatCards
      items={[
        {
          label: t('customers.stats.total'),
          value: total,
          icon: <UsersIcon className="size-5" />,
          tone: 'up',
        },
        {
          label: t('customers.stats.active'),
          value: stats.active,
          icon: <CheckCircleIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.active, total),
        },
        {
          label: t('customers.stats.organizations'),
          value: stats.organization,
          icon: <BuildingIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.organization, total),
        },
        {
          label: t('customers.stats.tourists'),
          value: stats.tourist,
          icon: <MapPinIcon className="size-5" />,
          tone: 'down',
          share: shareOf(stats.tourist, total),
        },
      ]}
    />
  )
}
