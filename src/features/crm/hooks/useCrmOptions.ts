import { useMemo } from 'react'
import { useTranslation } from '@/i18n'

export function useCrmOptions() {
  const { t } = useTranslation()
  return useMemo(
    () => ({
      stageOptions: [
        { value: 'new', label: t('crm.stages.new'), tone: 'info' as const },
        { value: 'contacted', label: t('crm.stages.contacted'), tone: 'info' as const },
        { value: 'qualified', label: t('crm.stages.qualified'), tone: 'success' as const },
        { value: 'proposal', label: t('crm.stages.proposal'), tone: 'warning' as const },
        { value: 'won', label: t('crm.stages.won'), tone: 'success' as const },
        { value: 'lost', label: t('crm.stages.lost'), tone: 'danger' as const },
        { value: 'disqualified', label: t('crm.stages.disqualified'), tone: 'neutral' as const },
      ],
      sourceOptions: [
        { value: 'manual', label: t('crm.sources.manual') },
        { value: 'website', label: t('crm.sources.website') },
        { value: 'walk_in', label: t('crm.sources.walk_in') },
        { value: 'referral', label: t('crm.sources.referral') },
        { value: 'partner', label: t('crm.sources.partner') },
        { value: 'other', label: t('crm.sources.other') },
      ],
      quoteStatusOptions: [
        { value: 'draft', label: t('crm.quoteStatus.draft'), tone: 'neutral' as const },
        { value: 'sent', label: t('crm.quoteStatus.sent'), tone: 'info' as const },
        { value: 'accepted', label: t('crm.quoteStatus.accepted'), tone: 'success' as const },
        { value: 'rejected', label: t('crm.quoteStatus.rejected'), tone: 'danger' as const },
        { value: 'expired', label: t('crm.quoteStatus.expired'), tone: 'warning' as const },
        { value: 'cancelled', label: t('crm.quoteStatus.cancelled'), tone: 'neutral' as const },
      ],
      followupStatusOptions: [
        { value: 'open', label: t('crm.followupStatus.open'), tone: 'info' as const },
        { value: 'done', label: t('crm.followupStatus.done'), tone: 'success' as const },
        { value: 'cancelled', label: t('crm.followupStatus.cancelled'), tone: 'neutral' as const },
      ],
    }),
    [t],
  )
}
