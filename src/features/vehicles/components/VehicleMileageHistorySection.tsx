import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useCorrectVehicleMileageMutation,
  useGetVehicleMileageHistoryQuery,
} from '@/features/vehicles/api/vehiclesApi'
import type { VehicleDetail } from '@/features/vehicles/schemas/vehicle.schema'
import { useTranslation } from '@/i18n'
import { formatDateTime } from '@/utils/formatDate'
import { normalizeApiError } from '@/lib/api/apiError'

type MileageHistoryRow = {
  id: string
  mileageKm: number
  fuelPercent: number | null
  source: string
  occurredAt: string
  reason: string
}

export function VehicleMileageHistorySection({ vehicle }: { vehicle: VehicleDetail }) {
  const { t, locale } = useTranslation()
  const { can } = usePermissions()
  const canViewHistory = can(PERMISSIONS.vehicleViewHistory)
  const canCorrect = can(PERMISSIONS.vehicleUpdate)
  const history = useGetVehicleMileageHistoryQuery(vehicle.id, { skip: !canViewHistory })
  const [correctMileage] = useCorrectVehicleMileageMutation()
  const [mileageKm, setMileageKm] = useState('')
  const [fuelPercent, setFuelPercent] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | undefined>()

  const columns: DataTableColumn<MileageHistoryRow>[] = [
    { id: 'when', header: t('vehicles.statusPanel.columns.when'), cell: (row) => formatDateTime(row.occurredAt, locale) },
    { id: 'mileage', header: t('vehicles.form.mileageKm'), cell: (row) => String(row.mileageKm) },
    {
      id: 'fuel',
      header: t('vehicles.form.fuelPercent'),
      cell: (row) => (row.fuelPercent != null ? `${row.fuelPercent}%` : '—'),
    },
    { id: 'source', header: t('vehicles.statusPanel.columns.reason'), cell: (row) => row.source },
    { id: 'reason', header: t('vehicles.statusPanel.columns.reason'), cell: (row) => row.reason || '—' },
  ]

  return (
    <div className="grid gap-4">
      <Card title={t('vehicles.statusPanel.mileageHistoryTitle')}>
        {!canViewHistory ? (
          <p className="text-muted text-sm">{t('vehicles.statusPanel.historyDenied')}</p>
        ) : (
          <QueryState
            data={history.data}
            isLoading={history.isLoading}
            isFetching={history.isFetching && !history.isLoading}
            error={history.error}
            onRetry={history.refetch}
            isEmpty={(data) => data.items.length === 0}
            emptyTitle={t('vehicles.statusPanel.mileageHistoryEmpty')}
          >
            {(data) => <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />}
          </QueryState>
        )}
      </Card>
      {canCorrect ? (
        <Card title={t('vehicles.statusPanel.correctionTitle')} description={t('vehicles.statusPanel.correctionHint')}>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              setError(undefined)
              void correctMileage({
                id: vehicle.id,
                body: {
                  mileageKm: Number(mileageKm),
                  ...(fuelPercent.trim() ? { fuelPercent: Number(fuelPercent) } : {}),
                  reason: reason.trim(),
                },
              })
                .unwrap()
                .then(() => {
                  setMileageKm('')
                  setFuelPercent('')
                  setReason('')
                })
                .catch((caught) => setError(normalizeApiError(caught).message))
            }}
          >
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Input
              label={t('vehicles.statusPanel.correctionMileage')}
              value={mileageKm}
              onChange={(event) => setMileageKm(event.target.value)}
              dir="ltr"
            />
            <Input
              label={t('vehicles.statusPanel.correctionFuel')}
              value={fuelPercent}
              onChange={(event) => setFuelPercent(event.target.value)}
              dir="ltr"
            />
            <div className="sm:col-span-2">
              <Textarea
                label={t('vehicles.statusPanel.correctionReason')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            <div>
              <Button type="submit">{t('vehicles.statusPanel.correctionSubmit')}</Button>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  )
}
