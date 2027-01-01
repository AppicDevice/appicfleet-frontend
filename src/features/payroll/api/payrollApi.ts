import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { parseListRecord, parseRecord } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'

type ListQuery = {
  page?: number
  pageSize?: number
  status?: string
  employeeId?: string
  payrollPeriodId?: string
  payrollRunId?: string
  q?: string
}

export const payrollApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPayrollSummary: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${API_ENDPOINTS.payroll}/summary` }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollSummary'],
    }),
    getPayrollPeriods: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/periods`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollPeriods'],
    }),
    createPayrollPeriod: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/periods`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollPeriods', 'PayrollSummary'],
    }),
    getPayrollRuns: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/runs`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollRuns'],
    }),
    getPayrollRun: builder.query<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/runs/${id}` }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'PayrollRuns', id }],
    }),
    getPayrollRunReview: builder.query<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/runs/${id}/review` }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'PayrollRuns', id }],
    }),
    createPayrollRun: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/runs`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollSummary', 'PayrollPeriods'],
    }),
    calculatePayrollRun: builder.mutation<Record<string, unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `${API_ENDPOINTS.payroll}/runs/${id}/calculate`,
        method: 'POST',
        body: reason ? { reason } : {},
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollSummary'],
    }),
    submitPayrollRun: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/runs/${id}/submit`, method: 'POST' }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollSummary'],
    }),
    hrReviewPayrollRun: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/runs/${id}/hr-review`, method: 'POST' }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollSummary'],
    }),
    approvePayrollRun: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/runs/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollPayslips', 'PayrollSummary'],
    }),
    approveInactivePayrollException: builder.mutation<
      Record<string, unknown>,
      { id: string; employeeId: string; reason: string }
    >({
      query: ({ id, employeeId, reason }) => ({
        url: `${API_ENDPOINTS.payroll}/runs/${id}/inactive-exception`,
        method: 'POST',
        body: { employeeId, reason },
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns'],
    }),
    preparePayrollPayment: builder.mutation<
      Record<string, unknown>,
      { id: string; paymentMethod?: string }
    >({
      query: ({ id, paymentMethod }) => ({
        url: `${API_ENDPOINTS.payroll}/runs/${id}/prepare-payment`,
        method: 'POST',
        body: paymentMethod ? { paymentMethod } : {},
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollPayments', 'PayrollSummary'],
    }),
    payPayrollRun: builder.mutation<Record<string, unknown>, { id: string; paymentMethod?: string }>({
      query: ({ id, paymentMethod }) => ({
        url: `${API_ENDPOINTS.payroll}/runs/${id}/pay`,
        method: 'POST',
        body: paymentMethod ? { paymentMethod } : {},
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollPayments', 'PayrollSummary'],
    }),
    reconcilePayrollRun: builder.mutation<
      Record<string, unknown>,
      { id: string; reconciliationReference: string }
    >({
      query: ({ id, reconciliationReference }) => ({
        url: `${API_ENDPOINTS.payroll}/runs/${id}/reconcile`,
        method: 'POST',
        body: { reconciliationReference },
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollRuns', 'PayrollPayments', 'PayrollSummary'],
    }),
    getPayrollFormula: builder.query<Record<string, unknown>, { organizationId?: string } | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/formulas`,
        params: query ?? {},
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollCompensation'],
    }),
    savePayrollFormula: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/formulas`, method: 'PUT', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    approvePayrollFormulaHr: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.payroll}/formulas/approve-hr`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    approvePayrollFormulaLegal: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.payroll}/formulas/approve-legal`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    approvePayrollFormulaFinance: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.payroll}/formulas/approve-finance`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    approveSalaryComponent: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/components/${id}/approve`, method: 'POST' }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    getSalaryComponents: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/components`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollCompensation'],
    }),
    getCompensationStructures: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/structures`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollCompensation'],
    }),
    getCompensationAssignments: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/assignments`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollCompensation'],
    }),
    createSalaryComponent: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/components`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    assignCompensation: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/assignments`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollCompensation'],
    }),
    getPayrollAdjustments: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/adjustments`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollAdjustments'],
    }),
    createPayrollAdjustment: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.payroll}/adjustments`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollAdjustments'],
    }),
    approvePayrollAdjustment: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.payroll}/adjustments/${id}/approve`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
      invalidatesTags: ['PayrollAdjustments'],
    }),
    getPayslips: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/payslips`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollPayslips'],
    }),
    downloadPayslip: builder.query<Record<string, unknown>, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.payroll}/payslips/${id}/download` }),
      transformResponse: (response: unknown) => parseRecord(response, 'payroll.loadError'),
    }),
    getPayrollPayments: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${API_ENDPOINTS.payroll}/payments`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'payroll.loadError'),
      providesTags: ['PayrollPayments'],
    }),
  }),
})

export const {
  useGetPayrollSummaryQuery,
  useGetPayrollPeriodsQuery,
  useCreatePayrollPeriodMutation,
  useGetPayrollRunsQuery,
  useGetPayrollRunQuery,
  useGetPayrollRunReviewQuery,
  useCreatePayrollRunMutation,
  useCalculatePayrollRunMutation,
  useSubmitPayrollRunMutation,
  useHrReviewPayrollRunMutation,
  useApprovePayrollRunMutation,
  useApproveInactivePayrollExceptionMutation,
  usePreparePayrollPaymentMutation,
  usePayPayrollRunMutation,
  useReconcilePayrollRunMutation,
  useGetPayrollFormulaQuery,
  useSavePayrollFormulaMutation,
  useApprovePayrollFormulaHrMutation,
  useApprovePayrollFormulaLegalMutation,
  useApprovePayrollFormulaFinanceMutation,
  useApproveSalaryComponentMutation,
  useGetSalaryComponentsQuery,
  useGetCompensationStructuresQuery,
  useGetCompensationAssignmentsQuery,
  useCreateSalaryComponentMutation,
  useAssignCompensationMutation,
  useGetPayrollAdjustmentsQuery,
  useCreatePayrollAdjustmentMutation,
  useApprovePayrollAdjustmentMutation,
  useGetPayslipsQuery,
  useLazyDownloadPayslipQuery,
  useGetPayrollPaymentsQuery,
} = payrollApi
