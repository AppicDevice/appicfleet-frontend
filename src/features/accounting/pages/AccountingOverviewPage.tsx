import { Link } from 'react-router'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { AccountingIcon } from '@/components/ui/icons'
import { appConfig } from '@/config/app.config'
import { AccountingHeroArt } from '@/features/accounting/components/AccountingHeroArt'
import {
  AccountingModuleIcon,
  OpenPillArrow,
  type AccountingModuleIconName,
} from '@/features/accounting/components/AccountingModuleIcon'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import type { MessageKey } from '@/i18n'
import { cn } from '@/utils/cn'

type ModuleTone = 'blue' | 'green' | 'teal' | 'slate'

type ModuleLink = {
  to: string
  labelKey: MessageKey
  descriptionKey: MessageKey
  icon: AccountingModuleIconName
  tone: ModuleTone
}

const MODULE_LINKS: ModuleLink[] = [
  {
    to: appConfig.routes.accountingArchitecture,
    labelKey: 'accounting.overview.links.architecture',
    descriptionKey: 'accounting.overview.modules.architectureHelp',
    icon: 'architecture',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingAccounts,
    labelKey: 'accounting.overview.links.chartOfAccounts',
    descriptionKey: 'accounting.overview.modules.chartHelp',
    icon: 'chart',
    tone: 'slate',
  },
  {
    to: appConfig.routes.accountingJournals,
    labelKey: 'accounting.overview.links.journals',
    descriptionKey: 'accounting.overview.modules.journalsHelp',
    icon: 'journals',
    tone: 'green',
  },
  {
    to: appConfig.routes.accountingApprovals,
    labelKey: 'accounting.overview.links.approvals',
    descriptionKey: 'accounting.overview.modules.approvalsHelp',
    icon: 'approvals',
    tone: 'green',
  },
  {
    to: appConfig.routes.accountingAccruals,
    labelKey: 'accounting.overview.links.accruals',
    descriptionKey: 'accounting.overview.modules.accrualsHelp',
    icon: 'accruals',
    tone: 'slate',
  },
  {
    to: appConfig.routes.accountingDepreciation,
    labelKey: 'accounting.overview.links.depreciation',
    descriptionKey: 'accounting.overview.modules.depreciationHelp',
    icon: 'depreciation',
    tone: 'teal',
  },
  {
    to: appConfig.routes.accountingFinancing,
    labelKey: 'accounting.overview.links.financing',
    descriptionKey: 'accounting.overview.modules.financingHelp',
    icon: 'financing',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingLedger,
    labelKey: 'accounting.overview.links.ledger',
    descriptionKey: 'accounting.overview.modules.ledgerHelp',
    icon: 'ledger',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingTrialBalance,
    labelKey: 'accounting.overview.links.trialBalance',
    descriptionKey: 'accounting.overview.modules.trialBalanceHelp',
    icon: 'trialBalance',
    tone: 'slate',
  },
  {
    to: appConfig.routes.accountingPeriods,
    labelKey: 'accounting.overview.links.periods',
    descriptionKey: 'accounting.overview.modules.periodsHelp',
    icon: 'periods',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingClose,
    labelKey: 'accounting.overview.links.close',
    descriptionKey: 'accounting.overview.modules.closeHelp',
    icon: 'close',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingSettings,
    labelKey: 'accounting.overview.links.settings',
    descriptionKey: 'accounting.overview.modules.settingsHelp',
    icon: 'settings',
    tone: 'blue',
  },
  {
    to: appConfig.routes.accountingReconciliation,
    labelKey: 'accounting.overview.links.reconciliation',
    descriptionKey: 'accounting.overview.modules.reconciliationHelp',
    icon: 'trialBalance',
    tone: 'teal',
  },
]

