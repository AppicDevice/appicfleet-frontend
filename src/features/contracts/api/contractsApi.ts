import { z } from 'zod'
import { appConfig } from '@/config/app.config'
import { API_ENDPOINTS } from '@/config/constants'
import { financialPostHeaders } from '@/features/finance/utils/financialIdempotency'
import {
  contractClosureBundleSchema,
  contractDamageSchema,
  contractDetailSchema,
  contractDocumentSchema,
  contractSchema,
  type ContractDamage,
  contractSettlementSchema,
  contractStatsSchema,
  quoteSchema,
  type Contract,
  type ContractClosureBundle,
  type ContractDetail,
  type ContractListQuery,
  type ContractSettlement,
  type ContractStats,
  type ContractStatsQuery,
  type ContractWriteBody,
} from '@/features/contracts/schemas/contract.schema'
import {
  contractAiAssistantCreatedSchema,
  contractAiAssistantStatusSchema,
  contractAiAssistantTurnResultSchema,
  type ContractAiAssistantDraft,
  type ContractAiAssistantStatus,
  type ContractAiAssistantTurnResult,
} from '@/features/contracts/schemas/contractAiAssistant.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const LOAD_ERROR = 'contracts.loadError'
const listTag = { type: 'Contracts' as const, id: 'LIST' }
const customerListTag = { type: 'Customers' as const, id: 'LIST' }
const invoiceListTag = { type: 'Invoices' as const, id: 'LIST' }
const detailTag = (id: string) => ({ type: 'Contract' as const, id })

function url(id: string, path = ''): string {
  return `${API_ENDPOINTS.contracts}/${encodeURIComponent(id)}${path}`
}

const invalidates = (id: string) => [detailTag(id), listTag, invoiceListTag]

async function writeConfirmedContractDetail(
  id: string,
  queryFulfilled: Promise<{ data: ContractDetail }>,
  dispatch: (action: unknown) => unknown,
) {
  try {
    const { data } = await queryFulfilled
    dispatch(contractsApi.util.updateQueryData('getContract', id, () => data))
  } catch {
    // Leave the previous cache in place when the backend rejects the update.
  }
}

