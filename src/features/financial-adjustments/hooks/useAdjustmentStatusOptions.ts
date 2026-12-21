import { useMemo } from 'react'
import type { StatusOption } from '@/components/ui/StatusBadge'
import { useTranslation } from '@/i18n'

export function useAdjustmentStatusOptions() {
  const { t } = useTranslation()
  return useMemo(
    () =>
      [
        { value: 'requested', label: t('financialAdjustments.status.requested'), tone: 'neutral' },
        { value: 'draft', label: t('financialAdjustments.status.draft'), tone: 'neutral' },
        { value: 'pending_approval', label: t('financialAdjustments.status.pendingApproval'), tone: 'warning' },
        { value: 'approved', label: t('financialAdjustments.status.approved'), tone: 'success' },
        { value: 'rejected', label: t('financialAdjustments.status.rejected'), tone: 'danger' },
        { value: 'issued', label: t('financialAdjustments.status.issued'), tone: 'brand' },
        { value: 'posted', label: t('financialAdjustments.status.posted'), tone: 'success' },
        { value: 'partially_allocated', label: t('financialAdjustments.status.partiallyAllocated'), tone: 'warning' },
        { value: 'fully_allocated', label: t('financialAdjustments.status.fullyAllocated'), tone: 'success' },
        { value: 'cancelled', label: t('financialAdjustments.status.cancelled'), tone: 'danger' },
      ] as const satisfies readonly StatusOption[],
    [t],
  )
}
