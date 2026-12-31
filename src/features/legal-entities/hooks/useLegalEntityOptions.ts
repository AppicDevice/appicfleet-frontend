import { PERMISSIONS } from '@/app/router/access'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useGetLegalEntitiesQuery } from '@/features/legal-entities/api/legalEntitiesApi'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'

/**
 * Legal entities for selectors and name lookups. Skipped without `legal_entities.view`
 * (or when a platform operator has not selected a working organization).
 */
export function useLegalEntityOptions({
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
    can(PERMISSIONS.legalEntitiesView) &&
    !(scope.required && !resolvedOrganizationId)

  const query = useGetLegalEntitiesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: resolvedOrganizationId,
    },
    { skip: !allowed },
  )

  const items = query.data?.items ?? []

  return {
    allowed,
    isLoading: query.isLoading,
    options: items.map((entity) => ({ value: entity.id, label: entity.displayName })),
    nameById: new Map(items.map((entity) => [entity.id, entity.displayName])),
    timezoneById: new Map(items.map((entity) => [entity.id, entity.timezone])),
  }
}
