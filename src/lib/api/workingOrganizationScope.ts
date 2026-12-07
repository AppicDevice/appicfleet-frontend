import type { FetchArgs } from '@reduxjs/toolkit/query'
import { API_ENDPOINTS } from '@/config/constants'
import { isRecord } from '@/lib/utils/typeGuards'

type AuthSlice = {
  user?: { accessAllOrganizations?: boolean } | null
}

type UiSlice = {
  workingOrganizationId?: string
}

/** Paths that stay platform-wide and must not receive a working-tenant query/body. */
const PLATFORM_PREFIXES = [
  '/auth',
  API_ENDPOINTS.organizations,
  API_ENDPOINTS.permissions,
  API_ENDPOINTS.investor,
] as const

function readUrl(args: string | FetchArgs): string {
  return typeof args === 'string' ? args : args.url
}

function isPlatformPath(url: string): boolean {
  const path = url.split('?')[0] ?? url
  return PLATFORM_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}

function hasOrganizationId(value: unknown): boolean {
  if (!isRecord(value)) return false
  const organizationId = value.organizationId
  return typeof organizationId === 'string' && organizationId.length > 0
}

/**
 * For platform operators, attach the TopBar working organization to API calls that
 * omit `organizationId`. Explicit values always win. Tenant-bound accounts are unchanged.
 */
export function applyWorkingOrganizationScope(
  args: string | FetchArgs,
  state: unknown,
): string | FetchArgs {
  if (!isRecord(state) || !isRecord(state.auth) || !isRecord(state.ui)) return args

  const auth = state.auth as AuthSlice
  const ui = state.ui as UiSlice
  if (!auth.user?.accessAllOrganizations) return args

  const organizationId = ui.workingOrganizationId?.trim()
  if (!organizationId) return args

  const url = readUrl(args)
  if (isPlatformPath(url)) return args

  if (typeof args === 'string') {
    const separator = args.includes('?') ? '&' : '?'
    return `${args}${separator}organizationId=${encodeURIComponent(organizationId)}`
  }

  const next: FetchArgs = { ...args }
  const params = isRecord(next.params) ? { ...next.params } : {}
  if (!hasOrganizationId(params)) {
    params.organizationId = organizationId
    next.params = params
  }

  const body = next.body
  if (body && !(typeof FormData !== 'undefined' && body instanceof FormData) && isRecord(body)) {
    if (!hasOrganizationId(body)) {
      next.body = { ...body, organizationId }
    }
  }

  return next
}
