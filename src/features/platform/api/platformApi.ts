import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { unwrapEnvelope } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

type ListQuery = {
  page?: number
  pageSize?: number
  organizationId?: string
  status?: string
  action?: string
  entityType?: string
}

export const platformApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOutboxEvents: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/outbox`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'PlatformOutbox', id: 'LIST' }],
    }),
    enqueueOutboxEvent: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({ url: `${API_ENDPOINTS.platform}/outbox`, method: 'POST', body }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'PlatformOutbox', id: 'LIST' }],
    }),
    completeOutboxEvent: builder.mutation<Record<string, unknown>, { id: string; ok: boolean; error?: string }>({
      query: ({ id, ok, error }) => ({
        url: `${API_ENDPOINTS.platform}/outbox/${encodeURIComponent(id)}/complete`,
        method: 'POST',
        body: { ok, error },
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'PlatformOutbox', id: 'LIST' }],
    }),
    getIntegrationFailures: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/integrations/failures`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'PlatformOutbox', id: 'FAILURES' }],
    }),
    retryIntegrationFailure: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.platform}/integrations/failures/${encodeURIComponent(id)}/retry`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [
        { type: 'PlatformOutbox', id: 'LIST' },
        { type: 'PlatformOutbox', id: 'FAILURES' },
      ],
    }),
    getIntegrationReconciliation: builder.query<{ items: Array<Record<string, string>> }, { organizationId?: string } | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/integrations/reconciliation`,
        params: query ?? {},
      }),
      transformResponse: (response: unknown) =>
        unwrapEnvelope(response) as { items: Array<Record<string, string>> },
    }),
    getModuleRegistry: builder.query<Record<string, unknown>[], void>({
      query: () => `${API_ENDPOINTS.platform}/modules`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>[],
      providesTags: [{ type: 'PlatformModules', id: 'LIST' }],
    }),
    getTenantRegistry: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/tenancy/tenants`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
    }),
    getAuditEvents: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/audit/events`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'AuditEvents', id: 'LIST' }],
    }),
    verifyAuditIntegrity: builder.query<Record<string, unknown>, { organizationId?: string } | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/audit/integrity`,
        params: query ?? {},
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    getSecuritySessions: builder.query<Record<string, unknown>[], void>({
      query: () => `${API_ENDPOINTS.platform}/security/sessions`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>[],
      providesTags: [{ type: 'SecuritySessions', id: 'LIST' }],
    }),
    revokeSecuritySession: builder.mutation<Record<string, unknown>, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.platform}/security/sessions/${encodeURIComponent(id)}/revoke`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'SecuritySessions', id: 'LIST' }],
    }),
    revokeAllSecuritySessions: builder.mutation<Record<string, unknown>, void>({
      query: () => ({
        url: `${API_ENDPOINTS.platform}/security/sessions/revoke-all`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'SecuritySessions', id: 'LIST' }],
    }),
    getSecurityIncidents: builder.query<Paginated<Record<string, unknown>>, ListQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.platform}/security/incidents`,
        params: buildListParams((query ?? {}) as ListQuery),
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Paginated<Record<string, unknown>>,
      providesTags: [{ type: 'SecurityIncidents', id: 'LIST' }],
    }),
    createSecurityIncident: builder.mutation<Record<string, unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: `${API_ENDPOINTS.platform}/security/incidents`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'SecurityIncidents', id: 'LIST' }],
    }),
    getDesignTokens: builder.query<Record<string, unknown>, void>({
      query: () => `${API_ENDPOINTS.platform}/design/tokens`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
    }),
    getThemePreference: builder.query<Record<string, unknown>, void>({
      query: () => `${API_ENDPOINTS.platform}/design/theme`,
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      providesTags: [{ type: 'ThemePreference', id: 'ME' }],
    }),
    saveThemePreference: builder.mutation<Record<string, unknown>, { theme: string; density?: string }>({
      query: (body) => ({
        url: `${API_ENDPOINTS.platform}/design/theme`,
        method: 'PUT',
        body,
      }),
      transformResponse: (response: unknown) => unwrapEnvelope(response) as Record<string, unknown>,
      invalidatesTags: [{ type: 'ThemePreference', id: 'ME' }],
    }),
  }),
})

export const {
  useGetOutboxEventsQuery,
  useEnqueueOutboxEventMutation,
  useCompleteOutboxEventMutation,
  useGetIntegrationFailuresQuery,
  useRetryIntegrationFailureMutation,
  useGetIntegrationReconciliationQuery,
  useGetModuleRegistryQuery,
  useGetTenantRegistryQuery,
  useGetAuditEventsQuery,
  useVerifyAuditIntegrityQuery,
  useLazyVerifyAuditIntegrityQuery,
  useGetSecuritySessionsQuery,
  useRevokeSecuritySessionMutation,
  useRevokeAllSecuritySessionsMutation,
  useGetSecurityIncidentsQuery,
  useCreateSecurityIncidentMutation,
  useGetDesignTokensQuery,
  useGetThemePreferenceQuery,
  useSaveThemePreferenceMutation,
} = platformApi
