import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { usePreviewExpenseDocumentOcrMutation } from '@/features/procurement/api/procurementApi'
import type {
  ExpenseOcrApplyResult,
  ExpenseOcrField,
  ExpenseOcrType,
} from '@/features/procurement/utils/expenseOcrApply'
import { applyExpenseOcrFields } from '@/features/procurement/utils/expenseOcrApply'
import {
  base64ToFile,
  CONTRACT_OCR_MAX_BYTES,
  readBlobBase64,
  resolveCaptureMime,
} from '@/features/contracts/utils/contractDocumentCapture'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Chosen = {
  filename: string
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
  contentBase64: string
  previewUrl?: string
  file: File
}

type Props = {
  open: boolean
  onClose: () => void
  onApply: (result: ExpenseOcrApplyResult & { imageFile: File; fields: ExpenseOcrField[] }) => void
}

const TYPE_OPTIONS: Array<{ value: ExpenseOcrType; enabled: boolean }> = [
  { value: 'parking', enabled: true },
  { value: 'vehicle_service', enabled: true },
  { value: 'fuel', enabled: true },
]

export function ExpenseOcrDialog({ open, onClose, onApply }: Props) {
  const { t } = useTranslation()
  const fileInputId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [expenseType, setExpenseType] = useState<ExpenseOcrType>('parking')
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [cameraLive, setCameraLive] = useState(false)
  const [cameraError, setCameraError] = useState<'denied' | 'unsupported' | 'unavailable' | null>(
    null,
  )
  const [error, setError] = useState<string>()
  const [warning, setWarning] = useState<string>()
  const [previewOcr, previewState] = usePreviewExpenseDocumentOcrMutation()

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraLive(false)
  }

  const revokeChosen = (item: Chosen | null) => {
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl)
  }

  useEffect(() => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!cameraLive || !video || !stream) return
    video.srcObject = stream
    void video.play().catch(() => undefined)
  }, [cameraLive])

  useEffect(() => {
    if (!open) {
      stopCamera()
      setChosen((current) => {
        revokeChosen(current)
        return null
      })
      setExpenseType('parking')
      setError(undefined)
      setWarning(undefined)
      setCameraError(null)
      return
    }
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [open])

  const toChosen = async (
    blob: Blob,
    filename: string,
    mimeType: Chosen['mimeType'],
  ): Promise<Chosen> => {
    if (blob.size <= 0) throw new Error('empty')
    if (blob.size > CONTRACT_OCR_MAX_BYTES) throw new Error('tooLarge')
    const contentBase64 = await readBlobBase64(blob)
    const file = blob instanceof File ? blob : base64ToFile(contentBase64, filename, mimeType)
    return {
      filename,
      mimeType,
      contentBase64,
      previewUrl: mimeType.startsWith('image/') ? URL.createObjectURL(blob) : undefined,
      file,
    }
  }

  const assignImage = (next: Chosen) => {
    setChosen((current) => {
      revokeChosen(current)
      return next
    })
    setError(undefined)
    setWarning(undefined)
  }

  const onPickFile = async (fileList: FileList | null) => {
    const file = fileList?.[0]
    if (!file) return
    const mime = resolveCaptureMime(file)
    if (!mime) {
      setError(t('procurement.ocr.invalidType'))
      return
    }
    try {
      assignImage(await toChosen(file, file.name || `expense.${mime.split('/')[1]}`, mime))
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : ''
      setError(
        code === 'tooLarge'
          ? t('procurement.ocr.tooLarge')
          : code === 'empty'
            ? t('procurement.ocr.emptyFile')
            : t('procurement.ocr.readFailed'),
      )
    }
  }

  const openCamera = async () => {
    setCameraError(null)
    setError(undefined)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('unsupported')
      return
    }
    try {
      stopCamera()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      setCameraLive(true)
    } catch (caught) {
      const name = caught instanceof DOMException ? caught.name : ''
      setCameraError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable')
    }
  }

  const capturePhoto = async () => {
    const video = videoRef.current
    if (!video || !cameraLive) return
    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) return
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((value) => resolve(value), 'image/jpeg', 0.92),
    )
    if (!blob) {
      setError(t('procurement.ocr.readFailed'))
      return
    }
    try {
      assignImage(await toChosen(blob, `parking-${Date.now()}.jpg`, 'image/jpeg'))
      stopCamera()
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : ''
      setError(
        code === 'tooLarge'
          ? t('procurement.ocr.tooLarge')
          : code === 'empty'
            ? t('procurement.ocr.emptyFile')
            : t('procurement.ocr.readFailed'),
      )
    }
  }

  const runScan = async () => {
    if (!chosen) {
      setError(t('procurement.ocr.imageRequired'))
      return
    }
    if (
      expenseType !== 'parking' &&
      expenseType !== 'vehicle_service' &&
      expenseType !== 'fuel'
    ) {
      setError(t('procurement.ocr.typeNotReady'))
      return
    }
    setError(undefined)
    setWarning(undefined)
    try {
      const result = await previewOcr({
        expenseType,
        image: {
          filename: chosen.filename,
          mimeType: chosen.mimeType,
          contentBase64: chosen.contentBase64,
        },
      }).unwrap()
      if (result.warning) setWarning(result.warning)
      if (!result.fields.length) {
        setError(result.warning || t('procurement.ocr.noFields'))
        return
      }
      const applied = applyExpenseOcrFields(expenseType, result.fields)
      onApply({ ...applied, imageFile: chosen.file, fields: result.fields })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message || t('procurement.ocr.scanFailed'))
    }
  }

  const typeOptions = TYPE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.enabled
      ? t(`procurement.ocr.types.${option.value}`)
      : `${t(`procurement.ocr.types.${option.value}`)} (${t('procurement.ocr.comingSoon')})`,
  }))

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="medium"
      title={t('procurement.ocr.title')}
      description={t('procurement.ocr.description')}
    >
      <div className="grid gap-4 pb-2">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {warning && !error ? <Alert tone="warning">{warning}</Alert> : null}
        {cameraError === 'denied' ? <Alert tone="danger">{t('procurement.ocr.cameraDenied')}</Alert> : null}
        {cameraError === 'unsupported' ? (
          <Alert tone="danger">{t('procurement.ocr.cameraUnsupported')}</Alert>
        ) : null}
        {cameraError === 'unavailable' ? (
          <Alert tone="danger">{t('procurement.ocr.cameraUnavailable')}</Alert>
        ) : null}

        <Select
          label={t('procurement.ocr.expenseType')}
          value={expenseType}
          onChange={(event) => {
            const next = event.target.value as ExpenseOcrType
            const enabled = TYPE_OPTIONS.find((item) => item.value === next)?.enabled
            if (!enabled) {
              setError(t('procurement.ocr.typeNotReady'))
              return
            }
            setExpenseType(next)
            setError(undefined)
          }}
          options={typeOptions}
        />

        <div className="grid gap-2">
          <p className="text-sm font-medium">{t('procurement.ocr.receiptImage')}</p>
          <p className="text-muted text-xs">
            {expenseType === 'fuel'
              ? t('procurement.ocr.fuelHint')
              : expenseType === 'vehicle_service'
                ? t('procurement.ocr.vehicleServiceHint')
                : t('procurement.ocr.parkingHint')}
          </p>
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor={fileInputId}
              className="border-line bg-surface text-ink hover:bg-control inline-flex h-10 cursor-pointer items-center rounded-xl border px-3 text-sm font-medium"
            >
              {t('procurement.ocr.browse')}
            </label>
            <Button type="button" variant="secondary" onClick={() => void openCamera()}>
              {t('procurement.ocr.openCamera')}
            </Button>
            {chosen ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setChosen((current) => {
                    revokeChosen(current)
                    return null
                  })
                }}
              >
                {t('procurement.ocr.retake')}
              </Button>
            ) : null}
          </div>
          <input
            id={fileInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            onChange={(event) => {
              void onPickFile(event.target.files)
              event.target.value = ''
            }}
          />
          {chosen?.previewUrl ? (
            <img
              src={chosen.previewUrl}
              alt={t('procurement.ocr.previewAlt')}
              className="border-line mx-auto max-h-40 w-auto max-w-full rounded-xl border object-contain"
            />
          ) : (
            <div className="border-line text-muted grid h-28 place-items-center rounded-xl border border-dashed text-sm">
              {t('procurement.ocr.waitingImage')}
            </div>
          )}
        </div>

        {cameraLive ? (
          <div className="grid gap-2">
            <p className="text-muted text-sm">{t('procurement.ocr.capturing')}</p>
            <video
              ref={videoRef}
              className="border-line mx-auto max-h-48 w-full max-w-md rounded-xl border object-cover"
              playsInline
              muted
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void capturePhoto()}>
                {t('procurement.ocr.capture')}
              </Button>
              <Button type="button" variant="ghost" onClick={stopCamera}>
                {t('procurement.ocr.closeCamera')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-line bg-surface sticky bottom-0 z-10 -mx-5 mt-3 border-t px-5 pt-3 pb-1">
        <ModalActions className="mt-0">
          <Button type="button" variant="ghost" onClick={onClose} disabled={previewState.isLoading}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            onClick={() => void runScan()}
            loading={previewState.isLoading}
            disabled={!chosen || previewState.isLoading}
          >
            {t('procurement.ocr.scanAndFill')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
