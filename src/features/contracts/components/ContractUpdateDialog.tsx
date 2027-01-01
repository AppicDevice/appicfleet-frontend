import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAppSelector } from '@/app/hooks'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import {
  useContractActionMutation,
  useUpdateContractMutation,
} from '@/features/contracts/api/contractsApi'
import {
  Check,
  FieldGrid,
  Section,
  SummaryRow,
} from '@/features/contracts/components/ContractFormFields'
import type { ContractDetail } from '@/features/contracts/schemas/contract.schema'
import { money, toNumber, VAT_PORTION } from '@/features/contracts/utils/contractPricing'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  contract: ContractDetail
  onClose: () => void
}

type ClosingForm = {
  kmIn: string
  extraKmCharges: string
  includeExtraKm: boolean
  recordedBy: string
  sheetTrafficFines: string
  trafficFines: string
  otherCharges: string
  notes: string
  discount: string
  sheetSalik: string
  salik: string
  sheetParkingSalik: string
  parkingSalik: string
  damage: string
  fuelCharges: string
  sheetDarb: string
  darb: string
  trafficFineAdminFee: string
  parkingFee: string
  pickupCharge: string
  dropOffCharge: string
  babySeatCharge: string
  insurance: string
  cardooAmount: string
  additionalDriverCharge: string
  closingAt: string
  fuelPercent: string
  recoverVehicle: boolean
}

function detailText(details: Record<string, unknown> | undefined, key: string): string {
  const value = details?.[key]
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string') return value
  return ''
}

function toDateTimeLocal(value?: string | Date | null): string {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function currentAssignmentKmOut(contract: ContractDetail): number | undefined {
  const liveAssignment = [...contract.assignments]
    .reverse()
    .find((assignment) => assignment.status === 'active' && assignment.assignmentType !== 'hold')
  const originalAssignment = [...contract.assignments]
    .filter((assignment) => assignment.assignmentType !== 'hold')
    .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))[0]
  return (
    liveAssignment?.kmOut ??
    (liveAssignment?.id === originalAssignment?.id
      ? (contract.handover?.mileageKm ?? originalAssignment?.kmOut)
      : undefined)
  )
}

function buildInitial(contract: ContractDetail, recordedBy: string): ClosingForm {
  const details = (contract.details ?? {}) as Record<string, unknown>
  const liveAssignment = [...contract.assignments]
    .reverse()
    .find((assignment) => assignment.status === 'active' && assignment.assignmentType !== 'hold')
  const kmOut = currentAssignmentKmOut(contract)
  const defaultKmIn =
    detailText(details, 'kmIn') ||
    (contract.vehicleReturn?.mileageKm != null ? String(contract.vehicleReturn.mileageKm) : '') ||
    (kmOut != null ? String(kmOut) : '')

  return {
    kmIn: defaultKmIn,
    extraKmCharges: detailText(details, 'extraKmCharges') || detailText(details, 'extraKmCharge') || '0',
    includeExtraKm: details.includeExtraKmCharges !== false,
    recordedBy: detailText(details, 'recordedBy') || recordedBy,
    sheetTrafficFines: detailText(details, 'sheetTrafficFines') || '0.00',
    trafficFines: detailText(details, 'trafficFines') || '0',
    otherCharges: detailText(details, 'otherCharges') || '0',
    notes: detailText(details, 'closingNotes') || contract.notes || '',
    discount: detailText(details, 'discount') || '0',
    sheetSalik: detailText(details, 'sheetSalik') || '0.00',
    salik: detailText(details, 'salik') || '0',
    sheetParkingSalik: detailText(details, 'sheetParkingSalik') || '0.00',
    parkingSalik: detailText(details, 'parkingSalik') || '0',
    damage: detailText(details, 'damageCharges') || '0',
    fuelCharges: detailText(details, 'fuelCharges') || '0',
    sheetDarb: detailText(details, 'sheetDarb') || '0.00',
    darb: detailText(details, 'darb') || '0',
    trafficFineAdminFee: detailText(details, 'trafficFineAdminFee') || '0',
    parkingFee: detailText(details, 'parkingFee') || '0',
    pickupCharge:
      detailText(details, 'pickupCharge') || detailText(details, 'deliveryFee') || '0',
    dropOffCharge: detailText(details, 'dropOffCharge') || '0',
    babySeatCharge:
      detailText(details, 'babySeatCharge') ||
      (details.babySeats
        ? money(toNumber(detailText(details, 'babySeatFee')) * Math.max(1, toNumber(detailText(details, 'babySeatCount') || '1')))
        : '0'),
    insurance: detailText(details, 'insurance') || detailText(details, 'insuranceFee') || '0',
    cardooAmount: detailText(details, 'cardooAmount') || (details.cardooRent ? detailText(details, 'cardooFee') || '0' : '0'),
    additionalDriverCharge:
      detailText(details, 'additionalDriverCharge') ||
      (details.addDriver ? detailText(details, 'addDriverFee') || '0' : '0'),
    closingAt: toDateTimeLocal(
      detailText(details, 'closingAt') || contract.vehicleReturn?.occurredAt || contract.endsAt,
    ),
    fuelPercent:
      detailText(details, 'closingFuelPercent') ||
      (contract.vehicleReturn?.fuelPercent != null
        ? String(contract.vehicleReturn.fuelPercent)
        : liveAssignment?.fuelOut != null
          ? String(liveAssignment.fuelOut)
          : liveAssignment?.id &&
              contract.assignments
                .filter((assignment) => assignment.assignmentType !== 'hold')
                .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))[0]
                ?.id === liveAssignment.id &&
              contract.handover?.fuelPercent != null
            ? String(contract.handover.fuelPercent)
            : ''),
    recoverVehicle: contract.vehicleReturn ? false : details.recoverVehicle !== false,
  }
}

