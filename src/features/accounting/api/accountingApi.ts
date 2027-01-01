import { API_ENDPOINTS } from '@/config/constants'
import {
  accountSchema,
  fiscalPeriodSchema,
  fiscalYearSchema,
  journalDetailSchema,
  journalSchema,
  ledgerReportSchema,
  overviewSchema,
  trialBalanceSchema,
  type Account,
  type FiscalPeriod,
  type FiscalYear,
  type Journal,
  type JournalDetail,
  type JournalWriteBody,
  type LedgerReport,
  type ListQuery,
  type TrialBalance,
} from '@/features/accounting/schemas/accounting.schema'
import {
  accountingLedgerSchema,
  scopeValidationSchema,
  type AccountingLedger,
  type ScopeValidation,
} from '@/features/accounting/schemas/architecture.schema'
import {
  accountMappingSchema,
  chartAccountSchema,
  type AccountMapping,
  type ChartAccount,
} from '@/features/accounting/schemas/chart-of-accounts.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parseArray, parseListRecord, parsePage, parseResource, unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'
import { z } from 'zod'

const accountsTag = { type: 'GlAccounts' as const, id: 'LIST' }
const mappingsTag = { type: 'GlAccounts' as const, id: 'MAPPINGS' }
const journalsTag = { type: 'Journals' as const, id: 'LIST' }
const periodsTag = { type: 'FiscalPeriods' as const, id: 'LIST' }
const ledgersTag = { type: 'AccountingLedgers' as const, id: 'LIST' }

