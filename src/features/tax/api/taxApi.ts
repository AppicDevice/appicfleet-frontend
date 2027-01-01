import { API_ENDPOINTS } from '@/config/constants'
import {
  einvoiceSchema,
  taxCodeSchema,
  taxOverviewSchema,
  taxPeriodSchema,
  taxTransactionSchema,
  type EInvoice,
  type ListQuery,
  type TaxCode,
  type TaxPeriod,
  type TaxTransaction,
} from '@/features/tax/schemas/tax.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource, unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'
import { z } from 'zod'

const codesTag = { type: 'TaxCodes' as const, id: 'LIST' }
const configTag = { type: 'TaxConfiguration' as const, id: 'DETAIL' }
const txTag = { type: 'TaxTransactions' as const, id: 'LIST' }
const periodsTag = { type: 'TaxPeriods' as const, id: 'LIST' }
const einvoicesTag = { type: 'EInvoices' as const, id: 'LIST' }

export const taxApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTaxOverview: builder.query<z.infer<typeof taxOverviewSchema>, { legalEntityId?: string } | void>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/overview`, params: query ?? {} }),
      transformResponse: (response: unknown) => parseResource(taxOverviewSchema, response, 'tax.loadError'),
    }),
    getTaxCodes: builder.query<Paginated<TaxCode>, ListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/codes`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(taxCodeSchema, response, 'tax.loadError'),
      providesTags: [codesTag],
    }),
    seedTaxCodes: builder.mutation<{ created: number; total: number }, { legalEntityId?: string }>({
      query: (body) => ({ url: `${API_ENDPOINTS.tax}/codes/seed`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as { created: number; total: number },
      invalidatesTags: [codesTag, configTag],
    }),
    createTaxCode: builder.mutation<TaxCode, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.tax}/codes`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(taxCodeSchema, response, 'tax.loadError'),
      invalidatesTags: [codesTag],
    }),
    updateTaxCode: builder.mutation<TaxCode, { id: string } & Record<string, unknown>>({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.tax}/codes/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) => parseResource(taxCodeSchema, response, 'tax.loadError'),
      invalidatesTags: [codesTag],
    }),
    getTaxPeriods: builder.query<TaxPeriod[], { legalEntityId?: string } | void>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/periods`, params: query ?? {} }),
      transformResponse: (response: unknown) => z.array(taxPeriodSchema).parse(unwrapEnvelope(response)),
      providesTags: [periodsTag],
    }),
    createTaxPeriod: builder.mutation<TaxPeriod, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.tax}/periods`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(taxPeriodSchema, response, 'tax.loadError'),
      invalidatesTags: [periodsTag],
    }),
    taxPeriodAction: builder.mutation<TaxPeriod, { id: string; action: 'lock' | 'reopen'; reason: string }>({
      query: ({ id, action, reason }) => ({
        url: `${API_ENDPOINTS.tax}/periods/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) => parseResource(taxPeriodSchema, response, 'tax.loadError'),
      invalidatesTags: [periodsTag],
    }),
    getTaxTransactions: builder.query<Paginated<TaxTransaction>, ListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/transactions`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(taxTransactionSchema, response, 'tax.loadError'),
      providesTags: [txTag],
    }),
    getVatReport: builder.query<
      {
        rows: Array<Record<string, string | number>>
        note?: string
        outputVat?: string
        inputVat?: string
        netVat?: string
        netVatPosition?: string
        periodSummary?: Record<string, string | number>
        salesRegister?: Array<Record<string, string | undefined>>
        purchaseRegister?: Array<Record<string, string | undefined>>
        adjustments?: Array<Record<string, string | undefined>>
      },
      { legalEntityId: string; taxPeriodId?: string }
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/reports/vat`, params: query }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as {
        rows: Array<Record<string, string | number>>
        note?: string
        outputVat?: string
        inputVat?: string
        netVat?: string
        netVatPosition?: string
        periodSummary?: Record<string, string | number>
        salesRegister?: Array<Record<string, string | undefined>>
        purchaseRegister?: Array<Record<string, string | undefined>>
        adjustments?: Array<Record<string, string | undefined>>
      },
    }),
    getTaxCodeMismatches: builder.query<
      {
        items: Array<{
          documentType: string
          documentId: string
          documentNumber?: string
          documentDate: string
          lineDescription?: string
          invoiceTaxCode: string
          invoiceTaxRatePercent?: string
          registerTaxCode?: string
          registerTaxRatePercent?: string
          issue: string
        }>
        count: number
        note?: string
        rewritten: boolean
      },
      { legalEntityId: string }
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/reports/code-mismatches`, params: query }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as {
          items: Array<{
            documentType: string
            documentId: string
            documentNumber?: string
            documentDate: string
            lineDescription?: string
            invoiceTaxCode: string
            invoiceTaxRatePercent?: string
            registerTaxCode?: string
            registerTaxRatePercent?: string
            issue: string
          }>
          count: number
          note?: string
          rewritten: boolean
        },
    }),
    getTaxCodeRates: builder.query<
      Array<{ id: string; ratePercent: string; effectiveFrom?: string; effectiveTo?: string }>,
      string
    >({
      query: (taxCodeId) => `${API_ENDPOINTS.tax}/codes/${encodeURIComponent(taxCodeId)}/rates`,
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as Array<{
          id: string
          ratePercent: string
          effectiveFrom?: string
          effectiveTo?: string
        }>,
      providesTags: [codesTag],
    }),
    addTaxRate: builder.mutation<
      { id: string; ratePercent: string },
      { taxCodeId: string; ratePercent: string; effectiveFrom: string }
    >({
      query: ({ taxCodeId, ...body }) => ({
        url: `${API_ENDPOINTS.tax}/codes/${encodeURIComponent(taxCodeId)}/rates`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as { id: string; ratePercent: string },
      invalidatesTags: [codesTag, configTag],
    }),
    getTaxConfiguration: builder.query<Record<string, unknown>, { legalEntityId: string }>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/configuration`, params: query }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: [configTag],
    }),
    updateTaxConfiguration: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.tax}/configuration`, method: 'PUT', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [configTag, codesTag],
    }),
    getApplicableTax: builder.query<
      {
        ready: boolean
        vatApplicable: boolean
        taxCode?: string
        taxRatePercent?: string
        pricingMode?: string
        taxTreatment?: string
        message?: string
      },
      { legalEntityId: string; vatApplicable?: boolean; organizationId?: string; taxCode?: string }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.tax}/applicable`,
        params: {
          legalEntityId: query.legalEntityId,
          vatApplicable: query.vatApplicable ?? true,
          organizationId: query.organizationId,
          taxCode: query.taxCode,
        },
      }),
      transformResponse: (response: unknown) => {
        const data = unwrapEnvelope(response) as {
          ready?: boolean
          vatApplicable?: boolean
          taxCode?: string
          taxRatePercent?: string | number
          pricingMode?: string
          taxTreatment?: string
          message?: string
        }
        return {
          ready: Boolean(data.ready),
          vatApplicable: data.vatApplicable !== false,
          taxCode: data.taxCode,
          taxRatePercent:
            data.taxRatePercent === undefined || data.taxRatePercent === null
              ? undefined
              : String(data.taxRatePercent),
          pricingMode: data.pricingMode,
          taxTreatment: data.taxTreatment,
          message: data.message,
        }
      },
      providesTags: [configTag, codesTag],
    }),
    getEInvoices: builder.query<Paginated<EInvoice>, ListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.tax}/einvoices`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(einvoiceSchema, response, 'tax.loadError'),
      providesTags: [einvoicesTag],
    }),
    getEInvoice: builder.query<EInvoice & { submissions?: unknown[]; history?: unknown[] }, string>({
      query: (id) => `${API_ENDPOINTS.tax}/einvoices/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) => parseResource(einvoiceSchema, response, 'tax.loadError') as EInvoice,
      providesTags: (_r, _e, id) => [{ type: 'EInvoice', id }],
    }),
    generateEInvoice: builder.mutation<EInvoice, { invoiceId: string }>({
      query: (body) => ({ url: `${API_ENDPOINTS.tax}/einvoices/generate`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(einvoiceSchema, response, 'tax.loadError'),
      invalidatesTags: [einvoicesTag],
    }),
    einvoiceAction: builder.mutation<EInvoice, { id: string; action: 'submit' | 'retry' | 'cancel' | 'refresh'; body?: unknown }>({
      query: ({ id, action, body }) => ({
        url: `${API_ENDPOINTS.tax}/einvoices/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseResource(einvoiceSchema, response, 'tax.loadError'),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'EInvoice', id }, einvoicesTag],
    }),
  }),
})

export const {
  useGetTaxOverviewQuery,
  useGetTaxCodesQuery,
  useSeedTaxCodesMutation,
  useCreateTaxCodeMutation,
  useUpdateTaxCodeMutation,
  useGetTaxPeriodsQuery,
  useCreateTaxPeriodMutation,
  useTaxPeriodActionMutation,
  useGetTaxTransactionsQuery,
  useGetVatReportQuery,
  useGetTaxCodeMismatchesQuery,
  useGetTaxConfigurationQuery,
  useUpdateTaxConfigurationMutation,
  useGetApplicableTaxQuery,
  useGetTaxCodeRatesQuery,
  useAddTaxRateMutation,
  useGetEInvoicesQuery,
  useGetEInvoiceQuery,
  useGenerateEInvoiceMutation,
  useEinvoiceActionMutation,
} = taxApi
