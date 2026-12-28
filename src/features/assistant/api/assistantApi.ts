import { appConfig } from '@/config/app.config'
import { API_ENDPOINTS } from '@/config/constants'
import {
  fleetAssistantStatusSchema,
  fleetAssistantTurnResultSchema,
  type FleetAssistantPendingWrite,
  type FleetAssistantStatus,
  type FleetAssistantTurnResult,
} from '@/features/assistant/schemas/fleetAssistant.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parseResource } from '@/lib/api/envelope'

const LOAD_ERROR = 'assistant.loadError'

export const assistantApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getFleetAssistantStatus: builder.query<FleetAssistantStatus, void>({
      query: () => `${API_ENDPOINTS.assistant}/status`,
      transformResponse: (response: unknown) =>
        parseResource(fleetAssistantStatusSchema, response, LOAD_ERROR),
      keepUnusedDataFor: 300,
    }),
    fleetAssistantChat: builder.mutation<
      FleetAssistantTurnResult,
      {
        organizationId?: string
        locale?: 'en' | 'ar'
        messages: Array<{ role: 'user' | 'assistant'; content: string }>
        confirmWrite?: Pick<FleetAssistantPendingWrite, 'name' | 'arguments'>
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.assistant}/chat`,
        method: 'POST',
        body,
        timeout: appConfig.assistantTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(fleetAssistantTurnResultSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, _error, arg) =>
        arg.confirmWrite
          ? [
              { type: 'Customers', id: 'LIST' },
              { type: 'Vehicles', id: 'LIST' },
            ]
          : [],
    }),
  }),
})

export const { useGetFleetAssistantStatusQuery, useFleetAssistantChatMutation } = assistantApi
