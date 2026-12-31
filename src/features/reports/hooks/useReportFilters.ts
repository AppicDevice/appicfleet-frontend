import { useMemo, useState } from 'react'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import type { ReportFilters } from '@/features/reports/schemas/reports.schema'
import { zonedLocalToUtc } from '@/features/bookings/utils/zonedTime'

const PRESETS = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'this_year',
  'custom',
] as const

export function useReportFilters(initial?: Partial<ReportFilters>) {
  const scope = useOrganizationScope()
  const branches = useBranchOptions({ organizationId: scope.organizationId })
  const legalEntities = useLegalEntityOptions({ organizationId: scope.organizationId })
  const [preset, setPreset] = useState(initial?.preset ?? 'this_month')
  const [from, setFrom] = useState(initial?.from ?? '')
  const [to, setTo] = useState(initial?.to ?? '')
  const [branchId, setBranchId] = useState(initial?.branchId ?? '')
  const [legalEntityId, setLegalEntityId] = useState(initial?.legalEntityId ?? '')
  const [status, setStatus] = useState(initial?.status ?? '')
  const [page, setPage] = useState(1)

  const reportTimeZone =
    (branchId && branches.timezoneById.get(branchId)) ||
    (legalEntityId && legalEntities.timezoneById.get(legalEntityId)) ||
    'UTC'

  const filters = useMemo<ReportFilters>(() => {
    const toIso = (value: string) => {
      if (!value) return undefined
      const [date, time] = value.split('T')
      if (date && time) {
        const instant = zonedLocalToUtc(date, time.slice(0, 5), reportTimeZone)
        return Number.isNaN(instant.getTime()) ? undefined : instant.toISOString()
      }
      const parsed = new Date(value)
      return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString()
    }
    return {
      preset: preset || undefined,
      from: preset === 'custom' ? toIso(from) : undefined,
      to: preset === 'custom' ? toIso(to) : undefined,
      organizationId: scope.organizationId,
      branchId: branchId || undefined,
      legalEntityId: legalEntityId || undefined,
      status: status || undefined,
      page,
      pageSize: 20,
    }
  }, [preset, from, to, branchId, legalEntityId, status, page, scope.organizationId, reportTimeZone])

  return {
    presets: PRESETS,
    preset,
    setPreset: (value: string) => {
      setPreset(value)
      setPage(1)
    },
    from,
    setFrom,
    to,
    setTo,
    branchId,
    setBranchId: (value: string) => {
      setBranchId(value)
      setPage(1)
    },
    legalEntityId,
    setLegalEntityId: (value: string) => {
      setLegalEntityId(value)
      setPage(1)
    },
    status,
    setStatus: (value: string) => {
      setStatus(value)
      setPage(1)
    },
    page,
    setPage,
    needsOrganization: scope.needsOrganization,
    filters,
  }
}
