import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'

type ListQuery = {
  page?: number
  pageSize?: number
  status?: string
  employeeId?: string
  payrollPeriodId?: string
}

const base = '/hr-finance'

export const hrFinanceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCommissionPlans: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${base}/commission-plans` }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    createCommissionPlan: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/commission-plans`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    assignCommissionPlan: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/commission-assignments`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    saveCommissionAttribution: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/commission-attributions`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    generateCommissions: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/commissions/generate`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    createManualCommission: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/commissions/manual`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getCommissions: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({ url: `${base}/commissions`, params: buildListParams(query as never) }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    approveCommission: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/commissions/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getRecoveries: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({ url: `${base}/recoveries`, params: buildListParams(query as never) }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    createRecovery: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/recoveries`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    approveRecovery: builder.mutation<Record<string, unknown>, { id: string; body?: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `${base}/recoveries/${id}/approve`, method: 'POST', body: body ?? {} }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    disputeRecovery: builder.mutation<Record<string, unknown>, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `${base}/recoveries/${id}/dispute`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    cancelRecovery: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/recoveries/${id}/cancel`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getEncashments: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({ url: `${base}/encashments`, params: buildListParams(query as never) }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    createEncashment: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/encashments`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    approveEncashment: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/encashments/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getSettlementPreview: builder.query<
      Record<string, unknown>,
      {
        employeeId: string
        payrollAlreadySettled?: boolean
        organizationId?: string
        lastWorkingDate?: string
      }
    >({
      query: (query) => ({
        url: `${base}/settlements/preview`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    getSettlements: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({ url: `${base}/settlements`, params: buildListParams(query as never) }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    createSettlement: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/settlements`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    approveSettlement: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/settlements/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    postSettlement: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/settlements/${id}/post`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getPayrollLocks: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${base}/payroll-locks` }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    lockPayrollInputs: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/payroll-locks`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    getPayrollAdvances: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/advances`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: ['HrFinance'],
    }),
    createPayrollAdvance: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/advances`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    approvePayrollAdvance: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/advances/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    disbursePayrollAdvance: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/advances/${id}/disburse`, method: 'POST', body: {} }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
    repayPayrollAdvance: builder.mutation<Record<string, unknown>, { id: string; amount: string }>({
      query: ({ id, amount }) => ({
        url: `${API_ENDPOINTS.payroll}/advances/${id}/repay`,
        method: 'POST',
        body: { amount },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: ['HrFinance'],
    }),
  }),
})

export const {
  useGetCommissionPlansQuery,
  useCreateCommissionPlanMutation,
  useAssignCommissionPlanMutation,
  useSaveCommissionAttributionMutation,
  useGenerateCommissionsMutation,
  useCreateManualCommissionMutation,
  useGetCommissionsQuery,
  useApproveCommissionMutation,
  useGetRecoveriesQuery,
  useCreateRecoveryMutation,
  useApproveRecoveryMutation,
  useDisputeRecoveryMutation,
  useCancelRecoveryMutation,
  useGetEncashmentsQuery,
  useCreateEncashmentMutation,
  useApproveEncashmentMutation,
  useGetSettlementPreviewQuery,
  useGetSettlementsQuery,
  useCreateSettlementMutation,
  useApproveSettlementMutation,
  usePostSettlementMutation,
  useGetPayrollLocksQuery,
  useLockPayrollInputsMutation,
  useGetPayrollAdvancesQuery,
  useCreatePayrollAdvanceMutation,
  useApprovePayrollAdvanceMutation,
  useDisbursePayrollAdvanceMutation,
  useRepayPayrollAdvanceMutation,
} = hrFinanceApi
