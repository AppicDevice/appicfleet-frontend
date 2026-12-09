import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import { CheckCircleIcon, InvoiceIcon, PencilIcon, FineIcon } from '@/components/ui/icons'
import type { InvoiceStats } from '@/features/finance/schemas/finance.schema'
import { useTranslation } from '@/i18n'

export type { InvoiceStats }

export function InvoiceStatCards({ stats }: { stats: InvoiceStats }) {
  const { t } = useTranslation()
  const total = stats.total

  return (
    <InteractiveStatCards
      items={[
        {
          label: t('finance.stats.total'),
          value: total,
          icon: <InvoiceIcon className="size-5" />,
          tone: 'up',
        },
        {
          label: t('finance.stats.posted'),
          value: stats.posted,
          icon: <CheckCircleIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.posted, total),
        },
        {
          label: t('finance.stats.draft'),
          value: stats.draft,
          icon: <PencilIcon className="size-5" />,
          tone: 'up',
          share: shareOf(stats.draft, total),
        },
        {
          label: t('finance.stats.overdue'),
          value: stats.overdue,
          icon: <FineIcon className="size-5" />,
          tone: 'down',
          share: shareOf(stats.overdue, total),
        },
      ]}
    />
  )
}
