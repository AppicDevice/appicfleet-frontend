import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { usePreviewMulkiyaOcrMutation } from '@/features/contracts/api/contractsApi'
import {
  base64ToFile,
  CONTRACT_OCR_MAX_BYTES,
  readBlobBase64,
  resolveCaptureMime,
} from '@/features/contracts/utils/contractDocumentCapture'
import {
  mulkiyaOcrHasVehicleCore,
  type MulkiyaOcrField,
} from '@/features/contracts/utils/mulkiyaOcrApply'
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
  onClose: () => void
  onApply: (result: { fields: MulkiyaOcrField[] }) => void
}

export function MulkiyaOcrDialog({ open, onClose, onApply }: Props) {
  const { t, tm } = useTranslation()
  const fileInputId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [front, setFront] = useState<Chosen | null>(null)
  const [back, setBack] = useState<Chosen | null>(null)
  const [step, setStep] = useState<Side>('front')
  const [cameraLive, setCameraLive] = useState(false)
  const [cameraError, setCameraError] = useState<'denied' | 'unsupported' | 'unavailable' | null>(
    null,
  )
  const [error, setError] = useState<string>()
  const [previewOcr, previewState] = usePreviewMulkiyaOcrMutation()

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

  const assignSide = (side: Side, next: Chosen) => {
    if (side === 'front') {
      setFront((current) => {
        revokeChosen(current)
        return next
      })
      setStep('back')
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
      setError(t('contracts.mulkiyaOcr.invalidType'))
      return
    }
    try {
      const chosen = await toChosen(file, file.name, mimeType)
      assignSide(step, chosen)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.mulkiyaOcr.tooLarge')
          : reason === 'empty'
            ? t('contracts.mulkiyaOcr.emptyFile')
            : t('contracts.mulkiyaOcr.readFailed'),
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
    try {
      const chosen = await toChosen(blob, `mulkiya-${step}-${Date.now()}.jpg`, 'image/jpeg')
      assignSide(step, chosen)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.mulkiyaOcr.tooLarge')
          : reason === 'empty'
            ? t('contracts.mulkiyaOcr.emptyFile')
            : t('contracts.mulkiyaOcr.readFailed'),
      )
    }
  }

  const retakeSide = (side: Side) => {
    if (side === 'front') {
      setFront((current) => {
        revokeChosen(current)
        return null
      })
      setBack((current) => {
        revokeChosen(current)
        return null
      })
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
      setError(t('contracts.mulkiyaOcr.frontRequired'))
      setStep('front')
      return
    }
    setError(undefined)
    try {
      const result = await previewOcr({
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

      if (!mulkiyaOcrHasVehicleCore(result.fields)) {
        setError(
          result.warning
            ? tm(result.warning)
            : t('contracts.mulkiyaOcr.readFailedFields'),
        )
        return
      }

      onApply({ fields: result.fields })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  const canSubmit = Boolean(front)

  return (
    <Modal
      open={open}
      size="wide"
      title={t('contracts.mulkiyaOcr.title')}
      description={t('contracts.mulkiyaOcr.description')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        {cameraError ? (
          <Alert tone="warning">{t(`customers.documents.camera.${cameraError}`)}</Alert>
        ) : null}
        {!back && front ? (
          <Alert tone="info">{t('contracts.mulkiyaOcr.backRecommended')}</Alert>
        ) : null}

        <p className="text-ink text-sm font-medium">
          {t('contracts.mulkiyaOcr.stepProgress', { step: step === 'front' ? '1' : '2' })}
        </p>

        <div
          className="border-line grid gap-3 rounded-xl border border-dashed p-4"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = event.dataTransfer.files[0]
            if (file) void acceptOneFile(file)
          }}
        >
          <p className="text-ink text-sm font-medium">
            {step === 'front'
              ? t('contracts.mulkiyaOcr.frontTitle')
              : t('contracts.mulkiyaOcr.backTitle')}
          </p>
          <p className="text-muted text-sm">
            {step === 'front'
              ? t('contracts.mulkiyaOcr.frontHint')
              : t('contracts.mulkiyaOcr.backHint')}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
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
              {step === 'front'
                ? t('contracts.mulkiyaOcr.browseFront')
                : t('contracts.mulkiyaOcr.browseBack')}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void openCamera()}>
              {t('contracts.mulkiyaOcr.openCamera')}
            </Button>
            {front && step === 'front' ? (
              <Button type="button" variant="secondary" onClick={() => setStep('back')}>
                {t('contracts.mulkiyaOcr.skipToBack')}
              </Button>
            ) : null}
            {front || back ? (
              <Button type="button" variant="secondary" onClick={startOver}>
                {t('contracts.mulkiyaOcr.startOver')}
              </Button>
            ) : null}
          </div>
        </div>

        {cameraLive ? (
          <div className="grid gap-3">
            <p className="text-muted text-sm">
              {step === 'front'
                ? t('contracts.mulkiyaOcr.capturingFront')
                : t('contracts.mulkiyaOcr.capturingBack')}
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
                  ? t('contracts.mulkiyaOcr.captureFront')
                  : t('contracts.mulkiyaOcr.captureBack')}
              </Button>
              <Button type="button" variant="secondary" onClick={stopCamera}>
                {t('contracts.mulkiyaOcr.closeCamera')}
              </Button>
            </div>
          </div>
        ) : null}

        {(front || back) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <p className="text-muted text-xs font-medium">{t('contracts.mulkiyaOcr.frontLabel')}</p>
              {front?.previewUrl ? (
                <img
                  src={front.previewUrl}
                  alt={t('contracts.mulkiyaOcr.frontPreviewAlt')}
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              ) : (
                <p className="text-muted text-sm">{t('contracts.mulkiyaOcr.waitingFront')}</p>
              )}
              {front ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-fit"
                  onClick={() => retakeSide('front')}
                >
                  {t('contracts.mulkiyaOcr.retakeFront')}
                </Button>
              ) : null}
            </div>
            <div className="grid gap-2">
              <p className="text-muted text-xs font-medium">
                {t('contracts.mulkiyaOcr.backLabel')}{' '}
                <span className="font-normal">({t('contracts.mulkiyaOcr.optional')})</span>
              </p>
              {back?.previewUrl ? (
                <img
                  src={back.previewUrl}
                  alt={t('contracts.mulkiyaOcr.backPreviewAlt')}
                  className="max-h-40 w-full rounded-xl object-contain"
                />
              ) : (
                <p className="text-muted text-sm">
                  {front
                    ? t('contracts.mulkiyaOcr.waitingBack')
                    : t('contracts.mulkiyaOcr.waitingBackLater')}
                </p>
              )}
              {back ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-fit"
                  onClick={() => retakeSide('back')}
                >
                  {t('contracts.mulkiyaOcr.retakeBack')}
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
            {previewState.isLoading
              ? t('contracts.mulkiyaOcr.scanning')
              : t('contracts.mulkiyaOcr.apply')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
