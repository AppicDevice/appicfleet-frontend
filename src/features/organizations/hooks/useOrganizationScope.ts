import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import {
  clearWorkingOrganizationId,
  setWorkingOrganizationId,
} from '@/features/ui/slices/uiSlice'

/**
 * Working tenant for platform operators. Organization-bound accounts ignore this —
 * the API already scopes them to their own organization.
 */
export function useOrganizationScope() {
  const dispatch = useAppDispatch()
  const { accessAllOrganizations } = usePermissions()
  const organizations = useOrganizationOptions()
  const workingOrganizationId = useAppSelector((state) => state.ui.workingOrganizationId)

  const selectedIsValid =
    Boolean(workingOrganizationId) &&
    organizations.options.some((option) => option.value === workingOrganizationId)

  useEffect(() => {
    if (!accessAllOrganizations) {
      if (workingOrganizationId) dispatch(clearWorkingOrganizationId())
      return
    }
    if (organizations.isLoading || organizations.options.length === 0) return
    if (selectedIsValid) return
    const preferred = organizations.options[0]?.value
    if (preferred) dispatch(setWorkingOrganizationId(preferred))
  }, [
    accessAllOrganizations,
    dispatch,
    organizations.isLoading,
    organizations.options,
    selectedIsValid,
    workingOrganizationId,
  ])

  const organizationId = accessAllOrganizations
    ? workingOrganizationId || undefined
    : undefined

  return {
    /** Platform accounts must pick a tenant before scoped APIs run. */
    required: accessAllOrganizations,
    organizationId,
    needsOrganization:
      accessAllOrganizations && !organizationId && !organizations.isLoading,
    isLoading: accessAllOrganizations && organizations.isLoading,
    options: organizations.options,
    setOrganizationId: (value: string) => {
      dispatch(setWorkingOrganizationId(value))
    },
  }
}
