import { InteractiveStatCards, shareOf } from '@/components/common/InteractiveStatCards'
import {
  CheckCircleIcon,
  UsersIcon,
  WrenchIcon,
} from '@/components/ui/icons'
import { useGetUsersQuery } from '@/features/users/api/usersApi'
import { useTranslation } from '@/i18n'

export function UserStatCards({ search }: { search?: string }) {
  const { t } = useTranslation()
  const filters = { page: 1, pageSize: 1, search: search || undefined }
  const totalQuery = useGetUsersQuery(filters)
  const activeQuery = useGetUsersQuery({ ...filters, status: 'active' })
  const invitedQuery = useGetUsersQuery({ ...filters, status: 'invited' })
  const inactiveQuery = useGetUsersQuery({ ...filters, status: 'inactive' })

  const isLoading =
    totalQuery.isLoading ||
    activeQuery.isLoading ||
    invitedQuery.isLoading ||
    inactiveQuery.isLoading

  const total = totalQuery.data?.total ?? 0
  const active = activeQuery.data?.total ?? 0
  const invited = invitedQuery.data?.total ?? 0
  const inactive = inactiveQuery.data?.total ?? 0

  return (
    <InteractiveStatCards
      isLoading={isLoading && !totalQuery.data}
      items={[
        {
          label: t('users.stats.total'),
          value: total,
          icon: <UsersIcon className="size-5" />,
          tone: 'up',
        },
        {
          label: t('users.stats.active'),
          value: active,
          icon: <CheckCircleIcon className="size-5" />,
          tone: 'up',
          share: shareOf(active, total),
        },
        {
          label: t('users.stats.invited'),
          value: invited,
          icon: <UsersIcon className="size-5" />,
          tone: 'up',
          share: shareOf(invited, total),
        },
        {
          label: t('users.stats.inactive'),
          value: inactive,
          icon: <WrenchIcon className="size-5" />,
          tone: 'down',
          share: shareOf(inactive, total),
        },
      ]}
    />
  )
}
