import { API_ENDPOINTS } from '@/config/constants'
import {
  bankAccountSchema,
  bankChequeSchema,
  bankStatementDetailSchema,
  bankStatementSchema,
  bankTransferSchema,
  type BankAccount,
  type BankCheque,
  type BankStatement,
  type BankStatementDetail,
  type BankTransfer,
  type BankingListQuery,
  type CreateBankAccountBody,
  type CreateBankChequeBody,
  type CreateBankTransferBody,
  type ImportBankStatementBody,
} from '@/features/banking/schemas/banking.schema'
import { baseApi } from '@/lib/api/baseApi'
import { parsePage, parseResource } from '@/lib/api/envelope'
import { buildListParams } from '@/lib/api/params'
import type { Paginated } from '@/types/pagination'

const accountListTag = { type: 'BankAccounts' as const, id: 'LIST' }
const statementListTag = { type: 'BankStatements' as const, id: 'LIST' }
const transferListTag = { type: 'BankTransfers' as const, id: 'LIST' }
const chequeListTag = { type: 'BankCheques' as const, id: 'LIST' }

export const bankingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getBankAccounts: builder.query<Paginated<BankAccount>, BankingListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.banking}/accounts`, params: buildListParams(query) }),
      transformResponse: (response: unknown) =>
        parsePage(bankAccountSchema, response, 'banking.loadError'),
      providesTags: (result) =>
        result
          ? [...result.items.map((item) => ({ type: 'BankAccount' as const, id: item.id })), accountListTag]
          : [accountListTag],
    }),
    createBankAccount: builder.mutation<BankAccount, CreateBankAccountBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.banking}/accounts`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(bankAccountSchema, response, 'banking.loadError'),
      invalidatesTags: [accountListTag],
    }),
    updateBankAccount: builder.mutation<
      BankAccount,
      { id: string; body: { name?: string; bankName?: string; status?: string } }
    >({
      query: ({ id, body }) => ({
        url: `${API_ENDPOINTS.banking}/accounts/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(bankAccountSchema, response, 'banking.loadError'),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'BankAccount', id }, accountListTag],
    }),
    getBankStatements: builder.query<Paginated<BankStatement>, BankingListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.banking}/statements`, params: buildListParams(query) }),
      transformResponse: (response: unknown) =>
        parsePage(bankStatementSchema, response, 'banking.loadError'),
      providesTags: (result) =>
        result
          ? [...result.items.map((item) => ({ type: 'BankStatement' as const, id: item.id })), statementListTag]
          : [statementListTag],
    }),
    getBankStatement: builder.query<BankStatementDetail, string>({
      query: (id) => `${API_ENDPOINTS.banking}/statements/${encodeURIComponent(id)}`,
      transformResponse: (response: unknown) =>
        parseResource(bankStatementDetailSchema, response, 'banking.loadError'),
      providesTags: (_result, _error, id) => [{ type: 'BankStatement', id }],
    }),
    importBankStatement: builder.mutation<BankStatementDetail, ImportBankStatementBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.banking}/statements`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(bankStatementDetailSchema, response, 'banking.loadError'),
      invalidatesTags: [statementListTag],
    }),
    matchStatementLine: builder.mutation<
      BankStatementDetail,
      { id: string; lineId: string; targetType: string; targetId: string; notes?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `${API_ENDPOINTS.banking}/statements/${encodeURIComponent(id)}/match`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: unknown) =>
        parseResource(bankStatementDetailSchema, response, 'banking.loadError'),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'BankStatement', id },
        statementListTag,
      ],
    }),
    reconcileBankStatement: builder.mutation<BankStatementDetail, string>({
      query: (id) => ({
        url: `${API_ENDPOINTS.banking}/statements/${encodeURIComponent(id)}/reconcile`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) =>
        parseResource(bankStatementDetailSchema, response, 'banking.loadError'),
      invalidatesTags: (_result, _error, id) => [
        { type: 'BankStatement', id },
        statementListTag,
      ],
    }),
    getBankTransfers: builder.query<Paginated<BankTransfer>, BankingListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.banking}/transfers`, params: buildListParams(query) }),
      transformResponse: (response: unknown) =>
        parsePage(bankTransferSchema, response, 'banking.loadError'),
      providesTags: (result) =>
        result
          ? [...result.items.map((item) => ({ type: 'BankTransfer' as const, id: item.id })), transferListTag]
          : [transferListTag],
    }),
    createBankTransfer: builder.mutation<BankTransfer, CreateBankTransferBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.banking}/transfers`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(bankTransferSchema, response, 'banking.loadError'),
      invalidatesTags: [transferListTag, accountListTag],
    }),
    getBankCheques: builder.query<Paginated<BankCheque>, BankingListQuery>({
      query: (query) => ({ url: `${API_ENDPOINTS.banking}/cheques`, params: buildListParams(query) }),
      transformResponse: (response: unknown) =>
        parsePage(bankChequeSchema, response, 'banking.loadError'),
      providesTags: (result) =>
        result
          ? [...result.items.map((item) => ({ type: 'BankCheque' as const, id: item.id })), chequeListTag]
          : [chequeListTag],
    }),
    createBankCheque: builder.mutation<BankCheque, CreateBankChequeBody>({
      query: (body) => ({ url: `${API_ENDPOINTS.banking}/cheques`, method: 'POST', body }),
      transformResponse: (response: unknown) =>
        parseResource(bankChequeSchema, response, 'banking.loadError'),
      invalidatesTags: [chequeListTag],
    }),
    bankChequeAction: builder.mutation<BankCheque, { id: string; action: 'clear' | 'void' }>({
      query: ({ id, action }) => ({
        url: `${API_ENDPOINTS.banking}/cheques/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
      }),
      transformResponse: (response: unknown) =>
        parseResource(bankChequeSchema, response, 'banking.loadError'),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'BankCheque', id }, chequeListTag],
    }),
  }),
})

export const {
  useGetBankAccountsQuery,
  useCreateBankAccountMutation,
  useUpdateBankAccountMutation,
  useGetBankStatementsQuery,
  useGetBankStatementQuery,
  useImportBankStatementMutation,
  useMatchStatementLineMutation,
  useReconcileBankStatementMutation,
  useGetBankTransfersQuery,
  useCreateBankTransferMutation,
  useGetBankChequesQuery,
  useCreateBankChequeMutation,
  useBankChequeActionMutation,
} = bankingApi
