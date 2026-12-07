import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useRoleLabel } from '@/features/auth/hooks/useRoleLabel'
import { userRoles, userStatuses, type UserRole } from '@/features/users/schemas/user.schema'
import { useTranslation } from '@/i18n'

/** Roles a tenant admin may assign (organization admin is platform-provisioned only). */
export const TENANT_ASSIGNABLE_ROLES: readonly UserRole[] = [
  'manager',
  'dispatcher',
  'viewer',
  'user',
]

function assignableRoles(canAssignOrganizationAdmin: boolean): readonly UserRole[] {
  return canAssignOrganizationAdmin ? userRoles : TENANT_ASSIGNABLE_ROLES
}

/** Localized role and status choices for user forms, scoped to what the actor may assign. */
export function useUserOptions(options?: { includeRole?: UserRole }) {
  const { t } = useTranslation()
  const roleLabel = useRoleLabel()
  const { accessAllOrganizations } = usePermissions()
  const canAssignOrganizationAdmin = accessAllOrganizations

  const base = assignableRoles(canAssignOrganizationAdmin)
  const roleValues: UserRole[] =
    options?.includeRole && !base.includes(options.includeRole)
      ? [...base, options.includeRole]
      : [...base]

  return {
    /** Platform operators may assign organization admin; tenants may not. */
    canAssignOrganizationAdmin,
    roleOptions: roleValues.map((role) => ({ value: role, label: roleLabel(role) })),
    statusOptions: userStatuses.map((status) => ({ value: status, label: t(`status.${status}`) })),
  }
}
