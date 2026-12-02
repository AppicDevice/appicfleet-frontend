import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { usePreviewContractDocumentOcrMutation } from '@/features/contracts/api/contractsApi'
import {
  base64ToFile,
  CONTRACT_OCR_MAX_BYTES,
  readBlobBase64,
  resolveCaptureMime,
} from '@/features/contracts/utils/contractDocumentCapture'
import type { ContractOcrField, ContractOcrKind } from '@/features/contracts/utils/contractOcrApply'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Chosen = {
  filename: string
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
  contentBase64: string
  previewUrl?: string
  file: File
}

type Side = 'front' | 'back'

type Props = {
  open: boolean
  kind: ContractOcrKind
  onClose: () => void
  onApply: (result: {
    kind: ContractOcrKind
    detectedType: string
    fields: ContractOcrField[]
    frontFile: File
    backFile?: File
  }) => void
}

export function ContractDocumentOcrDialog({ open, kind, onClose, onApply }: Props) {
  const { t, tm } = useTranslation()
  const fileInputId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const isLicense = kind === 'license'
  const backRequired = !isLicense
  const [documentType, setDocumentType] = useState(
    isLicense ? 'driving_license' : 'emirates_id',
  )
  const [front, setFront] = useState<Chosen | null>(null)
  const [back, setBack] = useState<Chosen | null>(null)
  const [step, setStep] = useState<Side>('front')
  const [cameraLive, setCameraLive] = useState(false)
  const [cameraError, setCameraError] = useState<'denied' | 'unsupported' | 'unavailable' | null>(
    null,
  )
  const [error, setError] = useState<string>()
  const [previewOcr, previewState] = usePreviewContractDocumentOcrMutation()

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
      setFront((current) => {
        revokeChosen(current)
        return null
      })
      setBack((current) => {
        revokeChosen(current)
        return null
      })
      setStep('front')
      setError(undefined)
      setCameraError(null)
      setDocumentType(kind === 'license' ? 'driving_license' : 'emirates_id')
      return
    }
    setDocumentType(kind === 'license' ? 'driving_license' : 'emirates_id')
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [open, kind])

  const toChosen = async (
    blob: Blob,
    filename: string,
    mimeType: Chosen['mimeType'],
  ): Promise<Chosen> => {
    if (blob.size <= 0) throw new Error('empty')
    if (blob.size > CONTRACT_OCR_MAX_BYTES) throw new Error('tooLarge')
    const contentBase64 = await readBlobBase64(blob)
    const file =
      blob instanceof File ? blob : base64ToFile(contentBase64, filename, mimeType)
    return {
      filename,
      mimeType,
      contentBase64,
      previewUrl: mimeType.startsWith('image/') ? URL.createObjectURL(blob) : undefined,
      file,
    }
  }

  const assignSide = (side: Side, next: Chosen) => {
    if (side === 'front') {
      setFront((current) => {
        revokeChosen(current)
        return next
      })
      // Identity always continues to back; licence stays on front (back is optional).
      if (backRequired) setStep('back')
    } else {
      setBack((current) => {
        revokeChosen(current)
        return next
      })
    }
    setError(undefined)
    stopCamera()
  }

  const acceptOneFile = async (file: File) => {
    const mimeType = resolveCaptureMime(file)
    if (!mimeType) {
      setError(t('contracts.ocr.invalidType'))
      return
    }
    try {
      const chosen = await toChosen(file, file.name, mimeType)
      assignSide(step, chosen)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.ocr.tooLarge')
          : reason === 'empty'
            ? t('contracts.ocr.emptyFile')
            : t('contracts.ocr.readFailed'),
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
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      })
      streamRef.current = stream
      setCameraLive(true)
    } catch (caught) {
      const name = caught instanceof DOMException ? caught.name : ''
      setCameraError(
        name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'unavailable',
      )
    }
  }

  const captureFrame = async () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) {
      setCameraError('unavailable')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setCameraError('unavailable')
      return
    }
    context.drawImage(video, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    )
    if (!blob) {
      setCameraError('unavailable')
      return
    }
    const basename =
      kind === 'license'
        ? `driving-license-${step}`
        : documentType === 'passport'
          ? `passport-${step}`
          : `emirates-id-${step}`
    try {
      const chosen = await toChosen(blob, `${basename}-${Date.now()}.jpg`, 'image/jpeg')
      assignSide(step, chosen)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.ocr.tooLarge')
          : reason === 'empty'
            ? t('contracts.ocr.emptyFile')
            : t('contracts.ocr.readFailed'),
      )
    }
  }

  const retakeSide = (side: Side) => {
    if (side === 'front') {
      setFront((current) => {
        revokeChosen(current)
        return null
      })
      if (backRequired) {
        setBack((current) => {
          revokeChosen(current)
          return null
        })
      }
      setStep('front')
    } else {
      setBack((current) => {
        revokeChosen(current)
        return null
      })
      setStep('back')
    }
    setError(undefined)
    void openCamera()
  }

  const startOver = () => {
    stopCamera()
    setFront((current) => {
      revokeChosen(current)
      return null
    })
    setBack((current) => {
      revokeChosen(current)
      return null
    })
    setStep('front')
    setError(undefined)
  }

  const onSubmit = async () => {
    if (!front) {
      setError(t('contracts.ocr.frontRequired'))
      setStep('front')
      return
    }
    if (backRequired && !back) {
      setError(t('contracts.ocr.backRequired'))
      setStep('back')
      return
    }
    setError(undefined)
    try {
      const result = await previewOcr({
        documentTypeHint: documentType,
        front: {
          filename: front.filename,
          mimeType: front.mimeType,
          contentBase64: front.contentBase64,
        },
        ...(back
          ? {
              back: {
                filename: back.filename,
                mimeType: back.mimeType,
                contentBase64: back.contentBase64,
              },
            }
          : {}),
      }).unwrap()
      const hasLicenseCore =
        kind !== 'license' ||
        result.fields.some(
          (field) =>
            field.key === 'documentNumber' ||
            field.key === 'issueDate' ||
            field.key === 'expiryDate',
        )
      if (!hasLicenseCore) {
        setError(
          result.warning === 'image_too_small'
            ? t('contracts.ocr.licenseImageTooSmall', {
                width: String(result.imageWidth ?? 0),
              })
            : t('contracts.ocr.licenseReadFailed'),
        )
        return
      }
      onApply({
        kind,
        detectedType: result.detectedType || documentType,
        fields: result.fields,
        frontFile: front.file,
        backFile: back?.file,
      })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  const typeOptions =
    kind === 'license'
      ? [{ value: 'driving_license', label: t('customers.fileTypes.driving_license') }]
      : [
          { value: 'emirates_id', label: t('customers.fileTypes.emirates_id') },
          { value: 'passport', label: t('customers.fileTypes.passport') },
        ]

  const canSubmit = Boolean(front && (back || !backRequired))
  const stepTitle = isLicense
    ? step === 'front'
      ? t('contracts.ocr.licenseFrontTitle')
      : t('contracts.ocr.licenseBackTitle')
    : step === 'front'
      ? t('contracts.ocr.stepFrontTitle')
      : t('contracts.ocr.stepBackTitle')
  const stepHint = isLicense
    ? step === 'front'
      ? t('contracts.ocr.licenseFrontHint')
      : t('contracts.ocr.licenseBackHint')
    : step === 'front'
      ? t('contracts.ocr.stepFrontHint')
      : t('contracts.ocr.stepBackHint')

  return (
    <Modal
      open={open}
      size="wide"
      title={
        kind === 'license' ? t('contracts.ocr.licenseTitle') : t('contracts.ocr.identityTitle')
      }
      description={
        isLicense ? t('contracts.ocr.licenseDescription') : t('contracts.ocr.description')
      }
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        {cameraError ? (
          <Alert tone="warning">{t(`customers.documents.camera.${cameraError}`)}</Alert>
        ) : null}

        <Select
          label={t('contracts.ocr.documentType')}
          required
          value={documentType}
          onChange={(event) => setDocumentType(event.target.value)}
          options={typeOptions}
        />

        {!isLicense ? (
          <p className="text-ink text-sm font-medium">
            {t('contracts.ocr.stepProgress', { step: step === 'front' ? '1' : '2' })}
          </p>
        ) : null}

        <div
          className="border-line grid gap-3 rounded-xl border border-dashed p-4"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = event.dataTransfer.files[0]
            if (file) void acceptOneFile(file)
          }}
        >
          <p className="text-ink text-sm font-medium">{stepTitle}</p>
          <p className="text-muted text-sm">{stepHint}</p>
          <div className="flex flex-wrap gap-2">
            <input
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void acceptOneFile(file)
                event.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => document.getElementById(fileInputId)?.click()}
            >
              {step === 'front' ? t('contracts.ocr.browseFront') : t('contracts.ocr.browseBack')}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void openCamera()}>
              {t('contracts.ocr.openCamera')}
            </Button>
            {isLicense && front && step === 'front' ? (
              <Button type="button" variant="secondary" onClick={() => setStep('back')}>
                {t('contracts.ocr.addBackOptional')}
              </Button>
            ) : null}
            {front || back ? (
              <Button type="button" variant="secondary" onClick={startOver}>
                {t('contracts.ocr.startOver')}
              </Button>
            ) : null}
          </div>
        </div>

        {cameraLive ? (
          <div className="grid gap-3">
            <p className="text-muted text-sm">
              {step === 'front'
                ? t('contracts.ocr.capturingFront')
                : t('contracts.ocr.capturingBack')}
            </p>
            <video
              ref={videoRef}
              className="bg-ink max-h-80 w-full rounded-xl object-contain"
              autoPlay
              playsInline
              muted
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void captureFrame()}>
                {step === 'front'
                  ? t('contracts.ocr.captureFront')
                  : t('contracts.ocr.captureBack')}
              </Button>
              <Button type="button" variant="secondary" onClick={stopCamera}>
                {t('contracts.ocr.closeCamera')}
              </Button>
            </div>
          </div>
        ) : null}

        {(front || back) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <p className="text-muted text-xs font-medium">{t('contracts.ocr.frontLabel')}</p>
              {front?.previewUrl ? (
                <img
                  src={front.previewUrl}
                  alt={t('contracts.ocr.frontPreviewAlt')}
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              ) : (
                <p className="text-muted text-sm">{t('contracts.ocr.waitingFront')}</p>
              )}
              {front ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-fit"
                  onClick={() => retakeSide('front')}
                >
                  {t('contracts.ocr.retakeFront')}
                </Button>
              ) : null}
            </div>
            <div className="grid gap-2">
              <p className="text-muted text-xs font-medium">
                {t('contracts.ocr.backLabel')}
                {isLicense ? ` (${t('contracts.ocr.optional')})` : null}
              </p>
              {back?.previewUrl ? (
                <img
                  src={back.previewUrl}
                  alt={t('contracts.ocr.backPreviewAlt')}
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              ) : (
                <p className="text-muted text-sm">
                  {isLicense
                    ? t('contracts.ocr.waitingBackOptional')
                    : front
                      ? t('contracts.ocr.waitingBack')
                      : t('contracts.ocr.waitingBackLater')}
                </p>
              )}
              {back ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-fit"
                  onClick={() => retakeSide('back')}
                >
                  {t('contracts.ocr.retakeBack')}
                </Button>
              ) : null}
            </div>
          </div>
        )}

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={previewState.isLoading}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            loading={previewState.isLoading}
            disabled={!canSubmit}
            onClick={() => void onSubmit()}
          >
            {previewState.isLoading ? t('contracts.ocr.scanning') : t('contracts.ocr.apply')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
