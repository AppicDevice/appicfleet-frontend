import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import {
  BuildingIcon,
  CheckCircleIcon,
  ContractIcon,
  UsersIcon,
} from '@/components/ui/icons'
import type { ContractStats } from '@/features/contracts/schemas/contract.schema'
import { useTranslation } from '@/i18n'

export function ContractStatCards({ stats }: { stats: ContractStats }) {
  const { t } = useTranslation()
  const total = stats.total

  return (
    <InteractiveStatCards
      items={[
        {
          label: t('contracts.stats.total'),
          value: total,
          icon: <ContractIcon className="size-5" />,
          tone: 'up',
        },
        {
          label: t('contracts.stats.active'),
          value: stats.active,
          icon: <CheckCircleIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.active, total),
        },
        {
          label: t('contracts.stats.b2c'),
          value: stats.b2c,
          icon: <UsersIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.b2c, total),
        },
        {
          label: t('contracts.stats.b2b'),
          value: stats.b2b,
          icon: <BuildingIcon className="size-5" />,
          tone: 'down',
          share: shareOf(stats.b2b, total),
        },
      ]}
    />
  )
}