export function AccountingOverviewPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.overview.title'))

  return (
    <div className="flex min-h-[calc(100svh-7.5rem)] w-full flex-1 flex-col gap-4 sm:gap-5 lg:gap-6">
      <Breadcrumbs />

      <section
        className={cn(
          'relative w-full overflow-hidden rounded-2xl sm:rounded-3xl',
          'px-4 py-3.5 sm:px-5 sm:py-4 lg:px-6 lg:py-4',
          'bg-[linear-gradient(118deg,#0B74DE_0%,#0666CB_48%,#0552A8_100%)]',
          'shadow-[0_14px_32px_rgba(6,102,203,0.24)]',
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 20%, rgba(255,255,255,0.28), transparent 42%), radial-gradient(circle at 82% 30%, rgba(255,255,255,0.16), transparent 36%)',
          }}
        />
        <div className="relative z-[1] flex items-center justify-between gap-3 lg:gap-6">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/18 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)] backdrop-blur-sm sm:size-11 lg:size-12">
              <AccountingIcon className="size-5 sm:size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl lg:text-[1.75rem]">
                {t('accounting.overview.title')}
              </h1>
              <p className="mt-0.5 max-w-2xl text-xs leading-snug text-white/90 sm:mt-1 sm:text-sm">
                {t('accounting.overview.description')}
              </p>
            </div>
          </div>
          <AccountingHeroArt className="hidden h-16 w-[30%] max-w-[240px] shrink-0 md:block lg:h-[4.5rem] lg:w-[34%] lg:max-w-[280px]" />
        </div>
      </section>

      <section className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
        <div className="shrink-0">
          <h2 className="text-ink text-base font-bold tracking-tight sm:text-lg lg:text-xl">
            {t('accounting.overview.modules.title')}
          </h2>
          <p className="text-muted mt-0.5 text-xs sm:mt-1 sm:text-sm">
            {t('accounting.overview.modules.description')}
          </p>
        </div>

        <div
          className={cn(
            'grid flex-1 content-start gap-2.5 sm:gap-3 lg:gap-3.5',
            'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
            'auto-rows-fr',
          )}
        >
          {MODULE_LINKS.map((module) => (
            <Link
              key={module.to}
              to={module.to}
              className={cn(
                'border-line bg-surface group flex h-full min-h-[4.25rem] items-center gap-2.5 rounded-2xl border p-2.5 sm:min-h-[4.75rem] sm:gap-3 sm:p-3 lg:min-h-[5rem] lg:p-3.5',
                'shadow-[0_1px_2px_rgba(4,16,40,0.04),0_8px_24px_rgba(4,16,40,0.05)]',
                'motion-safe:transition-[box-shadow,transform,border-color,background-color] motion-safe:duration-normal',
                'hover:border-brand/30 hover:bg-[color-mix(in_srgb,var(--ui-brand-soft)_35%,var(--ui-surface))] hover:shadow-[0_10px_28px_rgba(4,16,40,0.08)]',
                'focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-2',
              )}
            >
              <AccountingModuleIcon
                name={module.icon}
                tone={module.tone}
                className="size-9 sm:size-10 lg:size-11"
              />
              <div className="min-w-0 flex-1">
                <p className="text-ink text-[0.8125rem] font-bold leading-tight tracking-tight sm:text-sm lg:text-[0.9375rem]">
                  {t(module.labelKey)}
                </p>
                <p className="text-muted mt-0.5 line-clamp-2 text-[0.6875rem] leading-snug sm:text-xs lg:text-[0.8125rem]">
                  {t(module.descriptionKey)}
                </p>
              </div>
              <span
                className={cn(
                  'border-brand text-brand group-hover:bg-brand group-hover:text-brand-contrast',
                  'inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2 py-1 text-[0.6875rem] font-semibold leading-none sm:gap-1 sm:px-2.5 sm:py-1.5 sm:text-xs',
                  'motion-safe:transition-[background-color,color] motion-safe:duration-normal',
                )}
              >
                {t('accounting.overview.modules.open')}
                <OpenPillArrow className="size-3 sm:size-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
