import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

type ListQuery = {
  page?: number
  pageSize?: number
  organizationId?: string
  key?: string
  status?: string
  moduleKey?: string
  granteeUserId?: string
}

export const configurationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getConfigVersions: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.configuration}/configs`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'ConfigVersions', id: 'LIST' }],
    }),
    createConfigVersion: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/configs`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ConfigVersions', id: 'LIST' }],
    }),
    previewConfigVersion: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/configs/preview`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    submitConfigVersion: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.configuration}/configs/${encodeURIComponent(id)}/submit`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ConfigVersions', id: 'LIST' }],
    }),
    approveConfigVersion: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.configuration}/configs/${encodeURIComponent(id)}/approve`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ConfigVersions', id: 'LIST' }],
    }),
    getRoles: builder.query<Record<string, unknown>[], { organizationId?: string } | void>({
      query: (query) => ({ url: API_ENDPOINTS.roles, params: query ?? {} }),
      transformResponse: (response: unknown) => {
        const data = unwrapEnvelope(response) as { items?: Record<string, unknown>[] } | Record<string, unknown>[]
        return Array.isArray(data) ? data : (data.items ?? [])
      },
      providesTags: [{ type: 'Roles', id: 'LIST' }],
    }),
    getPermissionCatalog: builder.query<{ items: Array<{ key: string; group: string; description: string }> }, void>({
      query: () => ({ url: API_ENDPOINTS.permissions }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as { items: Array<{ key: string; group: string; description: string }> },
      providesTags: [{ type: 'Permissions', id: 'LIST' }],
    }),
    createRole: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: API_ENDPOINTS.roles, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'Roles', id: 'LIST' }],
    }),
    assignRolePermissions: builder.mutation<Record<string, unknown>, { id: string; permissionKeys: string[] }>({
      query: ({ id, permissionKeys }) => ({
        url: `${API_ENDPOINTS.roles}/${encodeURIComponent(id)}/permissions`,
        method: 'PUT',
        body: { permissionKeys },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'Roles', id: 'LIST' }],
    }),
    getAccessGrants: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.configuration}/access-grants`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'AccessGrants', id: 'LIST' }],
    }),
    createAccessGrant: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/access-grants`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'AccessGrants', id: 'LIST' }],
    }),
    approveAccessGrant: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.configuration}/access-grants/${encodeURIComponent(id)}/approve`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'AccessGrants', id: 'LIST' }],
    }),
    revokeAccessGrant: builder.mutation<Record<string, unknown>, { id: string; reason: string }>({
      query: ({ id, reason }) => ({
        url: `${API_ENDPOINTS.configuration}/access-grants/${encodeURIComponent(id)}/revoke`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'AccessGrants', id: 'LIST' }],
    }),
    getFormSchemas: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.configuration}/forms`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'FormSchemas', id: 'LIST' }],
    }),
    createFormSchema: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/forms`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'FormSchemas', id: 'LIST' }],
    }),
    activateFormSchema: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.configuration}/forms/${encodeURIComponent(id)}/activate`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'FormSchemas', id: 'LIST' }],
    }),
    getWorkflows: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.configuration}/workflows`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'Workflows', id: 'LIST' }],
    }),
    createWorkflow: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/workflows`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'Workflows', id: 'LIST' }],
    }),
    activateWorkflow: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.configuration}/workflows/${encodeURIComponent(id)}/activate`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'Workflows', id: 'LIST' }],
    }),
    getApprovalInstances: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.configuration}/approvals`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'ApprovalInstances', id: 'LIST' }],
    }),
    startApprovalInstance: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.configuration}/approvals`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ApprovalInstances', id: 'LIST' }],
    }),
    decideApprovalInstance: builder.mutation<
      Record<string, unknown>,
      { id: string; decision: 'approve' | 'reject'; reason?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.configuration}/approvals/${encodeURIComponent(id)}/decide`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ApprovalInstances', id: 'LIST' }],
    }),
  }),
})

export const {
  useGetConfigVersionsQuery,
  useCreateConfigVersionMutation,
  usePreviewConfigVersionMutation,
  useSubmitConfigVersionMutation,
  useApproveConfigVersionMutation,
  useGetRolesQuery,
  useGetPermissionCatalogQuery,
  useCreateRoleMutation,
  useAssignRolePermissionsMutation,
  useGetAccessGrantsQuery,
  useCreateAccessGrantMutation,
  useApproveAccessGrantMutation,
  useRevokeAccessGrantMutation,
  useGetFormSchemasQuery,
  useCreateFormSchemaMutation,
  useActivateFormSchemaMutation,
  useGetWorkflowsQuery,
  useCreateWorkflowMutation,
  useActivateWorkflowMutation,
  useGetApprovalInstancesQuery,
  useStartApprovalInstanceMutation,
  useDecideApprovalInstanceMutation,
} = configurationApi
