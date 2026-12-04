import { API_ENDPOINTS } from '@/config/constants'
import {
  addonResponseSchema,
  type Addon,
  type AddonCreateBody,
  type AddonListQuery,
  type AddonUpdateBody,
} from '@/features/addons/schemas/addon.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const LOAD_ERROR = 'addons.loadError'

export const addonsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAddons: builder.query<Paginated<Addon>, AddonListQuery>({
      query: ({ showOnContract, ...query }) => ({
        url: API_ENDPOINTS.addons,
        params: buildListParams({
          ...query,
          showOnContract:
            showOnContract === undefined ? undefined : showOnContract ? 'true' : 'false',
        }),
      }),
      transformResponse: (response: unknown) => parsePage(addonResponseSchema, response, LOAD_ERROR),
      providesTags: (result) =>
        result
          ? [
              ...result.items.map((item) => ({ type: 'Addon' as const, id: item.id })),
              { type: 'Addons' as const, id: 'LIST' },
            ]
          : [{ type: 'Addons' as const, id: 'LIST' }],
    }),
    createAddon: builder.mutation<Addon, AddonCreateBody>({
      query: (body) => ({
        url: API_ENDPOINTS.addons,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(addonResponseSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error) => (error ? [] : [{ type: 'Addons', id: 'LIST' }]),
    }),
    updateAddon: builder.mutation<Addon, { id: string; body: AddonUpdateBody }>({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.addons}/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(addonResponseSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error, argument) =>
        error
          ? []
          : [
              { type: 'Addon', id: argument.id },
              { type: 'Addons', id: 'LIST' },
            ],
    }),
  }),
})

export const {
  useGetAddonsQuery,
  useCreateAddonMutation,
  useUpdateAddonMutation,
} = addonsApi
