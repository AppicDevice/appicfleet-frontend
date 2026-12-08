import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useGetFleetCalendarQuery } from '@/features/vehicles/api/vehiclesApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { formatDateTime } from '@/utils/formatDate'

const DAY = 24 * 60 * 60 * 1000

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export function FleetCalendarPage() {
  const { t, locale } = useTranslation()
  useDocumentTitle(t('vehicles.calendar.title'))
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [anchor, setAnchor] = useState(() => startOfUtcDay(new Date()))
  const [branchId, setBranchId] = useState('')

  const range = useMemo(
    () => ({ from: anchor, to: new Date(anchor.getTime() + 14 * DAY) }),
    [anchor],
  )

  const query = useGetFleetCalendarQuery(
    {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      organizationId: organizationScope.organizationId,
      branchId: branchId || undefined,
    },
    { skip: organizationScope.needsOrganization },
  )

  const grouped = useMemo(() => {
    const map = new Map<string, Record<string, unknown>[]>()
    for (const item of query.data?.items ?? []) {
      const plate = String(item.plateNumber ?? item.vehicleId ?? '—')
      const list = map.get(plate) ?? []
      list.push(item)
      map.set(plate, list)
    }
    return [...map.entries()].sort(([left], [right]) => left.localeCompare(right))
  }, [query.data])

  return (
    <>
      <PageHeader
        title={t('vehicles.calendar.title')}
        description={t('vehicles.calendar.description')}
        action={
          <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.vehicles}>
            {t('vehicles.calendar.back')}
          </Link>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="secondary" onClick={() => setAnchor(new Date(anchor.getTime() - 7 * DAY))}>
          {t('vehicles.calendar.prev')}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setAnchor(startOfUtcDay(new Date()))}>
          {t('vehicles.calendar.today')}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setAnchor(new Date(anchor.getTime() + 7 * DAY))}>
          {t('vehicles.calendar.next')}
        </Button>
        {branches.allowed ? (
          <div className="min-w-56">
            <Select
              label={t('vehicles.filters.branch')}
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              options={[
                { value: '', label: t('vehicles.filters.allBranches') },
                ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          </div>
        ) : null}
      </div>

      <p className="text-muted text-sm">
        {formatDateTime(range.from.toISOString(), locale)} –{' '}
        {formatDateTime(range.to.toISOString(), locale)}
      </p>

      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={(data) => (data.items?.length ?? 0) === 0}
        emptyTitle={t('vehicles.calendar.emptyTitle')}
        emptyDescription={t('vehicles.calendar.emptyDescription')}
      >
        {() => (
          <div className="grid gap-3">
            {grouped.map(([plate, items]) => (
              <section key={plate} className="border-line bg-surface shadow-card rounded-2xl border p-4">
                <h2 className="text-ink mb-3 text-sm font-semibold" dir="ltr">
                  {plate}
                </h2>
                <ul className="divide-line divide-y">
                  {items.map((item) => (
                    <li
                      key={String(item.id)}
                      className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="grid gap-1">
                        <p className="text-ink font-medium">{String(item.kind ?? '')}</p>
                        <p className="text-muted">
                          {formatDateTime(String(item.startsAt ?? ''), locale)} –{' '}
                          {formatDateTime(String(item.endsAt ?? ''), locale)}
                        </p>
                      </div>
                      {item.vehicleId ? (
                        <Link
                          className="text-brand text-sm font-medium"
                          to={`${appConfig.routes.vehicles}/${encodeURIComponent(String(item.vehicleId))}`}
                        >
                          {t('vehicles.actions.view')}
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </QueryState>
    </>
  )
}
