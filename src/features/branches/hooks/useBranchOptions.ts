import { PERMISSIONS } from '@/app/router/access'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetBranchesQuery } from '@/features/branches/api/branchesApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'

/**
 * Branches for selectors and name lookups. Skipped without `branches.view`
 * (or when a platform operator has not selected a working organization).
 */
export function useBranchOptions({
  organizationId,
  enabled = true,
}: {
  organizationId?: string
  enabled?: boolean
} = {}) {
  const { can } = usePermissions()
  const scope = useOrganizationScope()
  const resolvedOrganizationId = organizationId || scope.organizationId || undefined
  const allowed =
    enabled &&
    can(PERMISSIONS.branchesView) &&
    !(scope.required && !resolvedOrganizationId)

  const query = useGetBranchesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: resolvedOrganizationId,
    },
    { skip: !allowed },
  )

  const items = query.data?.items ?? []
  const pending = allowed && !query.isSuccess && !query.isError

  return {
    allowed,
    isLoading: query.isLoading || pending,
    isSuccess: query.isSuccess,
    isError: query.isError,
    items,
    nameById: new Map(items.map((branch) => [branch.id, branch.name])),
    timezoneById: new Map(items.map((branch) => [branch.id, branch.timezone])),
  }
}
