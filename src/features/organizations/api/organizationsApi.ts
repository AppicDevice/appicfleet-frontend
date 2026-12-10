import { API_ENDPOINTS } from '@/config/constants'
import {
  organizationResponseSchema,
  type Organization,
  type OrganizationCreateBody,
  type OrganizationListQuery,
  type OrganizationUpdateBody,
} from '@/features/organizations/schemas/organization.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const LOAD_ERROR = 'organizations.loadError'

export const organizationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOrganizations: builder.query<Paginated<Organization>, OrganizationListQuery>({
      query: (query) => ({
        url: API_ENDPOINTS.organizations,
        params: buildListParams(query),
      }),
      transformResponse: (response: unknown) =>
        parsePage(organizationResponseSchema, response, LOAD_ERROR),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((item) => ({ type: 'Organization' as const, id: item.id })),
              { type: 'Organizations' as const, id: 'LIST' },
            ]
          : [{ type: 'Organizations' as const, id: 'LIST' }],
    }),
    getOrganization: builder.query<Organization, string>({
      query: (id) => `${API_ENDPOINTS.organizations}/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) =>
        parseResource(organizationResponseSchema, response, LOAD_ERROR),
      providesTags: (_result, _error, id) => [{ type: 'Organization', id }],
    }),
    getOrganizationPdfImage: builder.query<Blob, { id: string; slot: 'header' | 'footer' }>({
      query: ({ id, slot }) => ({
        url: `${API_ENDPOINTS.organizations}/${encodeURIComponent(id)}/pdf-branding/${slot}`,
        responseHandler: async (response) => {
          if (!response.ok) throw new Error(`Organization branding image request failed (${response.status})`)
          return response.blob()
        },
      }),
      providesTags: (_result, _error, { id, slot }) => [{ type: 'Organization', id: `${id}:pdf-${slot}` }],
    }),
    createOrganization: builder.mutation<Organization, OrganizationCreateBody>({
      query: (body) => ({
        url: API_ENDPOINTS.organizations,
        method: 'POST',
        body: {
          name: body.name.trim(),
          code: body.code.trim(),
          status: body.status,
          pdfBranding: body.pdfBranding,
        },
      }),
      transformResponse: (response: unknown) =>
        parseResource(organizationResponseSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error) => (error ? [] : [{ type: 'Organizations', id: 'LIST' }]),
    }),
    updateOrganization: builder.mutation<
      Organization,
      { id: string; body: OrganizationUpdateBody }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.organizations}/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(organizationResponseSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error, argument) =>
        error
          ? []
          : [
              { type: 'Organization', id: argument.id },
              { type: 'Organization', id: `${argument.id}:pdf-header` },
              { type: 'Organization', id: `${argument.id}:pdf-footer` },
              { type: 'Organizations', id: 'LIST' },
              'Auth',
            ],
    }),
  }),
})

export const {
  useGetOrganizationsQuery,
  useGetOrganizationQuery,
  useGetOrganizationPdfImageQuery,
  useCreateOrganizationMutation,
  useUpdateOrganizationMutation,
} = organizationsApi
