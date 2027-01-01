import type { ReactNode } from 'react'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingState } from '@/components/feedback/LoadingState'
import { SortIcon } from '@/components/ui/icons'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

export type DataTableColumn<T> = {
  id: string
  header: string
  cell: (row: T) => ReactNode
  className?: string
  sortable?: boolean
}

type DataTableProps<T> = {
  columns: readonly DataTableColumn<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
  loadingLabel?: string
  /** `fleet` = blue header + white labels (contracts/vehicles list look). */
  variant?: 'default' | 'fleet'
  tableClassName?: string
}

/**
 * Reusable data-table foundation for future modules.
 * Supports loading / empty / error shells; sorting/filtering arrive later.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  error,
  onRetry,
  emptyTitle,
  emptyDescription,
  loadingLabel,
  variant = 'default',
  tableClassName,
}: DataTableProps<T>) {
  const { t } = useTranslation()

  if (isLoading) {
    return <LoadingState label={loadingLabel ?? t('common.loading')} />
  }

  if (error) {
    return <ErrorState error={error} onRetry={onRetry} />
  }

  if (!Array.isArray(rows)) {
    console.error('DataTable received a non-array rows payload.')
    return <ErrorState error={new Error('errors.parse')} onRetry={onRetry} />
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        title={emptyTitle ?? t('feedback.emptyTitle')}
        description={emptyDescription ?? t('feedback.emptyDescription')}
      />
    )
  }

  return (
    <Table className={tableClassName}>
      <THead variant={variant}>
        <TR>
          {columns.map((column) => (
            <TH key={column.id} className={column.className} variant={variant}>
              <span className="inline-flex items-center gap-1.5">
                {column.header}
                {column.sortable !== false && variant === 'fleet' ? (
                  <SortIcon className={cn('size-3.5 opacity-80', variant === 'fleet' ? 'text-white/80' : 'text-muted')} />
                ) : null}
              </span>
            </TH>
          ))}
        </TR>
      </THead>
      <TBody>
        {rows.map((row) => (
          <TR key={rowKey(row)}>
            {columns.map((column) => (
              <TD key={column.id} className={column.className}>
                {column.cell(row)}
              </TD>
            ))}
          </TR>
        ))}
      </TBody>
    </Table>
  )
}
