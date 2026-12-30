import { API_ENDPOINTS } from '@/config/constants'
import { baseApi } from '@/lib/api/baseApi'
import { parseResource } from '@/lib/api/envelope'
import {
  financialOperationSchema,
  type FinancialOperation,
} from '@/features/finance/schemas/financialOperation.schema'

export const financialOperationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    lookupFinancialOperation: builder.query<
      FinancialOperation,
      { operationType: string; sourceId: string }
    >({
      query: ({ operationType, sourceId }) => ({
        url: API_ENDPOINTS.financialOperations,
        params: { operationType, sourceId },
      }),
      transformResponse: (response: unknown) =>
        parseResource(financialOperationSchema, response, 'finance.loadError'),
    }),
    getFinancialOperation: builder.query<FinancialOperation, string>({
      query: (id) => `${API_ENDPOINTS.financialOperations}/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) =>
        parseResource(financialOperationSchema, response, 'finance.loadError'),
    }),
  }),
})

export const { useLazyLookupFinancialOperationQuery, useLazyGetFinancialOperationQuery } =
  financialOperationsApi