export const accountingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAccountingOverview: builder.query<z.infer<typeof overviewSchema>, { legalEntityId?: string } | void>({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/overview`, params: query ?? {} }),
      transformResponse: (response: unknown) => parseResource(overviewSchema, response, 'accounting.loadError'),
    }),
    getAccountingReconciliation: builder.query<
      {
        organizationId: string
        legalEntityId: string
        cashBankLedger: string
        matchedCount: number
        varianceCount: number
        checks: Array<{
          code: string
          title: string
          registerBalance: string
          ledgerBalance: string
          difference: string
          status: string
          details: string
        }>
      },
      { legalEntityId: string; organizationId?: string }
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/reconciliation`, params: query }),
      transformResponse: (response: unknown) =>
        parseResource(
          z.object({
            organizationId: z.string(),
            legalEntityId: z.string(),
            cashBankLedger: z.string(),
            matchedCount: z.number(),
            varianceCount: z.number(),
            checks: z.array(
              z.object({
                code: z.string(),
                title: z.string(),
                registerBalance: z.string(),
                ledgerBalance: z.string(),
                difference: z.string(),
                status: z.string(),
                details: z.string(),
              }),
            ),
          }),
          response,
          'accounting.loadError',
        ),
    }),
    getAccountingArchitecture: builder.query<
      Paginated<AccountingLedger>,
      {
        page?: number
        pageSize?: number
        search?: string
        organizationId?: string
        legalEntityId?: string
        status?: string
      }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/architecture`,
        params: buildListParams(query),
      }),
      transformResponse: (response: unknown) =>
        parsePage(accountingLedgerSchema, response, 'accounting.loadError'),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((item) => ({ type: 'AccountingLedgers' as const, id: item.id })),
              ledgersTag,
            ]
          : [ledgersTag],
    }),
    runAccountingArchitectureAction: builder.mutation<
      AccountingLedger | ScopeValidation,
      { action: string; body: Record<string, unknown> }
    >({
      query: ({ action, body }) => ({
        url: `${API_ENDPOINTS.accounting}/architecture/actions/${encodeURIComponent(action)}`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown, _meta, arg) => {
        if (arg.action === 'validate-scope') {
          return parseResource(scopeValidationSchema, response, 'accounting.loadError')
        }
        return parseResource(accountingLedgerSchema, response, 'accounting.loadError')
      },
      invalidatesTags: (_r, error, arg) => (error || arg.action === 'validate-scope' ? [] : [ledgersTag]),
    }),
    getAccounts: builder.query<Paginated<Account>, ListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/accounts`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(accountSchema, response, 'accounting.loadError'),
      providesTags: (result) =>
        result ? [...result.items.map((item) => ({ type: 'GlAccount' as const, id: item.id })), accountsTag] : [accountsTag],
    }),
    getChartOfAccounts: builder.query<Paginated<ChartAccount>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/chart-of-accounts`,
        params: buildListParams(query),
      }),
      transformResponse: (response: unknown) =>
        parsePage(chartAccountSchema, response, 'accounting.loadError'),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((item) => ({ type: 'GlAccount' as const, id: item.id })),
              accountsTag,
            ]
          : [accountsTag],
    }),
    getAccountMappings: builder.query<
      AccountMapping[],
      { legalEntityId: string; organizationId?: string; includeHistory?: boolean; asOf?: string }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/chart-of-accounts/mappings`,
        params: {
          legalEntityId: query.legalEntityId,
          organizationId: query.organizationId,
          includeHistory: query.includeHistory ? 'true' : undefined,
          asOf: query.asOf,
        },
      }),
      transformResponse: (response: unknown) =>
        parseArray(accountMappingSchema, response, 'accounting.loadError'),
      providesTags: [mappingsTag],
    }),
    runChartOfAccountsAction: builder.mutation<
      ChartAccount | AccountMapping | { created: number; total: number },
      { action: string; body: Record<string, unknown> }
    >({
      query: ({ action, body }) => ({
        url: `${API_ENDPOINTS.accounting}/chart-of-accounts/actions/${encodeURIComponent(action)}`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown, _meta, arg) => {
        if (arg.action === 'seed') {
          return unwrapEnvelope(response) as { created: number; total: number }
        }
        if (arg.action === 'upsert-mapping') {
          return parseResource(accountMappingSchema, response, 'accounting.loadError')
        }
        return parseResource(chartAccountSchema, response, 'accounting.loadError')
      },
      invalidatesTags: [accountsTag, mappingsTag],
    }),
    getAccountTree: builder.query<Account[], void>({
      query: () => `${API_ENDPOINTS.accounting}/accounts/tree`,
      transformResponse: (response: unknown) =>
        parseArray(accountSchema, response, 'accounting.loadError'),
      providesTags: [accountsTag],
    }),
    createAccount: builder.mutation<Account, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/accounts`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(accountSchema, response, 'accounting.loadError'),
      invalidatesTags: [accountsTag],
    }),
    seedChart: builder.mutation<{ created: number; total: number }, { legalEntityId: string }>({
      query: (body) => ({
        url: `${API_ENDPOINTS.accounting}/chart-of-accounts/actions/seed`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as { created: number; total: number },
      invalidatesTags: [accountsTag, mappingsTag],
    }),
    getJournals: builder.query<Paginated<Journal>, ListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/journals`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(journalSchema, response, 'accounting.loadError'),
      providesTags: (result) =>
        result ? [...result.items.map((item) => ({ type: 'Journal' as const, id: item.id })), journalsTag] : [journalsTag],
    }),
    getJournal: builder.query<JournalDetail, string>({
      query: (id) => `${API_ENDPOINTS.accounting}/journals/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => parseResource(journalDetailSchema, response, 'accounting.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'Journal', id }],
    }),
    createJournal: builder.mutation<JournalDetail, JournalWriteBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/journals`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(journalDetailSchema, response, 'accounting.loadError'),
      invalidatesTags: [journalsTag],
    }),
    journalAction: builder.mutation<JournalDetail, { id: string; action: string; body?: unknown }>({
      query: ({ id, action, body }) => ({
        url: `${API_ENDPOINTS.accounting}/journals/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseResource(journalDetailSchema, response, 'accounting.loadError'),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Journal', id }, journalsTag],
    }),
    getFiscalYears: builder.query<
      FiscalYear[],
      { legalEntityId?: string; organizationId?: string } | void
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/fiscal-years`, params: query ?? {} }),
      transformResponse: (response: unknown) =>
        parseArray(fiscalYearSchema, response, 'accounting.loadError'),
      providesTags: [periodsTag],
    }),
    getFiscalPeriods: builder.query<
      FiscalPeriod[],
      { legalEntityId?: string; fiscalYearId?: string; organizationId?: string } | void
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/fiscal-periods`, params: query ?? {} }),
      transformResponse: (response: unknown) =>
        parseArray(fiscalPeriodSchema, response, 'accounting.loadError'),
      providesTags: [periodsTag],
    }),
    createFiscalYear: builder.mutation<FiscalYear, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/fiscal-years`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(fiscalYearSchema, response, 'accounting.loadError'),
      invalidatesTags: [periodsTag],
    }),
    createFiscalPeriod: builder.mutation<FiscalPeriod, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/fiscal-periods`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(fiscalPeriodSchema, response, 'accounting.loadError'),
      invalidatesTags: [periodsTag],
    }),
    periodAction: builder.mutation<FiscalPeriod, { id: string; action: string; reason: string }>({
      query: ({ id, action, reason }) => ({
        url: `${API_ENDPOINTS.accounting}/fiscal-periods/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) => parseResource(fiscalPeriodSchema, response, 'accounting.loadError'),
      invalidatesTags: [periodsTag],
    }),
    getTrialBalance: builder.query<TrialBalance, { fiscalPeriodId: string }>({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/trial-balance`, params: query }),
      transformResponse: (response: unknown) =>
        parseResource(trialBalanceSchema, response, 'accounting.loadError'),
    }),
    getLedger: builder.query<LedgerReport, ListQuery & { accountId: string }>({
      query: (query) => ({ url: `${API_ENDPOINTS.accounting}/ledger`, params: buildListParams(query) }),
      transformResponse: (response: unknown) =>
        parseResource(ledgerReportSchema, response, 'accounting.loadError'),
    }),
    getJournalApprovals: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/approvals`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) =>
        parseListRecord(response, 'accounting.loadError') as Paginated<Record<string, unknown>>,
      providesTags: [journalsTag],
    }),
    getRevenueConcepts: builder.query<Record<string, unknown>, { legalEntityId: string; organizationId?: string }>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/accruals/concepts`,
        params: query,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: [{ type: 'GlAccounts' as const, id: 'ACCRUALS' }],
    }),
    getAccrualSchedules: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/accruals`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'GlAccounts' as const, id: 'ACCRUALS' }],
    }),
    getAccrualSchedule: builder.query<Record<string, unknown>, string>({
      query: (id) => `${API_ENDPOINTS.accounting}/accruals/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    createAccrualSchedule: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/accruals`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'GlAccounts' as const, id: 'ACCRUALS' }],
    }),
    previewAccrual: builder.query<
      Record<string, unknown>,
      { id: string; from: string; to: string }
    >({
      query: ({ id, from, to }) => ({
        url: `${API_ENDPOINTS.accounting}/accruals/${encodeURIComponent(id)}/preview`,
        params: { from, to },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    recognizeAccrual: builder.mutation<
      Record<string, unknown>,
      { id: string; body: { from: string; to: string; post?: boolean } }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/accruals/${encodeURIComponent(id)}/recognize`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'GlAccounts' as const, id: 'ACCRUALS' }, journalsTag],
    }),
    getCloseRuns: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/close-runs`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [periodsTag],
    }),
    getCloseRun: builder.query<Record<string, unknown>, string>({
      query: (id) => `${API_ENDPOINTS.accounting}/close-runs/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    startCloseRun: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/close-runs`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [periodsTag],
    }),
    closeRunAction: builder.mutation<
      Record<string, unknown>,
      { id: string; action: string; body?: Record<string, unknown> }
    >({
      query: ({ id, action, body }) => ({
        url: `${API_ENDPOINTS.accounting}/close-runs/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [periodsTag],
    }),
    getFixedAssets: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/assets`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'GlAccounts' as const, id: 'ASSETS' }],
    }),
    getFixedAsset: builder.query<Record<string, unknown>, string>({
      query: (id) => `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: (_r, _e, id) => [{ type: 'GlAccounts' as const, id: `ASSET-${id}` }],
    }),
    createFixedAsset: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.accounting}/assets`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'GlAccounts' as const, id: 'ASSETS' }],
    }),
    capitalizeFixedAsset: builder.mutation<Record<string, unknown>, { id: string; body?: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/capitalize`,
        method: 'POST',
        body: body ?? {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
        journalsTag,
      ],
    }),
    previewDepreciation: builder.query<Record<string, unknown>, { id: string; asOf?: string }>({
      query: ({ id, asOf }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/depreciation/preview`,
        params: asOf ? { asOf } : {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: (_r, _e, arg) => [{ type: 'GlAccounts' as const, id: `ASSET-PREVIEW-${arg.id}` }],
    }),
    runDepreciation: builder.mutation<Record<string, unknown>, { id: string; body?: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/depreciation/run`,
        method: 'POST',
        body: body ?? {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
        { type: 'GlAccounts' as const, id: `ASSET-PREVIEW-${arg.id}` },
        journalsTag,
      ],
    }),
    disposeFixedAsset: builder.mutation<Record<string, unknown>, { id: string; body?: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/dispose`,
        method: 'POST',
        body: body ?? {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
        journalsTag,
      ],
    }),
    transferFixedAsset: builder.mutation<Record<string, unknown>, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/transfer`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
      ],
    }),
    revalueFixedAsset: builder.mutation<Record<string, unknown>, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/revalue`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
        journalsTag,
      ],
    }),
    impairFixedAsset: builder.mutation<Record<string, unknown>, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/assets/${encodeURIComponent(id)}/impair`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'ASSETS' },
        { type: 'GlAccounts' as const, id: `ASSET-${arg.id}` },
        journalsTag,
      ],
    }),
    getFinanceAgreement: builder.query<Record<string, unknown>, string>({
      query: (id) => `${API_ENDPOINTS.accounting}/financing/agreements/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: (_r, _e, id) => [{ type: 'GlAccounts' as const, id: `FINANCING-${id}` }],
    }),
    getFinanceAgreements: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/financing/agreements`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'GlAccounts' as const, id: 'FINANCING' }],
    }),
    activateFinanceAgreement: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.accounting}/financing/agreements/${encodeURIComponent(id)}/activate`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, id) => [
        { type: 'GlAccounts' as const, id: 'FINANCING' },
        { type: 'GlAccounts' as const, id: `FINANCING-${id}` },
        journalsTag,
      ],
    }),
    createFinanceAgreement: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.accounting}/financing/agreements`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'GlAccounts' as const, id: 'FINANCING' }],
    }),
    previewFinancePayment: builder.query<
      Record<string, unknown>,
      { id: string; paymentAmount: string; paymentDate?: string; kind?: string }
    >({
      query: ({ id, paymentAmount, paymentDate, kind }) => ({
        url: `${API_ENDPOINTS.accounting}/financing/agreements/${encodeURIComponent(id)}/payments/preview`,
        params: { paymentAmount, ...(paymentDate ? { paymentDate } : {}), ...(kind ? { kind } : {}) },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    recordFinancePayment: builder.mutation<
      Record<string, unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/financing/agreements/${encodeURIComponent(id)}/payments`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: (_r, _e, arg) => [
        { type: 'GlAccounts' as const, id: 'FINANCING' },
        { type: 'GlAccounts' as const, id: `FINANCING-${arg.id}` },
        journalsTag,
      ],
    }),
    getInvestorInterests: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/financing/investors`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'GlAccounts' as const, id: 'INVESTORS' }],
    }),
    createInvestorInterest: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.accounting}/financing/investors`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'GlAccounts' as const, id: 'INVESTORS' }],
    }),
    createOpeningBalance: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.accounting}/opening-balances`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [journalsTag],
    }),
    getRecurringJournals: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.accounting}/recurring-journals`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'RecurringJournals' as const, id: 'LIST' }],
    }),
    createRecurringJournal: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.accounting}/recurring-journals`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'RecurringJournals' as const, id: 'LIST' }],
    }),
    runRecurringJournal: builder.mutation<
      Record<string, unknown>,
      { id: string; body?: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.accounting}/recurring-journals/${encodeURIComponent(id)}/run`,
        method: 'POST',
        body: body ?? {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'RecurringJournals' as const, id: 'LIST' }, journalsTag],
    }),
    setRecurringJournalStatus: builder.mutation<
      Record<string, unknown>,
      { id: string; status: string }
    >({
      query: ({ id, status }) => ({
        url: `${API_ENDPOINTS.accounting}/recurring-journals/${encodeURIComponent(id)}/status`,
        method: 'POST',
        body: { status },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'RecurringJournals' as const, id: 'LIST' }],
    }),
  }),
})

