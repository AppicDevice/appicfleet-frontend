import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import { CheckCircleIcon, ExpenseIcon, WrenchIcon } from '@/components/ui/icons'
import { useTranslation } from '@/i18n'

export type ExpenseStatsSummary = {
  total: number
  paid: number
  pending: number
}

export function ExpenseStatCards({
  stats,
  isLoading,
}: {
  stats?: ExpenseStatsSummary
  isLoading?: boolean
}) {
  const { t } = useTranslation()
  const values = stats ?? { total: 0, paid: 0, pending: 0 }

  return (
    <InteractiveStatCards
      columns={3}
      isLoading={isLoading && !stats}
      className={isLoading ? 'opacity-70' : undefined}
      items={[
        {
          label: t('procurement.expenses.stats.total'),
          value: values.total,
          icon: <ExpenseIcon className="size-5" />,
          tone: 'up',
        },
        {
          label: t('procurement.expenses.stats.paid'),
          value: values.paid,
          icon: <CheckCircleIcon className="size-5" />,
          tone: 'up',
          share: shareOf(values.paid, values.total),
        },
        {
          label: t('procurement.expenses.stats.pending'),
          value: values.pending,
          icon: <WrenchIcon className="size-5" />,
          tone: 'down',
          share: shareOf(values.pending, values.total),
        },
      ]}
    />
  )
}
