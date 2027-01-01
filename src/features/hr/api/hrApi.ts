import { API_ENDPOINTS } from '@/config/constants'
import { env } from '@/config/env'
import {
  departmentSchema,
  disciplinarySchema,
  documentAccessSchema,
  employeeSchema,
  employeeStatsSchema,
  historyItemSchema,
  type EmployeeDocumentUpload,
  type EmployeeStats,
  hrDocumentSchema,
  salaryRevisionSchema,
  positionSchema,
  type Department,
  type Employee,
  type HrDocument,
  type Position,
} from '@/features/hr/schemas/hr.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parseRecord, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import { isRecord } from '@/lib/utils/typeGuards'
import { z } from 'zod'

const employeeListSchema = z.object({
  items: z.array(employeeSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number().optional(),
})

const departmentListSchema = z.object({
  items: z.array(departmentSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number().optional(),
})

const positionListSchema = z.object({
  items: z.array(positionSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number().optional(),
})

const documentListSchema = z.object({
  items: z.array(hrDocumentSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number().optional(),
})

const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    totalPages: z.number().optional(),
  })

function readAccessToken(state: unknown): string | null {
  if (!isRecord(state) || !isRecord(state.auth)) return null
  return typeof state.auth.accessToken === 'string' ? state.auth.accessToken : null
}

export const hrApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getHrSummary: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: `${API_ENDPOINTS.hr}/summary` }),
      transformResponse: (response: unknown) => parseRecord(response, 'hr.loadError'),
      providesTags: ['HrSummary'],
    }),
    getEmployees: builder.query<
      z.infer<typeof employeeListSchema>,
      {
        page?: number
        pageSize?: number
        search?: string
        status?: string
        organizationId?: string
        branchId?: string
        departmentId?: string
        positionId?: string
        employmentType?: string
        employeeCategory?: string
      }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.hr}/employees`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeListSchema, response, 'hr.loadError'),
      providesTags: ['HrEmployees'],
    }),
    getEmployeeStats: builder.query<
      EmployeeStats,
      { search?: string; branchId?: string; organizationId?: string }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.hr}/employees/stats`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeStatsSchema, response, 'hr.loadError'),
      providesTags: ['HrEmployees'],
    }),
    getEmployee: builder.query<Employee, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.hr}/employees/${id}` }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'HrEmployee', id }],
    }),
    createEmployee: builder.mutation<Employee, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.hr}/employees`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrEmployees', 'HrSummary'],
    }),
    deleteEmployee: builder.mutation<Employee, string>({
      query: (id) => ({ url: `${API_ENDPOINTS.hr}/employees/${encodeURIComponent(id)}`, method: 'DELETE' }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_result, _error, id) => [
        'HrEmployees',
        'HrSummary',
        { type: 'HrEmployee', id },
        'HrDocuments',
      ],
    }),
    updateEmployee: builder.mutation<Employee, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => ['HrEmployees', { type: 'HrEmployee', id: arg.id }, 'HrSummary'],
    }),
    linkEmployeeUser: builder.mutation<Employee, { id: string; userId: string }>({
      query: ({ id, userId }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/link-user`,
        method: 'POST',
        body: { userId },
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => [
        'HrEmployees',
        { type: 'HrEmployee', id: arg.id },
        'HrSummary',
        { type: 'Users', id: 'LIST' },
      ],
    }),
    unlinkEmployeeUser: builder.mutation<Employee, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/unlink-user`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, id) => [
        'HrEmployees',
        { type: 'HrEmployee', id },
        'HrSummary',
        { type: 'Users', id: 'LIST' },
      ],
    }),
    changeEmployeeStatus: builder.mutation<
      Employee,
      { id: string; status: string; reason?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/status`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => ['HrEmployees', { type: 'HrEmployee', id: arg.id }, 'HrSummary'],
    }),
    getEmployeeDocuments: builder.query<
      z.infer<typeof documentListSchema>,
      { employeeId: string; pageSize?: number }
    >({
      query: ({ employeeId, pageSize }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${employeeId}/documents`,
        params: buildListParams({ pageSize }),
      }),
      transformResponse: (response: unknown) =>
        parseResource(documentListSchema, response, 'hr.loadError'),
      providesTags: ['HrDocuments'],
    }),
    uploadEmployeeDocument: builder.mutation<
      HrDocument,
      { employeeId: string; body: EmployeeDocumentUpload }
    >({
      query: ({ employeeId, body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${encodeURIComponent(employeeId)}/documents`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(hrDocumentSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrDocuments'],
    }),
    archiveEmployeeDocument: builder.mutation<
      HrDocument,
      { employeeId: string; documentId: string }
    >({
      query: ({ employeeId, documentId }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(documentId)}/archive`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) =>
        parseResource(hrDocumentSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrDocuments'],
    }),
    previewEmployeeDocument: builder.mutation<
      string,
      { employeeId: string; documentId: string }
    >({
      queryFn: async ({ employeeId, documentId }, api) => {
        const token = readAccessToken(api.getState())
        const url = `${env.apiUrl}${API_ENDPOINTS.hr}/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(documentId)}/download`
        try {
          const response = await fetch(url, {
            credentials: 'include',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          })
          if (!response.ok) {
            return { error: { status: response.status, data: await response.text() } }
          }
          return { data: URL.createObjectURL(await response.blob()) }
        } catch (error) {
          return {
            error: {
              status: 'FETCH_ERROR',
              error: error instanceof Error ? error.message : 'The document preview could not be loaded.',
            },
          }
        }
      },
      invalidatesTags: ['HrDocuments'],
    }),
    getEmployeeHistory: builder.query<z.infer<ReturnType<typeof paginated<typeof historyItemSchema>>>, string>({
      query: (employeeId) => ({ url: `${API_ENDPOINTS.hr}/employees/${employeeId}/history` }),
      transformResponse: (response: unknown) =>
        parseResource(paginated(historyItemSchema), response, 'hr.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'HrEmployee', id }],
    }),
    getSalaryHistory: builder.query<z.infer<ReturnType<typeof paginated<typeof salaryRevisionSchema>>>, string>({
      query: (employeeId) => ({ url: `${API_ENDPOINTS.hr}/employees/${employeeId}/salary-revisions` }),
      transformResponse: (response: unknown) =>
        parseResource(paginated(salaryRevisionSchema), response, 'hr.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'HrEmployee', id }],
    }),
    reviseSalary: builder.mutation<
      Employee,
      { id: string; newSalary: string; newAllowance?: string; effectiveAt: string; reason: string }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/salary-revisions`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => ['HrEmployees', { type: 'HrEmployee', id: arg.id }],
    }),
    promoteEmployee: builder.mutation<
      Employee,
      { id: string; positionId: string; jobTitle?: string; reason?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/promote`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => ['HrEmployees', { type: 'HrEmployee', id: arg.id }],
    }),
    transferEmployee: builder.mutation<
      Employee,
      {
        id: string
        legalEntityId: string
        branchId: string
        departmentId?: string | null
        positionId?: string | null
        reason?: string
      }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${id}/transfer`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(employeeSchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => ['HrEmployees', { type: 'HrEmployee', id: arg.id }],
    }),
    getDisciplinary: builder.query<z.infer<ReturnType<typeof paginated<typeof disciplinarySchema>>>, string>({
      query: (employeeId) => ({ url: `${API_ENDPOINTS.hr}/employees/${employeeId}/disciplinary` }),
      transformResponse: (response: unknown) =>
        parseResource(paginated(disciplinarySchema), response, 'hr.loadError'),
      providesTags: (_r, _e, id) => [{ type: 'HrEmployee', id }],
    }),
    createDisciplinary: builder.mutation<
      z.infer<typeof disciplinarySchema>,
      { employeeId: string; incidentOn: string; category: string; summary: string; actionTaken?: string }
    >({
      query: ({ employeeId, ...body }) => ({
        url: `${API_ENDPOINTS.hr}/employees/${employeeId}/disciplinary`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(disciplinarySchema, response, 'hr.loadError'),
      invalidatesTags: (_r, _e, arg) => [{ type: 'HrEmployee', id: arg.employeeId }],
    }),
    getDocumentAccess: builder.query<
      z.infer<ReturnType<typeof paginated<typeof documentAccessSchema>>>,
      string
    >({
      query: (employeeId) => ({ url: `${API_ENDPOINTS.hr}/employees/${employeeId}/document-access` }),
      transformResponse: (response: unknown) =>
        parseResource(paginated(documentAccessSchema), response, 'hr.loadError'),
      providesTags: ['HrDocuments'],
    }),
    getDocumentExpiry: builder.query<z.infer<typeof documentListSchema>, { days?: number; page?: number }>({
      query: (query) => ({
        url: `${API_ENDPOINTS.hr}/document-expiry`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(documentListSchema, response, 'hr.loadError'),
      providesTags: ['HrDocuments'],
    }),
    getDepartments: builder.query<
      z.infer<typeof departmentListSchema>,
      { page?: number; pageSize?: number; search?: string; status?: string }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.hr}/departments`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(departmentListSchema, response, 'hr.loadError'),
      providesTags: ['HrDepartments'],
    }),
    createDepartment: builder.mutation<
      Department,
      { legalEntityId: string; name: string; code: string; description?: string; branchId?: string }
    >({
      query: (body) => ({ url: `${API_ENDPOINTS.hr}/departments`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(departmentSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrDepartments'],
    }),
    updateDepartment: builder.mutation<Department, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.hr}/departments/${id}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(departmentSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrDepartments'],
    }),
    getPositions: builder.query<
      z.infer<typeof positionListSchema>,
      { page?: number; pageSize?: number; search?: string; departmentId?: string; status?: string }
    >({
      query: (query) => ({
        url: `${API_ENDPOINTS.hr}/positions`,
        params: buildListParams(query as never),
      }),
      transformResponse: (response: unknown) =>
        parseResource(positionListSchema, response, 'hr.loadError'),
      providesTags: ['HrPositions'],
    }),
    createPosition: builder.mutation<
      Position,
      { legalEntityId: string; name: string; code: string; departmentId?: string; description?: string }
    >({
      query: (body) => ({ url: `${API_ENDPOINTS.hr}/positions`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(positionSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrPositions'],
    }),
    updatePosition: builder.mutation<Position, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.hr}/positions/${id}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(positionSchema, response, 'hr.loadError'),
      invalidatesTags: ['HrPositions'],
    }),
  }),
})

export const {
  useGetHrSummaryQuery,
  useGetEmployeesQuery,
  useGetEmployeeQuery,
  useGetEmployeeStatsQuery,
  useCreateEmployeeMutation,
  useDeleteEmployeeMutation,
  useUpdateEmployeeMutation,
  useLinkEmployeeUserMutation,
  useUnlinkEmployeeUserMutation,
  useChangeEmployeeStatusMutation,
  useGetEmployeeDocumentsQuery,
  useUploadEmployeeDocumentMutation,
  useArchiveEmployeeDocumentMutation,
  usePreviewEmployeeDocumentMutation,
  useGetDocumentExpiryQuery,
  useGetEmployeeHistoryQuery,
  useGetSalaryHistoryQuery,
  useReviseSalaryMutation,
  usePromoteEmployeeMutation,
  useTransferEmployeeMutation,
  useGetDisciplinaryQuery,
  useCreateDisciplinaryMutation,
  useGetDocumentAccessQuery,
  useGetDepartmentsQuery,
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
  useGetPositionsQuery,
  useCreatePositionMutation,
  useUpdatePositionMutation,
} = hrApi

export type { HrDocument }
