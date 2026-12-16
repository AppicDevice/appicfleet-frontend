import { useEffect, useState } from 'react'
import { Wrench } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { FileField } from '@/features/contracts/components/ContractFormFields'
import { useGetVendorsQuery } from '@/features/procurement/api/procurementApi'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type { WorkOrderWriteBody } from '@/features/procurement/schemas/procurement.schema'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  onClose: () => void
  onSubmit: (body: WorkOrderWriteBody) => Promise<void>
  title?: string
}

const MAX_ATTACHMENT_BYTES = 5_000_000
const SUPPORTED_ATTACHMENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
])

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export function WorkOrderFormDialog({ open, onClose, onSubmit, title }: Props) {
  const { t, tm } = useTranslation()
  const options = useProcurementOptions()
  const vehiclesQuery = useGetVehiclesQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'available', sort: 'plateNumber', order: 'asc' },
    { skip: !open },
  )
  const vehicleOptions = (vehiclesQuery.data?.items ?? []).map((item) => ({
    value: item.id,
    label: [item.plateNumber, item.make, item.model].filter(Boolean).join(' · '),
  }))
  const vendorsQuery = useGetVendorsQuery(
    { page: 1, pageSize: API_MAX_PAGE_SIZE, status: 'active' },
    { skip: !open },
  )
  const vendorOptions = [
    { value: '', label: t('common.none') },
    ...(vendorsQuery.data?.items ?? []).map((item) => ({ value: item.id, label: item.name })),
  ]

  const [vehicleId, setVehicleId] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [serviceType, setServiceType] = useState('scheduled_maintenance')
  const [priority, setPriority] = useState('normal')
  const [description, setDescription] = useState('')
  const [estimatedCost, setEstimatedCost] = useState('0.00')
  const [notes, setNotes] = useState('')
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setVehicleId('')
    setVendorId('')
    setServiceType('scheduled_maintenance')
    setPriority('normal')
    setDescription('')
    setEstimatedCost('0.00')
    setNotes('')
    setAttachmentFiles([])
    setBusy(false)
    setError('')
  }, [open])

  const resetAndClose = () => {
    setError('')
    onClose()
  }

  const submit = async () => {
    setError('')
    if (!vehicleId || !description.trim()) {
      setError(t('procurement.form.required'))
      return
    }
    if (
      attachmentFiles.some(
        (file) => !SUPPORTED_ATTACHMENT_TYPES.has(file.type) || file.size > MAX_ATTACHMENT_BYTES,
      )
    ) {
      setError(t('procurement.form.fileTypeOrSize'))
      return
    }
    setBusy(true)
    try {
      const attachments =
        attachmentFiles.length > 0
          ? await Promise.all(
              attachmentFiles.map(async (file) => ({
                fileName: file.name,
                dataUrl: await fileToDataUrl(file),
                mimeType: file.type || undefined,
              })),
            )
          : undefined
      await onSubmit({
        vehicleId,
        vendorId: vendorId || undefined,
        serviceType,
        priority,
        description: description.trim(),
        estimatedCost,
        notes: notes.trim() || undefined,
        attachments,
      })
      resetAndClose()
    } catch (caught) {
      const normalized = normalizeApiError(caught)
      const fieldMessage = normalized.fieldErrors
        ? Object.values(normalized.fieldErrors).find(Boolean)
        : undefined
      setError(
        fieldMessage ||
          (normalized.message ? tm(normalized.message) : undefined) ||
          t('procurement.form.saveFailed'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={title ?? t('procurement.service.createTitle')}
      onClose={resetAndClose}
      size="medium"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={resetAndClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="work-order-form" loading={busy}>
            <Wrench className="size-4" strokeWidth={2} aria-hidden />
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <form
        id="work-order-form"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Select
            label={t('procurement.fields.vehicle')}
            value={vehicleId}
            onChange={(event) => setVehicleId(event.target.value)}
            options={[{ value: '', label: t('procurement.fields.vehicle') }, ...vehicleOptions]}
            required
          />
          <Select
            label={t('procurement.fields.vendor')}
            value={vendorId}
            onChange={(event) => setVendorId(event.target.value)}
            options={vendorOptions}
          />
          <Select
            label={t('procurement.fields.serviceType')}
            value={serviceType}
            onChange={(event) => setServiceType(event.target.value)}
            options={options.serviceTypeOptions}
            required
          />
          <Select
            label={t('procurement.fields.priority')}
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            options={options.priorityOptions}
          />
          <Input
            label={t('procurement.fields.estimatedCost')}
            value={estimatedCost}
            onChange={(event) => setEstimatedCost(event.target.value)}
            numeric="decimal"
            dir="ltr"
          />
          <Input
            className="md:col-span-2"
            label={t('procurement.fields.description')}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
          />
          <Textarea
            className="md:col-span-2"
            label={t('procurement.fields.notes')}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="md:col-span-2">
            <FileField
              label={t('procurement.fields.attachments')}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              files={attachmentFiles}
              onChange={setAttachmentFiles}
            />
          </div>
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </form>
    </Modal>
  )
}
