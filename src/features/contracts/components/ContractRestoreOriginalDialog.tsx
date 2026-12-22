import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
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
  replacementKmOut?: number
  onClose: () => void
  onSubmit: (body: RestoreOriginalSubmitBody) => void
}

export function ContractRestoreOriginalDialog({
  open,
  loading = false,
  originalPlate,
  replacementPlate,
  replacementKmOut,
  onClose,
  onSubmit,
}: Props) {
  const { t } = useTranslation()
  const [originalKm, setOriginalKm] = useState('0')
  const [originalFuel, setOriginalFuel] = useState('75')
  const [replacementKm, setReplacementKm] = useState(replacementKmOut != null ? String(replacementKmOut) : '0')
  const [replacementFuel, setReplacementFuel] = useState('50')
  const [damageNotes, setDamageNotes] = useState('')
  const [replacementStatus, setReplacementStatus] =
    useState<NonNullable<RestoreOriginalSubmitBody['replacementVehicleStatus']>>('available')
  const [formError, setFormError] = useState<string>()

  useEffect(() => {
    if (!open) return
    setOriginalKm('0')
    setOriginalFuel('75')
    setReplacementKm(replacementKmOut != null ? String(replacementKmOut) : '0')
    setReplacementFuel('50')
    setDamageNotes('')
    setReplacementStatus('available')
    setFormError(undefined)
  }, [open, replacementKmOut])

  return (
    <Modal open={open} title={t('contracts.restoreOriginal.title')} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const originalMileageKm = Number(originalKm)
          const originalFuelPercent = Number(originalFuel)
          const replacementMileageKm = Number(replacementKm)
          const replacementFuelPercent = Number(replacementFuel)
          if (!Number.isInteger(originalMileageKm) || originalMileageKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmOut'))
            return
          }
          if (!Number.isInteger(replacementMileageKm) || replacementMileageKm < 0) {
            setFormError(t('contracts.form.replacementInvalidKmIn'))
            return
          }
          if (
            originalFuelPercent < 0 ||
            originalFuelPercent > 100 ||
            replacementFuelPercent < 0 ||
            replacementFuelPercent > 100
          ) {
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
            onChange={(event) => setReplacementKm(event.target.value)}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.replacementFuelIn')}
            value={replacementFuel}
            onChange={(event) => setReplacementFuel(event.target.value)}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.originalKmOut')}
            value={originalKm}
            onChange={(event) => setOriginalKm(event.target.value)}
            numeric="integer"
            required
            dir="ltr"
          />
          <Input
            label={t('contracts.restoreOriginal.originalFuelOut')}
            value={originalFuel}
            onChange={(event) => setOriginalFuel(event.target.value)}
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
