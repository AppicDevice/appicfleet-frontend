import { API_ENDPOINTS } from '@/config/constants'
import {
  crmQuoteSchema,
  followupSchema,
  leadDetailSchema,
  leadSchema,
  salesTargetSchema,
  type CrmQuote,
  type Followup,
  type Lead,
  type LeadDetail,
  type LeadListQuery,
  type LeadWriteBody,
  type QuoteWriteBody,
  type SalesTarget,
} from '@/features/crm/schemas/crm.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const LOAD_ERROR = 'crm.loadError'
const listTag = { type: 'CrmLeads' as const, id: 'LIST' }
const detailTag = (id: string) => ({ type: 'CrmLead' as const, id })
const quoteListTag = { type: 'CrmQuotes' as const, id: 'LIST' }

function leadUrl(id: string, path = ''): string {
  return `${API_ENDPOINTS.crm}/leads/${encodeURIComponent(id)}${path}`
}

function quoteUrl(id: string, path = ''): string {
  return `${API_ENDPOINTS.crm}/quotes/${encodeURIComponent(id)}${path}`
}

export const crmApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLeads: builder.query<Paginated<Lead>, LeadListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.crm}/leads`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(leadSchema, response, LOAD_ERROR),
      providesTags: (result) =>
        result ? [...result.items.map((item) => detailTag(item.id)), listTag] : [listTag],
    }),
    getLead: builder.query<LeadDetail, string>({
      query: (id) => leadUrl(id),
      transformResponse: (response: unknown) => parseResource(leadDetailSchema, response, LOAD_ERROR),
      providesTags: (_result, _error, id) => [detailTag(id)],
    }),
    createLead: builder.mutation<LeadDetail, LeadWriteBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.crm}/leads`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(leadDetailSchema, response, LOAD_ERROR),
      invalidatesTags: [listTag],
    }),
    updateLead: builder.mutation<LeadDetail, { id: string; body: Partial<LeadWriteBody> }>({
      query: ({ id, body }) => ({ url: leadUrl(id), method: 'PATCH', body }),
      transformResponse: (response: unknown) => parseResource(leadDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (_r, _e, { id }) => [detailTag(id), listTag],
    }),
    moveLeadStage: builder.mutation<LeadDetail, { id: string; stage: string; lostReason?: string }>({
      query: ({ id, stage, lostReason }) => ({
        url: leadUrl(id, '/stage'),
        method: 'POST',
        body: { stage, lostReason },
      }),
      transformResponse: (response: unknown) => parseResource(leadDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (_r, _e, { id }) => [detailTag(id), listTag],
    }),
    createCrmQuote: builder.mutation<CrmQuote, { leadId: string; body: QuoteWriteBody }>({
      query: ({ leadId, body }) => ({
        url: leadUrl(leadId, '/quotes'),
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseResource(crmQuoteSchema, response, LOAD_ERROR),
      invalidatesTags: (_r, _e, { leadId }) => [detailTag(leadId), quoteListTag],
    }),
    sendCrmQuote: builder.mutation<CrmQuote, string>({
      query: (id) => ({ url: quoteUrl(id, '/send'), method: 'POST' }),
      transformResponse: (response: unknown) => parseResource(crmQuoteSchema, response, LOAD_ERROR),
      invalidatesTags: (result) =>
        result ? [detailTag(result.leadId), quoteListTag, listTag] : [quoteListTag, listTag],
    }),
    acceptCrmQuote: builder.mutation<CrmQuote, string>({
      query: (id) => ({ url: quoteUrl(id, '/accept'), method: 'POST' }),
      transformResponse: (response: unknown) => parseResource(crmQuoteSchema, response, LOAD_ERROR),
      invalidatesTags: (result) =>
        result ? [detailTag(result.leadId), quoteListTag, listTag] : [quoteListTag, listTag],
    }),
    rejectCrmQuote: builder.mutation<CrmQuote, { id: string; reason: string }>({
      query: ({ id, reason }) => ({
        url: quoteUrl(id, '/reject'),
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) => parseResource(crmQuoteSchema, response, LOAD_ERROR),
      invalidatesTags: (result) =>
        result ? [detailTag(result.leadId), quoteListTag, listTag] : [quoteListTag, listTag],
    }),
    createFollowup: builder.mutation<
      Followup,
      { leadId: string; body: { dueAt: string; notes: string; assignedUserId?: string } }
    >({
      query: ({ leadId, body }) => ({
        url: leadUrl(leadId, '/followups'),
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseResource(followupSchema, response, LOAD_ERROR),
      invalidatesTags: (_r, _e, { leadId }) => [detailTag(leadId)],
    }),
    completeFollowup: builder.mutation<Followup, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.crm}/followups/${encodeURIComponent(id)}/complete`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => parseResource(followupSchema, response, LOAD_ERROR),
      invalidatesTags: [listTag],
    }),
    getSalesTargets: builder.query<
      Paginated<SalesTarget>,
      { page?: number; pageSize?: number; periodKey?: string; branchId?: string }
    >({
      query: (query) => ({ url: `${API_ENDPOINTS.crm}/targets`, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(salesTargetSchema, response, LOAD_ERROR),
      providesTags: [{ type: 'CrmTargets', id: 'LIST' }],
    }),
  }),
})

export const {
  useGetLeadsQuery,
  useGetLeadQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useMoveLeadStageMutation,
  useCreateCrmQuoteMutation,
  useSendCrmQuoteMutation,
  useAcceptCrmQuoteMutation,
  useRejectCrmQuoteMutation,
  useCreateFollowupMutation,
  useCompleteFollowupMutation,
  useGetSalesTargetsQuery,
} = crmApi