function MoneyField({
  label,
  value,
  onChange,
  readOnly = false,
  hint,
}: {
  label: string
  value: string
  onChange?: (value: string) => void
  readOnly?: boolean
  hint?: string
}) {
  return (
    <Input
      label={label}
      value={value}
      onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      readOnly={readOnly}
      disabled={readOnly}
      inputMode="decimal"
      numeric="decimal"
      dir="ltr"
      hint={hint}
    />
  )
}

export function ContractUpdateDialog({ open, contract, onClose }: Props) {
  const { t, tm } = useTranslation()
  const userName = useAppSelector((state) => state.auth.user?.name) ?? ''
  const [form, setForm] = useState<ClosingForm>(() => buildInitial(contract, userName))
  const [error, setError] = useState<string>()
  const [updateContract, updateState] = useUpdateContractMutation()
  const [runAction, actionState] = useContractActionMutation()
  const saving = updateState.isLoading || actionState.isLoading
  const currency = detailText(contract.details as Record<string, unknown>, 'currency') || 'AED'
  const details = (contract.details ?? {}) as Record<string, unknown>
  const kmOut = currentAssignmentKmOut(contract)

  const baseRental = detailText(details, 'netAmount') || detailText(details, 'grandTotal') || '0.00'
  const taxVat = detailText(details, 'vatAmount') || '0.00'

  useEffect(() => {
    if (!open) return
    setForm(buildInitial(contract, userName))
    setError(undefined)
  }, [open, contract, userName])

  const extraKmVat = useMemo(() => {
    if (!form.includeExtraKm) return 0
    return toNumber(form.extraKmCharges) * VAT_PORTION
  }, [form.extraKmCharges, form.includeExtraKm])

  const total = useMemo(() => {
    const parts = [
      toNumber(baseRental),
      toNumber(taxVat),
      form.includeExtraKm ? toNumber(form.extraKmCharges) + extraKmVat : 0,
      toNumber(form.trafficFines),
      toNumber(form.otherCharges),
      toNumber(form.salik),
      toNumber(form.parkingSalik),
      toNumber(form.damage),
      toNumber(form.fuelCharges),
      toNumber(form.darb),
      toNumber(form.trafficFineAdminFee),
      toNumber(form.parkingFee),
      toNumber(form.pickupCharge),
      toNumber(form.dropOffCharge),
      toNumber(form.babySeatCharge),
      toNumber(form.insurance),
      toNumber(form.cardooAmount),
      toNumber(form.additionalDriverCharge),
    ]
    return Math.max(0, parts.reduce((sum, value) => sum + value, 0) - toNumber(form.discount))
  }, [baseRental, taxVat, extraKmVat, form])

  function set<K extends keyof ClosingForm>(key: K, value: ClosingForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(undefined)

    const kmIn = toNumber(form.kmIn)
    if (form.kmIn.trim() && (!Number.isFinite(kmIn) || kmIn < 0)) {
      setError(t('contracts.updateContract.invalidKmIn'))
      return
    }
    const fuel = toNumber(form.fuelPercent)
    if (!Number.isFinite(fuel) || fuel < 0 || fuel > 100) {
      setError(t('contracts.updateContract.invalidFuel'))
      return
    }
    if (kmOut != null && form.kmIn.trim() && kmIn < kmOut) {
      setError(t('contracts.updateContract.kmInBeforeOut'))
      return
    }

    const closingIso = form.closingAt ? new Date(form.closingAt).toISOString() : new Date().toISOString()
    const nextDetails: Record<string, unknown> = {
      kmIn: form.kmIn.trim() || undefined,
      extraKmCharges: money(toNumber(form.extraKmCharges)),
      extraKmChargesVat: money(extraKmVat),
      includeExtraKmCharges: form.includeExtraKm,
      recordedBy: form.recordedBy.trim(),
      sheetTrafficFines: money(toNumber(form.sheetTrafficFines)),
      trafficFines: money(toNumber(form.trafficFines)),
      otherCharges: money(toNumber(form.otherCharges)),
      closingNotes: form.notes.trim(),
      discount: money(toNumber(form.discount)),
      sheetSalik: money(toNumber(form.sheetSalik)),
      salik: money(toNumber(form.salik)),
      sheetParkingSalik: money(toNumber(form.sheetParkingSalik)),
      parkingSalik: money(toNumber(form.parkingSalik)),
      damageCharges: money(toNumber(form.damage)),
      fuelCharges: money(toNumber(form.fuelCharges)),
      sheetDarb: money(toNumber(form.sheetDarb)),
      darb: money(toNumber(form.darb)),
      trafficFineAdminFee: money(toNumber(form.trafficFineAdminFee)),
      parkingFee: money(toNumber(form.parkingFee)),
      pickupCharge: money(toNumber(form.pickupCharge)),
      dropOffCharge: money(toNumber(form.dropOffCharge)),
      babySeatCharge: money(toNumber(form.babySeatCharge)),
      insurance: money(toNumber(form.insurance)),
      cardooAmount: money(toNumber(form.cardooAmount)),
      additionalDriverCharge: money(toNumber(form.additionalDriverCharge)),
      closingAt: closingIso,
      closingFuelPercent: String(Math.round(fuel)),
      recoverVehicle: form.recoverVehicle,
      closingTotal: money(total),
      baseRentalSnapshot: money(toNumber(baseRental)),
      taxVatSnapshot: money(toNumber(taxVat)),
    }

    try {
      await updateContract({
        id: contract.id,
        body: {
          notes: form.notes.trim() || undefined,
          details: {
            ...nextDetails,
            recoverVehicle: true,
          },
        },
      }).unwrap()

      const canClose = contract.status === 'active' || contract.status === 'suspended'
      if (!canClose) {
        throw new Error(t('contracts.updateContract.cannotClose'))
      }

      // Return records custody. Operational close happens only after /complete succeeds.
      if (!contract.vehicleReturn) {
        const mileageKm = form.kmIn.trim()
          ? kmIn
          : (kmOut ?? 0)
        await runAction({
          id: contract.id,
          action: '/return',
          body: {
            occurredAt: closingIso,
            mileageKm,
            fuelPercent: Math.round(fuel),
            condition: form.notes.trim() || 'Returned via Update Contract',
            acknowledged: true,
          },
        }).unwrap()
      }

      const closed = await runAction({
        id: contract.id,
        action: '/complete',
      }).unwrap()
      if (closed.status !== 'completed') {
        throw new Error(t('contracts.updateContract.closeNotConfirmed'))
      }

      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <Modal
      open={open}
      title={t('contracts.updateContract.title')}
      description={t('contracts.updateContract.description', { contract: contract.contractNumber })}
      onClose={onClose}
      size="wide"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="contract-update-form" loading={saving}>
            {t('contracts.updateContract.submit')}
          </Button>
        </>
      }
    >
      <form id="contract-update-form" className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}

        <Section title={t('contracts.updateContract.sections.return')} hint={t('contracts.updateContract.sections.returnHint')}>
          <FieldGrid cols={3}>
            <Input
              label={t('contracts.updateContract.kmIn')}
              value={form.kmIn}
              onChange={(event) => set('kmIn', event.target.value)}
              inputMode="numeric"
              numeric="integer"
              dir="ltr"
              hint={
                kmOut != null
                  ? t('contracts.updateContract.kmOutHint', { km: String(kmOut) })
                  : undefined
              }
            />
            <MoneyField
              label={t('contracts.updateContract.extraKmCharges', { currency })}
              value={form.extraKmCharges}
              onChange={(value) => set('extraKmCharges', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.extraKmChargesVat', { currency })}
              value={money(extraKmVat)}
              readOnly
              hint={t('contracts.updateContract.extraKmVatHint')}
            />
          </FieldGrid>
          <Check
            label={t('contracts.updateContract.includeExtraKm')}
            checked={form.includeExtraKm}
            onChange={(value) => set('includeExtraKm', value)}
          />
          <FieldGrid cols={2}>
            <Input
              label={t('contracts.updateContract.recordedBy')}
              value={form.recordedBy}
              onChange={(event) => set('recordedBy', event.target.value)}
            />
            <MoneyField
              label={t('contracts.updateContract.baseRental', { currency })}
              value={money(toNumber(baseRental))}
              readOnly
            />
          </FieldGrid>
        </Section>

        <Section title={t('contracts.updateContract.sections.sheets')} hint={t('contracts.updateContract.sections.sheetsHint')}>
          <FieldGrid cols={2}>
            <MoneyField
              label={t('contracts.updateContract.sheetTrafficFines', { currency })}
              value={form.sheetTrafficFines}
              readOnly
              hint={t('contracts.updateContract.sheetFinesHint')}
            />
            <div className="grid gap-2 content-start">
              <MoneyField
                label={t('contracts.updateContract.trafficFines', { currency })}
                value={form.trafficFines}
                onChange={(value) => set('trafficFines', value)}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => set('trafficFines', money(toNumber(form.sheetTrafficFines)))}
              >
                {t('contracts.updateContract.copyFine')}
              </Button>
            </div>
            <MoneyField
              label={t('contracts.updateContract.sheetSalik', { currency })}
              value={form.sheetSalik}
              readOnly
              hint={t('contracts.updateContract.sheetSalikHint')}
            />
            <div className="grid gap-2 content-start">
              <MoneyField
                label={t('contracts.updateContract.salik', { currency })}
                value={form.salik}
                onChange={(value) => set('salik', value)}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => set('salik', money(toNumber(form.sheetSalik)))}
              >
                {t('contracts.updateContract.copySalik')}
              </Button>
            </div>
            <MoneyField
              label={t('contracts.updateContract.sheetParkingSalik', { currency })}
              value={form.sheetParkingSalik}
              readOnly
              hint={t('contracts.updateContract.sheetParkingSalikHint')}
            />
            <div className="grid gap-2 content-start">
              <MoneyField
                label={t('contracts.updateContract.parkingSalik', { currency })}
                value={form.parkingSalik}
                onChange={(value) => set('parkingSalik', value)}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => set('parkingSalik', money(toNumber(form.sheetParkingSalik)))}
              >
                {t('contracts.updateContract.copyParkingSalik')}
              </Button>
            </div>
            <MoneyField
              label={t('contracts.updateContract.sheetDarb', { currency })}
              value={form.sheetDarb}
              readOnly
              hint={t('contracts.updateContract.sheetDarbHint')}
            />
            <div className="grid gap-2 content-start">
              <MoneyField
                label={t('contracts.updateContract.darb', { currency })}
                value={form.darb}
                onChange={(value) => set('darb', value)}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => set('darb', money(toNumber(form.sheetDarb)))}
              >
                {t('contracts.updateContract.copyDarb')}
              </Button>
            </div>
          </FieldGrid>
        </Section>

        <Section title={t('contracts.updateContract.sections.charges')}>
          <FieldGrid cols={3}>
            <MoneyField
              label={t('contracts.updateContract.otherCharges', { currency })}
              value={form.otherCharges}
              onChange={(value) => set('otherCharges', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.taxVat', { currency })}
              value={money(toNumber(taxVat))}
              readOnly
            />
            <MoneyField
              label={t('contracts.updateContract.discount', { currency })}
              value={form.discount}
              onChange={(value) => set('discount', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.damage', { currency })}
              value={form.damage}
              onChange={(value) => set('damage', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.fuelCharges', { currency })}
              value={form.fuelCharges}
              onChange={(value) => set('fuelCharges', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.trafficFineAdminFee', { currency })}
              value={form.trafficFineAdminFee}
              onChange={(value) => set('trafficFineAdminFee', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.parkingFee', { currency })}
              value={form.parkingFee}
              onChange={(value) => set('parkingFee', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.pickupCharge', { currency })}
              value={form.pickupCharge}
              onChange={(value) => set('pickupCharge', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.dropOffCharge', { currency })}
              value={form.dropOffCharge}
              onChange={(value) => set('dropOffCharge', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.babySeatCharge', { currency })}
              value={form.babySeatCharge}
              onChange={(value) => set('babySeatCharge', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.insurance', { currency })}
              value={form.insurance}
              onChange={(value) => set('insurance', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.cardooAmount', { currency })}
              value={form.cardooAmount}
              onChange={(value) => set('cardooAmount', value)}
            />
            <MoneyField
              label={t('contracts.updateContract.additionalDriverCharge', { currency })}
              value={form.additionalDriverCharge}
              onChange={(value) => set('additionalDriverCharge', value)}
            />
          </FieldGrid>
          <Textarea
            label={t('contracts.updateContract.notes')}
            value={form.notes}
            onChange={(event) => set('notes', event.target.value)}
            rows={3}
          />
        </Section>

        <Section title={t('contracts.updateContract.sections.closing')}>
          <FieldGrid cols={3}>
            <Input
              label={t('contracts.updateContract.closingAt')}
              type="datetime-local"
              value={form.closingAt}
              onChange={(event) => set('closingAt', event.target.value)}
              dir="ltr"
            />
            <Input
              label={t('contracts.updateContract.fuelPercent')}
              value={form.fuelPercent}
              onChange={(event) => set('fuelPercent', event.target.value)}
              inputMode="numeric"
              numeric="integer"
              min={0}
              max={100}
              dir="ltr"
            />
            <div className="grid content-end gap-1">
              <p className="text-muted text-sm">{t('contracts.updateContract.closeHint')}</p>
              <p className="text-muted text-sm">{t('contracts.updateContract.returnVsCloseHint')}</p>
              {contract.vehicleReturn ? (
                <p className="text-muted text-sm">{t('contracts.updateContract.recoverAlreadyReturned')}</p>
              ) : (
                <p className="text-muted text-sm">{t('contracts.updateContract.recoverHint')}</p>
              )}
              {contract.status === 'completed' ? (
                <p className="text-muted text-sm">{t('contracts.updateContract.alreadyClosed')}</p>
              ) : null}
            </div>
          </FieldGrid>
          <div className="border-line bg-control/30 grid gap-2 rounded-xl border p-3">
            <SummaryRow
              label={t('contracts.updateContract.baseRental', { currency })}
              value={`${money(toNumber(baseRental))} ${currency}`}
            />
            <SummaryRow
              label={t('contracts.updateContract.taxVat', { currency })}
              value={`${money(toNumber(taxVat))} ${currency}`}
            />
            {form.includeExtraKm ? (
              <SummaryRow
                label={t('contracts.updateContract.extraKmCharges', { currency })}
                value={`${money(toNumber(form.extraKmCharges) + extraKmVat)} ${currency}`}
              />
            ) : null}
            <SummaryRow
              label={t('contracts.updateContract.total', { currency })}
              value={`${money(total)} ${currency}`}
              strong
            />
          </div>
        </Section>
      </form>
    </Modal>
  )
}
