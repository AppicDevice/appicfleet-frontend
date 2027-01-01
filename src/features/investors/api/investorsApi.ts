import { API_ENDPOINTS } from '@/config/constants'
import { investorSchema, type Investor } from '@/features/investors/schemas/investor.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parseResource, unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import { z } from 'zod'

const listSchema = z.object({
  items: z.array(investorSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number().optional(),
})

export type CreateInvestorBody = {
  organizationId?: string
  displayName: string
  legalName?: string
  contactEmail: string
  phone?: string
  notes?: string
  scope?: {
    legalEntityIds?: string[]
    branchIds?: string[]
    vehicleIds?: string[]
    reportKeys?: string[]
  }
}

export const investorsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getInvestors: builder.query<
      z.infer<typeof listSchema>,
      { page?: number; pageSize?: number; search?: string; status?: string; organizationId?: string }
    >({
      query: (query) => ({
        url: API_ENDPOINTS.investors,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(listSchema, response, 'investors.loadError'),
      providesTags: ['Investors'],
    }),
    getInvestor: builder.query<Investor, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}` }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'Investor', id }],
    }),
    createInvestor: builder.mutation<Investor, CreateInvestorBody>({
      query: (body) => ({ url: API_ENDPOINTS.investors, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: ['Investors'],
    }),
    updateInvestor: builder.mutation<Investor, { id: string; body: Partial<CreateInvestorBody> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: (_r, _e, arg) => ['Investors', { type: 'Investor', id: arg.id }],
    }),
    inviteInvestor: builder.mutation<
      { investorId: string; invitationId: string; expiresAt: string; token: string },
      string
    >({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/invite`, method: 'POST' }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as {
          investorId: string
          invitationId: string
          expiresAt: string
          token: string
        },
      invalidatesTags: (_r, _e, id) => ['Investors', { type: 'Investor', id }],
    }),
    suspendInvestor: builder.mutation<Investor, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/suspend`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: (_r, _e, arg) => ['Investors', { type: 'Investor', id: arg.id }],
    }),
    revokeInvestor: builder.mutation<Investor, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/revoke`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: (_r, _e, arg) => ['Investors', { type: 'Investor', id: arg.id }],
    }),
    activateInvestor: builder.mutation<Investor, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/activate`, method: 'POST' }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: (_r, _e, id) => ['Investors', { type: 'Investor', id }],
    }),
    replaceInvestorAccess: builder.mutation<
      Investor,
      {
        id: string
        body: {
          legalEntityIds?: string[]
          branchIds?: string[]
          vehicleIds?: string[]
          reportKeys?: string[]
          reason?: string
        }
      }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/access`,
        method: 'PUT',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(investorSchema, response, 'investors.loadError'),
      invalidatesTags: (_r, _e, arg) => ['Investors', { type: 'Investor', id: arg.id }],
    }),
    getInvestorActivity: builder.query<{ items: Array<Record<string, unknown>> }, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/activity` }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as { items: Array<Record<string, unknown>> },
      providesTags: (_r, _e, id) => [{ type: 'Investor', id }],
    }),
    getInvestorAgreements: builder.query<{ items: InvestorAgreement[] }, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/agreements` }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as { items: InvestorAgreement[] },
      providesTags: (_r, _e, id) => [{ type: 'Investor', id }],
    }),
    createInvestorAgreement: builder.mutation<InvestorAgreement, { id: string; body: CreateInvestorAgreementBody }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/agreements`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorAgreement,
      invalidatesTags: (_r, _e, arg) => ['Investors', { type: 'Investor', id: arg.id }],
    }),
    closeInvestorAgreement: builder.mutation<InvestorAgreement, { id: string; agreementId: string }>({
      query: ({ id, agreementId }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/agreements/${agreementId}/close`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorAgreement,
      invalidatesTags: (_r, _e, arg) => [{ type: 'Investor', id: arg.id }],
    }),
    getInvestorSettlements: builder.query<{ items: InvestorSettlement[] }, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/settlements` }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as { items: InvestorSettlement[] },
      providesTags: (_r, _e, id) => [{ type: 'Investor', id }],
    }),
    previewInvestorSettlement: builder.mutation<
      InvestorSettlementPreview,
      { id: string; body: { agreementId: string; periodStart: string; periodEnd: string } }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/settlements/preview`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorSettlementPreview,
    }),
    createInvestorSettlement: builder.mutation<
      InvestorSettlement,
      { id: string; body: { agreementId: string; periodStart: string; periodEnd: string } }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/settlements`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorSettlement,
      invalidatesTags: (_r, _e, arg) => [{ type: 'Investor', id: arg.id }],
    }),
    payInvestorSettlement: builder.mutation<
      InvestorSettlement,
      { id: string; settlementId: string; body: { amount: string; useBank?: boolean } }
    >({
      query: ({ id, settlementId, body }) => ({
        url: `${API_ENDPOINTS.investors}/${id}/settlements/${settlementId}/pay`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorSettlement,
      invalidatesTags: (_r, _e, arg) => [{ type: 'Investor', id: arg.id }],
    }),
    getInvestorStatement: builder.query<InvestorStatement, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.investors}/${id}/statement` }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as InvestorStatement,
      providesTags: (_r, _e, id) => [{ type: 'Investor', id }],
    }),
  }),
})

export type InvestorAgreement = {
  id: string
  agreementNumber: string
  investmentAmount: string
  vehicles: Array<{ vehicleId: string; ownershipPercent: string }>
  effectiveFrom: string
  profitShareMethod: string
  profitSharePercent: string
  settlementTerms: string
  status: string
}

export type CreateInvestorAgreementBody = {
  investmentAmount: string
  vehicleIds: string[]
  ownershipPercent: string
  effectiveFrom: string
  profitShareMethod: string
  profitSharePercent: string
  agreedDeductionAmount?: string
  agreedDeductionPercent?: string
  settlementTerms: string
}

export type InvestorSettlement = {
  id: string
  settlementNumber: string
  periodStart: string
  periodEnd: string
  rentalIncome: string
  eligibleExpenses: string
  agreedDeductions: string
  profitShare: string
  previousSettlements: string
  currentPayable: string
  paidAmount: string
  unpaidAmount: string
  paymentStatus: string
}

export type InvestorSettlementPreview = Omit<InvestorSettlement, 'id' | 'settlementNumber' | 'periodStart' | 'periodEnd'> & {
  agreementId: string
}

export type InvestorStatement = {
  agreements: InvestorAgreement[]
  settlements: InvestorSettlement[]
  totals: {
    rentalIncome: string
    eligibleExpenses: string
    agreedDeductions: string
    profitShare: string
    previousSettlements: string
    currentPayable: string
    paidAmount: string
    paymentStatus: string
  }
}

export const {
  useGetInvestorsQuery,
  useGetInvestorQuery,
  useCreateInvestorMutation,
  useUpdateInvestorMutation,
  useInviteInvestorMutation,
  useSuspendInvestorMutation,
  useRevokeInvestorMutation,
  useActivateInvestorMutation,
  useReplaceInvestorAccessMutation,
  useGetInvestorActivityQuery,
  useGetInvestorAgreementsQuery,
  useCreateInvestorAgreementMutation,
  useCloseInvestorAgreementMutation,
  useGetInvestorSettlementsQuery,
  usePreviewInvestorSettlementMutation,
  useCreateInvestorSettlementMutation,
  usePayInvestorSettlementMutation,
  useGetInvestorStatementQuery,
} = investorsApi
