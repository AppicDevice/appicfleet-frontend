import { API_ENDPOINTS } from '@/config/constants'
import {
  integrationCredentialSchema,
  issuedApiKeySchema,
  rtaSnapshotSchema,
  salikSnapshotSchema,
  type IntegrationCredential,
  type IssuedApiKey,
  type RtaSnapshot,
  type SalikSnapshot,
} from '@/features/integrations/schemas/integrations.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const salikTag = { type: 'SalikSnapshots' as const, id: 'LIST' }
const rtaTag = { type: 'RtaSnapshots' as const, id: 'LIST' }
const credentialTag = { type: 'IntegrationCredential' as const, id: 'CURRENT' }

type ListQuery = { page?: number; pageSize?: number; from?: string; to?: string }

export const integrationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSalikSnapshots: builder.query<Paginated<SalikSnapshot>, ListQuery>({
      query: (query) => ({ url: API_ENDPOINTS.salik, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(salikSnapshotSchema, response, 'integrations.loadError'),
      providesTags: [salikTag],
    }),
    getLatestSalik: builder.query<SalikSnapshot, void>({
      query: () => `${API_ENDPOINTS.salik}/latest`,
      transformResponse: (response: unknown) => parseResource(salikSnapshotSchema, response, 'integrations.loadError'),
      providesTags: [salikTag],
    }),
    getRtaSnapshots: builder.query<Paginated<RtaSnapshot>, ListQuery>({
      query: (query) => ({ url: API_ENDPOINTS.rta, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(rtaSnapshotSchema, response, 'integrations.loadError'),
      providesTags: [rtaTag],
    }),
    getLatestRta: builder.query<RtaSnapshot, void>({
      query: () => `${API_ENDPOINTS.rta}/latest`,
      transformResponse: (response: unknown) => parseResource(rtaSnapshotSchema, response, 'integrations.loadError'),
      providesTags: [rtaTag],
    }),
    getIntegrationCredential: builder.query<IntegrationCredential, void>({
      query: () => `${API_ENDPOINTS.integrations}/api-key`,
      transformResponse: (response: unknown) =>
        parseResource(integrationCredentialSchema, response, 'integrations.loadError'),
      providesTags: [credentialTag],
    }),
    issueIntegrationApiKey: builder.mutation<IssuedApiKey, void>({
      query: () => ({ url: `${API_ENDPOINTS.integrations}/api-key`, method: 'POST', body: {} }),
      transformResponse: (response: unknown) => parseResource(issuedApiKeySchema, response, 'integrations.loadError'),
      invalidatesTags: [credentialTag],
    }),
  }),
})

export const {
  useGetSalikSnapshotsQuery,
  useGetLatestSalikQuery,
  useGetRtaSnapshotsQuery,
  useGetLatestRtaQuery,
  useGetIntegrationCredentialQuery,
  useIssueIntegrationApiKeyMutation,
} = integrationsApi
