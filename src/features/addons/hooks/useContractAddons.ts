import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useGetAddonsQuery } from '@/features/addons/api/addonsApi'
import {
  addonAppliesToVehicleType,
  type Addon,
} from '@/features/addons/schemas/addon.schema'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { PERMISSIONS } from '@/app/router/access'

const SYSTEM_CODES = {
  DELIVER: 'DELIVER',
  BABY_SEATS: 'BABY_SEATS',
  INSURANCE: 'INSURANCE',
} as const

export function useContractAddons(options: {
  open: boolean
  organizationId?: string
  needsOrganization?: boolean
  /** Selected vehicle category (`vehicle.category`). Empty = no vehicle-specific filter yet. */
  vehicleCategory?: string | null
}) {
  const { can } = usePermissions()
  const canView = can(PERMISSIONS.addonsView)
  const query = useGetAddonsQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: options.organizationId || undefined,
      status: 'active',
      showOnContract: true,
    },
    { skip: !options.open || Boolean(options.needsOrganization) || !canView },
  )

  const items = (query.data?.items ?? []).filter((item) =>
    addonAppliesToVehicleType(item, options.vehicleCategory),
  )
  const extras = items.filter((item) => item.category === 'extra')
  const protection = items.filter((item) => item.category === 'protection')

  const byCode = new Map(items.map((item) => [item.code, item]))
  const deliver = byCode.get(SYSTEM_CODES.DELIVER)
  const babySeats = byCode.get(SYSTEM_CODES.BABY_SEATS)
  const insurance = byCode.get(SYSTEM_CODES.INSURANCE)

  const customExtras = extras.filter(
    (item) =>
      item.code !== SYSTEM_CODES.DELIVER &&
      item.code !== SYSTEM_CODES.BABY_SEATS &&
      item.code !== SYSTEM_CODES.INSURANCE,
  )

  return {
    canView,
    isLoading: query.isLoading,
    extras,
    protection,
    customExtras,
    showDeliver: Boolean(deliver),
    showBabySeats: Boolean(babySeats),
    showInsurance: Boolean(insurance),
    deliverDefaultFee: deliver?.defaultFee,
    babySeatsDefaultFee: babySeats?.defaultFee,
    insuranceDefaultFee: insurance?.defaultFee,
    protectionOptions: protection.map((item) => ({
      value: item.code,
      label: item.name,
      defaultFee: item.defaultFee,
      chargeType: item.chargeType,
    })),
    labelOf: (addon: Addon) => addon.name,
  }
}
