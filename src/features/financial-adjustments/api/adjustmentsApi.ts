import { API_ENDPOINTS } from '@/config/constants'
import { financialPostHeaders } from '@/features/finance/utils/financialIdempotency'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource, unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'
import {
  adjustmentDetailSchema,
  adjustmentSchema,
  dashboardSchema,
  eligibleInvoiceSchema,
  eligibleLinesSchema,
  type Adjustment,
  type AdjustmentDashboard,
  type AdjustmentDetail,
  type EligibleInvoice,
  type EligibleLines,
} from '@/features/financial-adjustments/schemas/adjustment.schema'

const listTag = { type: 'FinancialAdjustments' as const, id: 'LIST' }

export type AdjustmentListQuery = {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  adjustmentType?: string
  customerId?: string
  supplierId?: string
}

export const adjustmentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAdjustmentDashboard: builder.query<AdjustmentDashboard, void>({
      query: () => `${API_ENDPOINTS.financialAdjustments}/dashboard`,
      transformResponse: (response: unknown) => parseResource(dashboardSchema, response, 'financialAdjustments.loadError'),
      providesTags: [listTag],
      keepUnusedDataFor: 0,
    }),
    getAdjustments: builder.query<Paginated<Adjustment>, AdjustmentListQuery>({
      query: (query) => ({ url: API_ENDPOINTS.financialAdjustments, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(adjustmentSchema, response, 'financialAdjustments.loadError'),
      providesTags: (result) =>
        result
          ? [...result.items.map((item) => ({ type: 'FinancialAdjustment' as const, id: item.id })), listTag]
          : [listTag],
    }),
    getApprovalQueue: builder.query<Paginated<Adjustment>, AdjustmentListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.financialAdjustments}/approval-queue`,
        params: buildListParams(query),
      }),
      transformResponse: (response: unknown) => parsePage(adjustmentSchema, response, 'financialAdjustments.loadError'),
      providesTags: [listTag],
    }),
    getAdjustment: builder.query<AdjustmentDetail, string>({
      query: (id) => `${API_ENDPOINTS.financialAdjustments}/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) =>
        parseResource(adjustmentDetailSchema, response, 'financialAdjustments.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'FinancialAdjustment', id }],
    }),
    getEligibleInvoices: builder.query<Paginated<EligibleInvoice>, { search?: string; customerId?: string }>({
      query: (query) => ({
        url: `${API_ENDPOINTS.financialAdjustments}/eligible-invoices`,
        params: buildListParams(query),
      }),
      transformResponse: (response: unknown) =>
        parsePage(eligibleInvoiceSchema, response, 'financialAdjustments.loadError'),
      providesTags: [listTag],
    }),
    getAdjustmentReasons: builder.query<Array<{ code: string; name: string; nameAr?: string }>, void>({
      query: () => `${API_ENDPOINTS.financialAdjustments}/reasons`,
      transformResponse: (response: unknown) => {
        const payload = (response as { data?: unknown }).data ?? response
        return Array.isArray(payload) ? (payload as Array<{ code: string; name: string; nameAr?: string }>) : []
      },
    }),
    getAdjustmentPdf: builder.query<Blob, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.financialAdjustments}/${encodeURIComponent(id)}/pdf`,
        responseHandler: async (response) => {
          if (!response.ok) throw new Error(`Adjustment PDF request failed (${response.status})`)
          return response.blob()
        },
      }),
    }),
    getEligibleLines: builder.query<EligibleLines, string>({
      query: (invoiceId) =>
        `${API_ENDPOINTS.financialAdjustments}/invoices/${encodeURIComponent(invoiceId)}/eligible-lines`,
      transformResponse: (response: unknown) =>
        parseResource(eligibleLinesSchema, response, 'financialAdjustments.loadError'),
      providesTags: [listTag],
    }),
    createAdjustment: builder.mutation<AdjustmentDetail, unknown>({
      query: (body) => ({ url: API_ENDPOINTS.financialAdjustments, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(adjustmentDetailSchema, response, 'financialAdjustments.loadError'),
      invalidatesTags: [listTag],
    }),
    adjustmentAction: builder.mutation<AdjustmentDetail, { id: string; action: string; body?: unknown }>({
      query: ({ id, action, body }) => ({
        url: `${API_ENDPOINTS.financialAdjustments}/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body,
        headers: action === 'post' ? financialPostHeaders('financial_adjustment.post', id) : undefined,
      }),
      transformResponse: (response: unknown) => {
        const payload = unwrapEnvelope(response)
        const detail =
          payload && typeof payload === 'object' && 'adjustment' in payload
            ? (payload as { adjustment: unknown }).adjustment
            : payload
        return parseResource(adjustmentDetailSchema, detail, 'financialAdjustments.loadError')
      },
      invalidatesTags: (_r, _e, { id }) => [{ type: 'FinancialAdjustment', id }, listTag],
    }),
  }),
})

export const {
  useGetAdjustmentDashboardQuery,
  useGetAdjustmentsQuery,
  useGetApprovalQueueQuery,
  useGetAdjustmentQuery,
  useGetEligibleInvoicesQuery,
  useGetEligibleLinesQuery,
  useGetAdjustmentReasonsQuery,
  useLazyGetAdjustmentPdfQuery,
  useCreateAdjustmentMutation,
  useAdjustmentActionMutation,
} = adjustmentsApi
