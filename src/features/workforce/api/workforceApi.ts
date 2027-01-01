import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { parseListRecord, parseRecord } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'

type ListQuery = {
  page?: number
  pageSize?: number
  status?: string
  employeeId?: string
  fromDate?: string
  toDate?: string
  q?: string
}

const base = API_ENDPOINTS.workforce

export const workforceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWorkforceSummary: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${base}/summary` }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceSummary'],
    }),
    getTodayAttendance: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${base}/attendance/today` }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceAttendance'],
    }),
    getAttendanceList: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/attendance`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceAttendance'],
    }),
    clockIn: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/attendance/clock-in`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceAttendance', 'WorkforceSummary'],
    }),
    clockOut: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/attendance/clock-out`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceAttendance', 'WorkforceSummary'],
    }),
    markAbsent: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/attendance/mark-absent`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceAttendance', 'WorkforceSummary'],
    }),
    getSchedules: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/schedules`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceSchedules'],
    }),
    createSchedule: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/schedules`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceSchedules'],
    }),
    getShifts: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/shifts`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceShifts'],
    }),
    createShift: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/shifts`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceShifts'],
    }),
    getEmployeeSchedules: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/employee-schedules`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceSchedules'],
    }),
    assignSchedule: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/employee-schedules`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceSchedules', 'WorkforceAttendance'],
    }),
    getLeaveRequests: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/leave/requests`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceLeave'],
    }),
    getLeaveBalances: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/leave/balances`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseListRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceLeave'],
    }),
    getLeavePolicies: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/leave/policies`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceLeave'],
    }),
    getLeaveTypes: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/leave/types`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceLeave'],
    }),
    submitLeaveRequest: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/leave/requests`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceLeave', 'WorkforceSummary'],
    }),
    createLeaveType: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/leave/types`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceLeave'],
    }),
    adjustLeaveBalance: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/leave/balances/adjust`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceLeave'],
    }),
    approveLeaveRequest: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/leave/requests/${id}/approve`, method: 'POST', body: {} }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceLeave', 'WorkforceSummary', 'WorkforceAttendance'],
    }),
    rejectLeaveRequest: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/leave/requests/${id}/reject`, method: 'POST', body: {} }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceLeave', 'WorkforceSummary'],
    }),
    getHolidays: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/holidays`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceHolidays'],
    }),
    createHoliday: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/holidays`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceHolidays'],
    }),
    getOvertime: builder.query<Record<string, unknown>, ListQuery>({
      query: (query) => ({
        url: `${base}/overtime`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      providesTags: ['WorkforceOvertime'],
    }),
    createOvertime: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${base}/overtime`, method: 'POST', body }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceOvertime'],
    }),
    approveOvertime: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({ url: `${base}/overtime/${id}/approve`, method: 'POST', body: {} }),
      transformResponse: (response: unknown) => parseRecord(response, 'workforce.loadError'),
      invalidatesTags: ['WorkforceOvertime', 'WorkforceSummary'],
    }),
  }),
})

export const {
  useGetWorkforceSummaryQuery,
  useGetTodayAttendanceQuery,
  useGetAttendanceListQuery,
  useClockInMutation,
  useClockOutMutation,
  useMarkAbsentMutation,
  useGetSchedulesQuery,
  useCreateScheduleMutation,
  useGetShiftsQuery,
  useCreateShiftMutation,
  useGetEmployeeSchedulesQuery,
  useAssignScheduleMutation,
  useGetLeaveRequestsQuery,
  useGetLeaveBalancesQuery,
  useGetLeavePoliciesQuery,
  useGetLeaveTypesQuery,
  useSubmitLeaveRequestMutation,
  useCreateLeaveTypeMutation,
  useAdjustLeaveBalanceMutation,
  useApproveLeaveRequestMutation,
  useRejectLeaveRequestMutation,
  useGetHolidaysQuery,
  useCreateHolidayMutation,
  useGetOvertimeQuery,
  useCreateOvertimeMutation,
  useApproveOvertimeMutation,
} = workforceApi
