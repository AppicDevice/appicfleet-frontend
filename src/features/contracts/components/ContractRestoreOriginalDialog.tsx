import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import {
  lastRecordedMileage,
  latestInspectionReading,
  parseFuelPercent,
  parseMileageKm,
} from '@/features/contracts/utils/custodyReadings'
import { useGetVehicleInspectionsQuery, useGetVehicleQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'

export type RestoreOriginalSubmitBody = {
  occurredAt: string
  originalMileageKm: number
  originalFuelPercent: number
  replacementMileageKm: number
  replacementFuelPercent: number
  replacementDamageNotes?: string
  replacementVehicleStatus?: 'available' | 'reserved' | 'maintenance' | 'inspection' | 'out_of_service'
}

type Props = {
  open: boolean
  loading?: boolean
  originalPlate?: string
  replacementPlate?: string
  originalVehicleId?: string
  replacementVehicleId?: string
  replacementKmOut?: number
  replacementFuelOut?: number
  originalLastMileageKm?: number
  originalLastFuelPercent?: number
  onClose: () => void
  onSubmit: (body: RestoreOriginalSubmitBody) => void
}

export function ContractRestoreOriginalDialog({
  open,
  loading = false,
  originalPlate,
  replacementPlate,
  originalVehicleId,
  replacementVehicleId,
  replacementKmOut,
  replacementFuelOut,
  originalLastMileageKm,
  originalLastFuelPercent,
  onClose,
  onSubmit,
}: Props) {
  const { t } = useTranslation()
  const [originalKm, setOriginalKm] = useState('')
  const [originalFuel, setOriginalFuel] = useState('')
  const [replacementKm, setReplacementKm] = useState('')
  const [replacementFuel, setReplacementFuel] = useState('')
  const [damageNotes, setDamageNotes] = useState('')
  const [replacementStatus, setReplacementStatus] =
    useState<NonNullable<RestoreOriginalSubmitBody['replacementVehicleStatus']>>('available')
  const [formError, setFormError] = useState<string>()
  const appliedOriginal = useRef(false)
  const appliedReplacement = useRef(false)
  const originalEdited = useRef(false)
  const replacementEdited = useRef(false)

  const originalVehicleQuery = useGetVehicleQuery(originalVehicleId ?? '', {
    skip: !open || !originalVehicleId,
  })
  const originalInspectionsQuery = useGetVehicleInspectionsQuery(originalVehicleId ?? '', {
    skip: !open || !originalVehicleId,
  })
  const replacementVehicleQuery = useGetVehicleQuery(replacementVehicleId ?? '', {
    skip: !open || !replacementVehicleId,
  })
  const replacementInspectionsQuery = useGetVehicleInspectionsQuery(replacementVehicleId ?? '', {
    skip: !open || !replacementVehicleId,
  })

  const originalInspection = latestInspectionReading(originalInspectionsQuery.data?.items)
  const replacementInspection = latestInspectionReading(replacementInspectionsQuery.data?.items)
  const originalLatestMileage = lastRecordedMileage(
    originalVehicleQuery.data?.mileageKm,
    originalInspection.mileageKm,
    originalLastMileageKm,
  )
  const originalLatestFuel =
    originalInspection.fuelPercent ?? parseFuelPercent(originalLastFuelPercent)
  const replacementLatestMileage = lastRecordedMileage(
    replacementVehicleQuery.data?.mileageKm,
    replacementInspection.mileageKm,
    replacementKmOut,
  )
  const replacementLatestFuel =
    parseFuelPercent(replacementFuelOut) ?? replacementInspection.fuelPercent

  useEffect(() => {
    if (!open) return
    setOriginalKm('')
    setOriginalFuel('')
    setReplacementKm('')
    setReplacementFuel('')
    setDamageNotes('')
    setReplacementStatus('available')
    setFormError(undefined)
    appliedOriginal.current = false
    appliedReplacement.current = false
    originalEdited.current = false
    replacementEdited.current = false
  }, [open])

  useEffect(() => {
    if (!open || appliedOriginal.current || originalEdited.current) return
    if (originalVehicleQuery.isFetching || originalInspectionsQuery.isFetching) return
    if (originalLatestMileage != null) setOriginalKm(String(originalLatestMileage))
    if (originalLatestFuel != null) setOriginalFuel(String(originalLatestFuel))
    if (originalLatestMileage != null || originalLatestFuel != null) appliedOriginal.current = true
  }, [
    open,
    originalInspectionsQuery.isFetching,
    originalLatestFuel,
    originalLatestMileage,
    originalVehicleQuery.isFetching,
  ])

  useEffect(() => {
    if (!open || appliedReplacement.current || replacementEdited.current) return
    if (replacementVehicleQuery.isFetching || replacementInspectionsQuery.isFetching) return
    if (replacementLatestMileage != null) setReplacementKm(String(replacementLatestMileage))
    if (replacementLatestFuel != null) setReplacementFuel(String(replacementLatestFuel))
    if (replacementLatestMileage != null || replacementLatestFuel != null) {
      appliedReplacement.current = true
    }
  }, [
    open,
    replacementInspectionsQuery.isFetching,
    replacementLatestFuel,
    replacementLatestMileage,
    replacementVehicleQuery.isFetching,
  ])

  return (
    <Modal open={open} title={t('contracts.restoreOriginal.title')} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const originalMileageKm = parseMileageKm(originalKm)
          const originalFuelPercent = parseFuelPercent(originalFuel)
          const replacementMileageKm = parseMileageKm(replacementKm)
          const replacementFuelPercent = parseFuelPercent(replacementFuel)
          if (originalMileageKm == null) {
            setFormError(t('contracts.form.replacementInvalidKmOut'))
            return
          }
          if (replacementMileageKm == null) {
            setFormError(t('contracts.form.replacementInvalidKmIn'))
            return
          }
          if (replacementKmOut != null && replacementMileageKm < replacementKmOut) {
            setFormError(t('contracts.updateContract.kmInBeforeOut'))
            return
          }
          if (originalFuelPercent == null || replacementFuelPercent == null) {
            setFormError(t('contracts.form.replacementInvalidFuel'))
            return
          }
          onSubmit({
            occurredAt: new Date().toISOString(),
            originalMileageKm,
            originalFuelPercent,
            replacementMileageKm,
            replacementFuelPercent,
            replacementVehicleStatus: damageNotes.trim() ? 'inspection' : replacementStatus,
            ...(damageNotes.trim() ? { replacementDamageNotes: damageNotes.trim() } : {}),
          })
        }}
      >
        <p className="text-muted text-sm">{t('contracts.restoreOriginal.hint')}</p>
        <p className="text-sm" dir="ltr">
          {replacementPlate || '—'} → {originalPlate || '—'}
        </p>
        {formError ? (
          <p className="text-danger text-sm" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('contracts.restoreOriginal.replacementKmIn')}
            value={replacementKm}
            onChange={(event) => {
              replacementEdited.current = true
              setReplacementKm(event.target.value)
            }}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.replacementFuelIn')}
            value={replacementFuel}
            onChange={(event) => {
              replacementEdited.current = true
              setReplacementFuel(event.target.value)
            }}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.originalKmOut')}
            value={originalKm}
            onChange={(event) => {
              originalEdited.current = true
              setOriginalKm(event.target.value)
            }}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.originalFuelOut')}
            value={originalFuel}
            onChange={(event) => {
              originalEdited.current = true
              setOriginalFuel(event.target.value)
            }}
            numeric="integer"
            required
            dir="ltr"
          />
        </div>
        <Input
          label={t('contracts.form.replacementDamageDetails')}
          value={damageNotes}
          onChange={(event) => setDamageNotes(event.target.value)}
        />
        <Select
          label={t('contracts.restoreOriginal.replacementStatus')}
          value={damageNotes.trim() ? 'inspection' : replacementStatus}
          onChange={(event) =>
            setReplacementStatus(
              event.target.value as NonNullable<RestoreOriginalSubmitBody['replacementVehicleStatus']>,
            )
          }
          options={[
            { value: 'available', label: t('contracts.form.replacementStatusAvailable') },
            { value: 'reserved', label: t('contracts.form.replacementStatusReserved') },
            { value: 'maintenance', label: t('contracts.form.replacementStatusMaintenance') },
            { value: 'inspection', label: t('contracts.form.replacementStatusInspection') },
            { value: 'out_of_service', label: t('contracts.form.replacementStatusOutOfService') },
          ]}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button type="submit" loading={loading}>
            {t('contracts.restoreOriginal.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
