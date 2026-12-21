import { appConfig } from '@/config/app.config'
import type { MessageKey } from '@/i18n'

/** Resolve breadcrumb labels to real routes. Missing keys stay non-clickable. */
export const BREADCRUMB_ROUTES: Partial<Record<MessageKey, string>> = {
  'navigation.accounting': appConfig.routes.accounting,
  'navigation.accountingArchitecture': appConfig.routes.accountingArchitecture,
  'navigation.chartOfAccounts': appConfig.routes.accountingAccounts,
  'navigation.journals': appConfig.routes.accountingJournals,
  'navigation.journalApprovals': appConfig.routes.accountingApprovals,
  'navigation.accrualRevenue': appConfig.routes.accountingAccruals,
  'navigation.depreciation': appConfig.routes.accountingDepreciation,
  'navigation.ownershipFinancing': appConfig.routes.accountingFinancing,
  'navigation.generalLedger': appConfig.routes.accountingLedger,
  'navigation.trialBalance': appConfig.routes.accountingTrialBalance,
  'navigation.fiscalPeriods': appConfig.routes.accountingPeriods,
  'navigation.financialClose': appConfig.routes.accountingClose,
  'navigation.accountingSettings': appConfig.routes.accountingSettings,
  'navigation.invoices': appConfig.routes.invoices,
  'navigation.payments': appConfig.routes.payments,
  'navigation.receipts': appConfig.routes.receipts,
  'navigation.creditNotes': appConfig.routes.creditNotes,
  'navigation.debitNotes': appConfig.routes.debitNotes,
  'navigation.financialAdjustments': appConfig.routes.financialAdjustments,
  'navigation.deposits': appConfig.routes.deposits,
  'navigation.expenses': appConfig.routes.expenses,
  'navigation.finance': appConfig.routes.invoices,
  'navigation.financeAndAccounting': appConfig.routes.accounting,
}
