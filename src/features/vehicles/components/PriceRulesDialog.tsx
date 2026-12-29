import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { ChevronIcon } from '@/components/ui/icons'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useApplyPriceRuleMutation,
  useDisablePriceRuleMutation,
  useGetPriceRulesQuery,
  useGetVehicleTypesQuery,
  useLazyGetVehiclesQuery,
} from '@/features/vehicles/api/vehiclesApi'
import type { VehicleListItem } from '@/features/vehicles/schemas/vehicle.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { cn } from '@/utils/cn'
import { formatDateTime } from '@/utils/formatDate'

const FORM_ID = 'bulk-price-rule-form'
const VEHICLE_PAGE_SIZE = 100

function vehicleLabel(vehicle: VehicleListItem): string {
  const name = `${vehicle.make} ${vehicle.model}`.trim()
  return name ? `${name} · ${vehicle.plateNumber}` : vehicle.plateNumber
}

export function PriceRulesDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t, locale, tm } = useTranslation()
  const organizationScope = useOrganizationScope()
  const query = useGetPriceRulesQuery(
    organizationScope.organizationId
      ? { organizationId: organizationScope.organizationId }
      : undefined,
    { skip: !open || organizationScope.needsOrganization },
  )
  const typesQuery = useGetVehicleTypesQuery(
    organizationScope.organizationId
      ? { organizationId: organizationScope.organizationId }
      : undefined,
    { skip: !open || organizationScope.needsOrganization },
  )
  const [loadVehicles] = useLazyGetVehiclesQuery()
  const [applyRule, applyState] = useApplyPriceRuleMutation()
  const [disableRule, disableState] = useDisablePriceRuleMutation()
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [percentChange, setPercentChange] = useState('5')
  const [rateType, setRateType] = useState('all')
  const [category, setCategory] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveTo, setEffectiveTo] = useState('')
  const [vehicles, setVehicles] = useState<VehicleListItem[]>([])
  const [vehiclesLoading, setVehiclesLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [vehiclesOpen, setVehiclesOpen] = useState(false)
  const vehiclesMenuRef = useRef<HTMLDivElement>(null)

  const typeOptions = useMemo(
    () => [
      { value: '', label: t('vehicles.priceRules.selectType') },
      ...(typesQuery.data ?? []).map((item) => ({ value: item.name, label: item.name })),
    ],
    [t, typesQuery.data],
  )

  const allSelected = vehicles.length > 0 && selectedIds.length === vehicles.length
  const selectedSummary = !category
    ? t('vehicles.priceRules.selectTypeFirst')
    : vehiclesLoading
      ? t('vehicles.priceRules.loadingVehicles')
      : selectedIds.length === 0
        ? t('vehicles.priceRules.selectVehicles')
        : allSelected
          ? t('vehicles.priceRules.allVehiclesSelected')
          : t('vehicles.priceRules.selectedCount', { count: selectedIds.length })

  useEffect(() => {
    if (!open) return
    setError(null)
  }, [open])

  useEffect(() => {
    if (!open || !category) {
      setVehicles([])
      setSelectedIds([])
      setVehiclesLoading(false)
      return
    }

    let cancelled = false
    setVehiclesLoading(true)
    setSelectedIds([])
    setVehiclesOpen(false)

    async function loadAll() {
      const organizationId = organizationScope.organizationId
      const first = await loadVehicles({
        page: 1,
        pageSize: VEHICLE_PAGE_SIZE,
        category,
        organizationId,
      }).unwrap()
      const items = [...first.items]
      const totalPages = Math.max(1, Math.ceil(first.total / Math.max(first.pageSize, 1)))
      for (let page = 2; page <= totalPages; page += 1) {
        const next = await loadVehicles({
          page,
          pageSize: VEHICLE_PAGE_SIZE,
          category,
          organizationId,
        }).unwrap()
        items.push(...next.items)
      }
      if (!cancelled) {
        setVehicles(items)
        setVehiclesLoading(false)
      }
    }

    void loadAll().catch((err: unknown) => {
      if (cancelled) return
      setVehicles([])
      setVehiclesLoading(false)
      setError(normalizeApiError(err).message)
    })

    return () => {
      cancelled = true
    }
  }, [category, loadVehicles, open, organizationScope.organizationId])

  useEffect(() => {
    if (!vehiclesOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!vehiclesMenuRef.current?.contains(event.target as Node)) setVehiclesOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [vehiclesOpen])

  function toggleVehicle(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : vehicles.map((vehicle) => vehicle.id))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError(t('vehicles.priceRules.nameRequired'))
      return
    }
    if (!percentChange.trim() || Number.isNaN(Number(percentChange))) {
      setError(t('vehicles.priceRules.percentRequired'))
      return
    }
    if (!category) {
      setError(t('vehicles.priceRules.typeRequired'))
      return
    }
    if (selectedIds.length === 0) {
      setError(t('vehicles.priceRules.vehiclesRequired'))
      return
    }
    if (!effectiveFrom) {
      setError(t('vehicles.priceRules.effectiveFromRequired'))
      return
    }
    if (!effectiveTo) {
      setError(t('vehicles.priceRules.effectiveToRequired'))
      return
    }
    if (effectiveTo < effectiveFrom) {
      setError(t('vehicles.priceRules.effectiveRange'))
      return
    }
    try {
      await applyRule({
        name: name.trim(),
        percentChange: Number(percentChange),
        rateType,
        category,
        vehicleIds: selectedIds,
        effectiveFrom,
        effectiveTo,
        organizationId: organizationScope.organizationId,
      }).unwrap()
      setName('')
      setPercentChange('5')
      setRateType('all')
      setCategory('')
      setEffectiveFrom('')
      setEffectiveTo('')
      setSelectedIds([])
      setVehicles([])
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function onDisable(id: string) {
    setError(null)
    try {
      await disableRule(id).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <Modal
      open={open}
      size="wide"
      title={t('vehicles.priceRules.title')}
      description={t('vehicles.priceRules.description')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <form id={FORM_ID} className="grid gap-3 md:grid-cols-3" onSubmit={onSubmit}>
          <Input
            label={t('vehicles.priceRules.name')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <Input
            label={t('vehicles.priceRules.percentChange')}
            value={percentChange}
            onChange={(event) => setPercentChange(event.target.value)}
            numeric="decimal"
            required
          />
          <Select
            label={t('vehicles.priceRules.rateType')}
            value={rateType}
            onChange={(event) => setRateType(event.target.value)}
            options={[
              { value: 'all', label: t('vehicles.priceRules.allRates') },
              { value: 'daily', label: t('vehicles.rateType.daily') },
              { value: 'weekly', label: t('vehicles.rateType.weekly') },
              { value: 'monthly', label: t('vehicles.rateType.monthly') },
            ]}
          />
          <Select
            label={t('vehicles.priceRules.type')}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            options={typeOptions}
            required
          />
          <Input
            label={t('vehicles.priceRules.effectiveFrom')}
            type="date"
            value={effectiveFrom}
            onChange={(event) => setEffectiveFrom(event.target.value)}
            required
          />
          <Input
            label={t('vehicles.priceRules.effectiveTo')}
            type="date"
            value={effectiveTo}
            onChange={(event) => setEffectiveTo(event.target.value)}
            required
          />
          <div className="grid gap-1.5 md:col-span-2" ref={vehiclesMenuRef}>
            <label className="text-ink text-sm font-medium">
              {t('vehicles.priceRules.vehicles')}
              <span className="text-danger ms-1">*</span>
            </label>
            <div className="relative">
              <button
                type="button"
                className={cn(
                  'border-line bg-surface text-ink flex h-10 w-full items-center rounded-xl border ps-3 pe-10 text-start text-sm outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10',
                  !category && 'text-muted',
                )}
                disabled={!category || vehiclesLoading}
                aria-expanded={vehiclesOpen}
                aria-haspopup="listbox"
                onClick={() => setVehiclesOpen((current) => !current)}
              >
                {selectedSummary}
              </button>
              <ChevronIcon
                aria-hidden
                className="text-muted pointer-events-none absolute end-3 top-5 size-4 -translate-y-1/2 rotate-90"
              />
            </div>
            {vehiclesOpen ? (
                <div
                  role="listbox"
                  aria-multiselectable="true"
                  className="border-line bg-surface max-h-56 w-full overflow-auto rounded-xl border"
                >
                  {vehicles.length === 0 ? (
                    <p className="text-muted p-3 text-sm">{t('vehicles.priceRules.noVehiclesForType')}</p>
                  ) : (
                    <>
                      <label className="hover:bg-brand-soft flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                        />
                        <span className="font-medium">{t('vehicles.priceRules.selectAll')}</span>
                      </label>
                      {vehicles.map((vehicle) => {
                        const checked = selectedIds.includes(vehicle.id)
                        return (
                          <label
                            key={vehicle.id}
                            className="hover:bg-brand-soft flex cursor-pointer items-center gap-2 px-3 py-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleVehicle(vehicle.id)}
                            />
                            <span>{vehicleLabel(vehicle)}</span>
                          </label>
                        )
                      })}
                    </>
                  )}
                </div>
            ) : null}
          </div>
        </form>

        <div className="border-line divide-line max-h-72 divide-y overflow-auto rounded-xl border">
          {(query.data?.items ?? []).length === 0 ? (
            <p className="text-muted p-4 text-sm">{t('vehicles.priceRules.empty')}</p>
          ) : (
            (query.data?.items ?? []).map((row) => {
              const id = String(row.id ?? '')
              const status = String(row.status ?? '')
              const categoryLabel = String(row.category ?? '')
              const vehicleCount = Number(row.vehicleCount ?? 0)
              const effectiveFromLabel = String(row.effectiveFrom ?? '')
              const effectiveToLabel = String(row.effectiveTo ?? '')
              return (
                <div key={id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                  <div className="grid gap-1">
                    <p className="text-ink font-medium">{String(row.name ?? '')}</p>
                    <p className="text-muted">
                      {String(row.percentChange ?? 0)}% · {String(row.rateType ?? '')}
                      {categoryLabel ? ` · ${categoryLabel}` : ''}
                      {vehicleCount > 0 ? ` · ${vehicleCount}` : ''}
                      {effectiveFromLabel && effectiveToLabel
                        ? ` · ${effectiveFromLabel} – ${effectiveToLabel}`
                        : ''}{' '}
                      · {status} · {formatDateTime(String(row.createdAt ?? ''), locale)}
                    </p>
                  </div>
                  {status === 'active' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disableState.isLoading}
                      onClick={() => void onDisable(id)}
                    >
                      {t('vehicles.priceRules.disable')}
                    </Button>
                  ) : null}
                </div>
              )
            })
          )}
        </div>

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={applyState.isLoading}>
            {t('vehicles.priceRules.apply')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