export const {
  useGetAccountingOverviewQuery,
  useGetAccountingReconciliationQuery,
  useGetAccountingArchitectureQuery,
  useRunAccountingArchitectureActionMutation,
  useGetAccountsQuery,
  useGetChartOfAccountsQuery,
  useGetAccountMappingsQuery,
  useRunChartOfAccountsActionMutation,
  useGetAccountTreeQuery,
  useCreateAccountMutation,
  useSeedChartMutation,
  useGetJournalsQuery,
  useGetJournalQuery,
  useCreateJournalMutation,
  useJournalActionMutation,
  useGetFiscalYearsQuery,
  useGetFiscalPeriodsQuery,
  useCreateFiscalYearMutation,
  useCreateFiscalPeriodMutation,
  usePeriodActionMutation,
  useGetTrialBalanceQuery,
  useGetLedgerQuery,
  useGetJournalApprovalsQuery,
  useGetRevenueConceptsQuery,
  useGetAccrualSchedulesQuery,
  useGetAccrualScheduleQuery,
  useCreateAccrualScheduleMutation,
  useLazyPreviewAccrualQuery,
  useRecognizeAccrualMutation,
  useGetCloseRunsQuery,
  useGetCloseRunQuery,
  useStartCloseRunMutation,
  useCloseRunActionMutation,
  useGetFixedAssetsQuery,
  useGetFixedAssetQuery,
  useCreateFixedAssetMutation,
  useCapitalizeFixedAssetMutation,
  useLazyPreviewDepreciationQuery,
  useRunDepreciationMutation,
  useDisposeFixedAssetMutation,
  useTransferFixedAssetMutation,
  useRevalueFixedAssetMutation,
  useImpairFixedAssetMutation,
  useGetFinanceAgreementsQuery,
  useGetFinanceAgreementQuery,
  useCreateFinanceAgreementMutation,
  useActivateFinanceAgreementMutation,
  useLazyPreviewFinancePaymentQuery,
  useRecordFinancePaymentMutation,
  useGetInvestorInterestsQuery,
  useCreateInvestorInterestMutation,
  useCreateOpeningBalanceMutation,
  useGetRecurringJournalsQuery,
  useCreateRecurringJournalMutation,
  useRunRecurringJournalMutation,
  useSetRecurringJournalStatusMutation,
} = accountingApi