export const contractsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getContracts: builder.query<Paginated<Contract>, ContractListQuery>({
      query: (query) => ({ url: API_ENDPOINTS.contracts, params: buildListParams(query) }),
      transformResponse: (response: unknown) => parsePage(contractSchema, response, LOAD_ERROR),
      providesTags: (result) => (result ? [...result.items.map((item) => detailTag(item.id)), listTag] : [listTag]),
    }),
    getContractStats: builder.query<ContractStats, ContractStatsQuery | void>({
      query: (query) => ({
        url: `${API_ENDPOINTS.contracts}/stats`,
        params: query
          ? Object.fromEntries(
              Object.entries(query).filter(([, value]) => value !== undefined && value !== ''),
            )
          : undefined,
      }),
      transformResponse: (response: unknown) =>
        parseResource(contractStatsSchema, response, LOAD_ERROR),
      providesTags: [listTag],
    }),
    getContract: builder.query<ContractDetail, string>({
      query: (id) => url(id),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      providesTags: (_result, _error, id) => [detailTag(id)],
    }),
    getContractQuote: builder.query<
      { currency: string; unitAmount: string; quantityDays: number; totalAmount: string; rateType: string; kind: string } | null,
      {
        vehicleId: string
        startsAt: string
        endsAt: string
        organizationId?: string
        rentalPeriod?: string
      }
    >({
      query: (params) => ({
        url: `${API_ENDPOINTS.contracts}/quote`,
        params: Object.fromEntries(
          Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
        ),
      }),
      transformResponse: (response: unknown) => parseResource(quoteSchema, response, LOAD_ERROR),
    }),
    createContract: builder.mutation<ContractDetail, ContractWriteBody>({
      query: (body) => ({
        url: API_ENDPOINTS.contracts,
        method: 'POST',
        body,
        timeout: appConfig.contractCreateTimeoutMs,
      }),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error, body) => {
        if (error) return []
        const touchesCustomers =
          Boolean(body.newCustomer) || body.details?.addDriver === true
        return touchesCustomers
          ? [listTag, customerListTag, invoiceListTag]
          : [listTag, invoiceListTag]
      },
    }),
    abortContractCreate: builder.mutation<
      { aborted: boolean },
      { organizationId?: string; createKey?: string; contractId?: string }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/create-abort`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(z.object({ aborted: z.boolean() }), response, LOAD_ERROR),
      invalidatesTags: [
        listTag,
        customerListTag,
        invoiceListTag,
        { type: 'Vehicles', id: 'LIST' },
        { type: 'Vehicles', id: 'STATS' },
        { type: 'Vehicles', id: 'CALENDAR' },
        { type: 'Journals', id: 'LIST' },
      ],
    }),
    updateContract: builder.mutation<ContractDetail, { id: string; body: Partial<ContractWriteBody> }>({
      query: ({ id, body }) => ({ url: url(id), method: 'PATCH', body }),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, _error, { id, body }) => {
        const touchesCustomers =
          Boolean(body.newCustomer) || body.details?.addDriver === true
        return touchesCustomers
          ? [...invalidates(id), customerListTag]
          : invalidates(id)
      },
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        await writeConfirmedContractDetail(id, queryFulfilled, dispatch)
      },
    }),
    convertBookingToContract: builder.mutation<ContractDetail, string>({
      query: (bookingId) => ({
        url: `${API_ENDPOINTS.contracts}/from-booking/${encodeURIComponent(bookingId)}`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      invalidatesTags: [listTag, invoiceListTag, 'Bookings', 'Booking'],
    }),
    deleteContract: builder.mutation<unknown, string>({
      query: (id) => ({ url: url(id), method: 'DELETE' }),
      invalidatesTags: (_result, error, id) =>
        error
          ? []
          : [
              detailTag(id),
              listTag,
              invoiceListTag,
              { type: 'Vehicles', id: 'LIST' },
              { type: 'Vehicles', id: 'STATS' },
            ],
    }),
    restoreContract: builder.mutation<ContractDetail, string>({
      query: (id) => ({ url: url(id, '/restore'), method: 'POST' }),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error, id) => (error ? [] : invalidates(id)),
    }),
    contractAction: builder.mutation<ContractDetail, { id: string; action: string; body?: unknown }>({
      query: ({ id, action, body }) => ({
        url: url(id, action),
        method: 'POST',
        body,
        headers:
          action === '/extend'
            ? financialPostHeaders('contract.extend', id)
            : action === '/replace-vehicle'
              ? financialPostHeaders('contract.replace', id)
              : undefined,
        ...(action === '/extend' ||
        action === '/replace-vehicle' ||
        action === '/amend-pricing' ||
        action === '/restore-original-vehicle'
          ? { timeout: appConfig.contractAmendmentTimeoutMs }
          : {}),
      }),
      transformResponse: (response: unknown) => parseResource(contractDetailSchema, response, LOAD_ERROR),
      invalidatesTags: (result, _error, { id, action }) => {
        const tags: Array<
          | { type: 'Contract' | 'Contracts' | 'Invoices' | 'Vehicle' | 'Vehicles' | 'Bookings' | 'Booking'; id: string }
          | 'Bookings'
          | 'Booking'
        > = [...invalidates(id)]
        if (
          action === '/return' ||
          action === '/complete' ||
          action === '/replace' ||
          action === '/replace-vehicle' ||
          action === '/restore-original-vehicle'
        ) {
          tags.push({ type: 'Vehicles', id: 'LIST' }, { type: 'Vehicles', id: 'STATS' })
          const vehicleId = result?.currentVehicleId
          if (vehicleId) {
            tags.push({ type: 'Vehicle', id: vehicleId })
            tags.push({ type: 'Vehicle', id: `${vehicleId}:inspections` })
            tags.push({ type: 'Vehicle', id: `${vehicleId}:360` })
          }
        }
        if (action === '/extend') {
          // Assignment + contract window moved; refresh fleet calendar and linked booking.
          tags.push(
            { type: 'Vehicles', id: 'LIST' },
            { type: 'Vehicles', id: 'STATS' },
            { type: 'Vehicles', id: 'CALENDAR' },
            { type: 'Bookings', id: 'LIST' },
            { type: 'Bookings', id: 'CALENDAR' },
            'Bookings',
            'Booking',
          )
          const vehicleId = result?.currentVehicleId
          if (vehicleId) tags.push({ type: 'Vehicle', id: vehicleId })
          const bookingId = result?.bookingId
          if (bookingId) tags.push({ type: 'Booking', id: bookingId })
        }
        return tags
      },
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        await writeConfirmedContractDetail(id, queryFulfilled, dispatch)
      },
    }),
    previewContractDocumentOcr: builder.mutation<
      {
        detectedType: string
        typeConfidence: number
        fields: { key: string; value: string; confidence: number }[]
        warning?: string
        imageWidth?: number
      },
      {
        documentTypeHint: string
        front: { filename: string; mimeType: string; contentBase64: string }
        back?: { filename: string; mimeType: string; contentBase64: string }
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/document-ocr`,
        method: 'POST',
        body,
        timeout: appConfig.ocrTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(
          z.object({
            detectedType: z.string(),
            typeConfidence: z.number(),
            fields: z.array(
              z.object({
                key: z.string(),
                value: z.string(),
                confidence: z.number(),
              }),
            ),
            warning: z.string().optional(),
            imageWidth: z.number().optional(),
          }),
          response,
          LOAD_ERROR,
        ),
    }),
    previewMulkiyaOcr: builder.mutation<
      {
        documentType: string
        typeConfidence: number
        fields: { key: string; value: string; confidence: number }[]
        warning?: string
        rawTextPreview?: string
      },
      {
        front: { filename: string; mimeType: string; contentBase64: string }
        back?: { filename: string; mimeType: string; contentBase64: string }
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/mulkiya-ocr`,
        method: 'POST',
        body,
        timeout: appConfig.ocrTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(
          z.object({
            documentType: z.string(),
            typeConfidence: z.number(),
            fields: z.array(
              z.object({
                key: z.string(),
                value: z.string(),
                confidence: z.number(),
              }),
            ),
            warning: z.string().optional(),
            rawTextPreview: z.string().optional(),
          }),
          response,
          LOAD_ERROR,
        ),
    }),
    previewVatCertificateOcr: builder.mutation<
      {
        documentType: string
        typeConfidence: number
        fields: { key: string; value: string; confidence: number }[]
        warning?: string
        rawTextPreview?: string
      },
      {
        image: { filename: string; mimeType: string; contentBase64: string }
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/vat-certificate-ocr`,
        method: 'POST',
        body,
        timeout: appConfig.ocrTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(
          z.object({
            documentType: z.string(),
            typeConfidence: z.number(),
            fields: z.array(
              z.object({
                key: z.string(),
                value: z.string(),
                confidence: z.number(),
              }),
            ),
            warning: z.string().optional(),
            rawTextPreview: z.string().optional(),
          }),
          response,
          LOAD_ERROR,
        ),
    }),
    previewTradeLicenseOcr: builder.mutation<
      {
        documentType: string
        typeConfidence: number
        fields: { key: string; value: string; confidence: number }[]
        warning?: string
        rawTextPreview?: string
      },
      {
        image: { filename: string; mimeType: string; contentBase64: string }
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/trade-license-ocr`,
        method: 'POST',
        body,
        timeout: appConfig.ocrTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(
          z.object({
            documentType: z.string(),
            typeConfidence: z.number(),
            fields: z.array(
              z.object({
                key: z.string(),
                value: z.string(),
                confidence: z.number(),
              }),
            ),
            warning: z.string().optional(),
            rawTextPreview: z.string().optional(),
          }),
          response,
          LOAD_ERROR,
        ),
    }),
    uploadContractDocument: builder.mutation<
      ContractDocument,
      {
        id: string
        body: {
          documentType: string
          filename: string
          mimeType: string
          contentBase64: string
        }
      }
    >({
      query: ({ id, body }) => ({
        url: url(id, '/documents'),
        method: 'POST',
        body,
        timeout: appConfig.contractCreateTimeoutMs,
      }),
      transformResponse: (response: unknown) => parseResource(contractDocumentSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, _error, { id }) => invalidates(id),
    }),
    getContractDocumentContent: builder.query<Blob, { id: string; documentId: string }>({
      query: ({ id, documentId }) => ({
        url: url(id, `/documents/${encodeURIComponent(documentId)}/content`),
        responseHandler: async (response) => {
          if (!response.ok) throw new Error(`Contract document request failed (${response.status})`)
          return response.blob()
        },
      }),
    }),
    deleteContractDocument: builder.mutation<{ id: string }, { id: string; documentId: string }>({
      query: ({ id, documentId }) => ({
        url: url(id, `/documents/${encodeURIComponent(documentId)}`),
        method: 'DELETE',
      }),
      transformResponse: (response: unknown) =>
        parseResource(z.object({ id: z.string() }), response, LOAD_ERROR),
      invalidatesTags: (_result, _error, { id }) => invalidates(id),
    }),
    createContractDamage: builder.mutation<
      ContractDamage,
      {
        id: string
        body: {
          direction: string
          partType: string
          description: string
          filename: string
          mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
          contentBase64: string
        }
      }
    >({
      query: ({ id, body }) => ({ url: url(id, '/damages'), method: 'POST', body }),
      transformResponse: (response: unknown) => parseResource(contractDamageSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, _error, { id }) => invalidates(id),
    }),
    getContractDamageContent: builder.query<Blob, { id: string; damageId: string }>({
      query: ({ id, damageId }) => ({
        url: url(id, `/damages/${encodeURIComponent(damageId)}/content`),
        responseHandler: async (response) => {
          if (!response.ok) throw new Error(`Contract damage request failed (${response.status})`)
          return response.blob()
        },
      }),
    }),
    getAgreementHistoryContent: builder.query<Blob, { id: string; historyId: string }>({
      query: ({ id, historyId }) => ({
        url: url(id, `/agreement-history/${encodeURIComponent(historyId)}/content`),
        responseHandler: async (response) => {
          if (!response.ok) throw new Error(`Agreement history request failed (${response.status})`)
          return response.blob()
        },
      }),
    }),
    getContractClosure: builder.query<ContractClosureBundle, string>({
      query: (id) => url(id, '/closure'),
      transformResponse: (response: unknown) =>
        parseResource(contractClosureBundleSchema, response, LOAD_ERROR),
      providesTags: (_result, _error, id) => [detailTag(id)],
    }),
    issueFinalStatement: builder.mutation<ContractSettlement, string>({
      query: (id) => ({
        url: url(id, '/final-statement'),
        method: 'POST',
        headers: financialPostHeaders('contract.close', id),
      }),
      transformResponse: (response: unknown) =>
        parseResource(contractSettlementSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, _error, id) => invalidates(id),
    }),
    getContractAiAssistantStatus: builder.query<ContractAiAssistantStatus, void>({
      query: () => `${API_ENDPOINTS.contracts}/ai-assistant/status`,
      transformResponse: (response: unknown) => {
        const parsed = parseResource(contractAiAssistantStatusSchema, response, LOAD_ERROR)
        return {
          configured: Boolean(parsed.configured),
          model: parsed.model ?? null,
        }
      },
      keepUnusedDataFor: 300,
    }),
    contractAiAssistantTurn: builder.mutation<
      ContractAiAssistantTurnResult,
      {
        organizationId?: string
        locale?: 'en' | 'ar'
        timezone?: string
        messages: Array<{ role: 'user' | 'assistant'; content: string }>
        draft?: ContractAiAssistantDraft
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/ai-assistant/turn`,
        method: 'POST',
        body,
        timeout: appConfig.assistantTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(contractAiAssistantTurnResultSchema, response, LOAD_ERROR),
    }),
    contractAiAssistantCreate: builder.mutation<
      ContractDetail,
      {
        organizationId?: string
        draft: ContractAiAssistantDraft
        signerName?: string
        action?: 'draft' | 'review'
        createKey?: string
      }
    >({
      query: (body) => ({
        url: `${API_ENDPOINTS.contracts}/ai-assistant/create`,
        method: 'POST',
        body,
        timeout: appConfig.contractCreateTimeoutMs,
      }),
      transformResponse: (response: unknown) =>
        parseResource(contractAiAssistantCreatedSchema, response, LOAD_ERROR),
      invalidatesTags: (_result, error) =>
        error ? [] : [listTag, invoiceListTag, customerListTag],
    }),
  }),
})

export const {
  useGetContractsQuery,
  useGetContractStatsQuery,
  useGetContractQuery,
  useGetContractQuoteQuery,
  useCreateContractMutation,
  useAbortContractCreateMutation,
  useUpdateContractMutation,
  useConvertBookingToContractMutation,
  useDeleteContractMutation,
  useRestoreContractMutation,
  useContractActionMutation,
  useGetContractAiAssistantStatusQuery,
  useContractAiAssistantTurnMutation,
  useContractAiAssistantCreateMutation,
  usePreviewContractDocumentOcrMutation,
  usePreviewMulkiyaOcrMutation,
  usePreviewVatCertificateOcrMutation,
  usePreviewTradeLicenseOcrMutation,
  useUploadContractDocumentMutation,
  useLazyGetContractDocumentContentQuery,
  useDeleteContractDocumentMutation,
  useCreateContractDamageMutation,
  useLazyGetContractDamageContentQuery,
  useLazyGetAgreementHistoryContentQuery,
  useGetContractClosureQuery,
  useIssueFinalStatementMutation,
} = contractsApi