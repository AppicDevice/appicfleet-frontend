import { Button } from '@/components/ui/Button'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { ChartAccount } from '@/features/accounting/schemas/chart-of-accounts.schema'
import { useTranslation } from '@/i18n'

type Props = {
  rows: ChartAccount[]
  canManage: boolean
  onEdit: (account: ChartAccount) => void
  onArchive: (account: ChartAccount) => void
  onRestore: (account: ChartAccount) => void
}

export function ChartAccountsTable({ rows, canManage, onEdit, onArchive, onRestore }: Props) {
  const { t } = useTranslation()

  const statusOptions = [
    { value: 'active', label: t('accounting.accounts.status.active'), tone: 'success' as const },
    { value: 'inactive', label: t('accounting.accounts.status.inactive'), tone: 'warning' as const },
    { value: 'archived', label: t('accounting.accounts.status.archived'), tone: 'warning' as const },
  ]

  const columns: DataTableColumn<ChartAccount>[] = [
    {
      id: 'code',
      header: t('accounting.fields.code'),
      cell: (row) => (
        <span dir="ltr" className="font-medium">
          {row.code}
        </span>
      ),
    },
    {
      id: 'name',
      header: t('accounting.fields.name'),
      cell: (row) => (
        <div>
          <p>{row.name}</p>
          <p className="text-muted text-xs">
            {row.isSystem
              ? t('accounting.accounts.badges.system')
              : t('accounting.accounts.badges.custom')}
            {row.systemRole ? ` · ${row.systemRole}` : ''}
          </p>
        </div>
      ),
    },
    {
      id: 'type',
      header: t('accounting.fields.accountType'),
      cell: (row) => t(`accounting.accountTypes.${row.accountType}` as 'accounting.accountTypes.asset'),
    },
    {
      id: 'postable',
      header: t('accounting.accounts.columns.postable'),
      cell: (row) =>
        row.canPost
          ? t('accounting.accounts.badges.postable')
          : t('accounting.accounts.badges.parent'),
    },
    {
      id: 'status',
      header: t('common.status'),
      cell: (row) => <StatusBadge value={row.status || (row.isActive ? 'active' : 'archived')} options={statusOptions} />,
    },
  ]

  if (canManage) {
    columns.push({
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => onEdit(row)}>
            {t('common.edit')}
          </Button>
          {row.status === 'archived' || !row.isActive ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => onRestore(row)}>
              {t('accounting.accounts.actions.restore')}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="ghost" onClick={() => onArchive(row)}>
              {t('accounting.accounts.actions.archive')}
            </Button>
          )}
        </div>
      ),
    })
  }

  return <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />
}
