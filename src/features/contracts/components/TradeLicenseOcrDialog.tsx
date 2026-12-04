import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { usePreviewTradeLicenseOcrMutation } from '@/features/contracts/api/contractsApi'
import {
  base64ToFile,
  CONTRACT_OCR_MAX_BYTES,
  readBlobBase64,
  resolveCaptureMime,
} from '@/features/contracts/utils/contractDocumentCapture'
import {
  tradeLicenseOcrHasCore,
  type TradeLicenseOcrField,
} from '@/features/contracts/utils/tradeLicenseOcrApply'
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
  onApply: (result: { fields: TradeLicenseOcrField[] }) => void
}

/** Single-image OCR dialog for Dubai / UAE commercial (trade) licenses. */
export function TradeLicenseOcrDialog({ open, onClose, onApply }: Props) {
  const { t, tm } = useTranslation()
  const fileInputId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [cameraLive, setCameraLive] = useState(false)
  const [cameraError, setCameraError] = useState<'denied' | 'unsupported' | 'unavailable' | null>(
    null,
  )
  const [error, setError] = useState<string>()
  const [previewOcr, previewState] = usePreviewTradeLicenseOcrMutation()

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

  const assignImage = (next: Chosen) => {
    setChosen((current) => {
      revokeChosen(current)
      return next
    })
    setError(undefined)
    stopCamera()
  }

  const acceptOneFile = async (file: File) => {
    const mimeType = resolveCaptureMime(file)
    if (!mimeType || mimeType === 'application/pdf') {
      setError(t('contracts.tradeLicenseOcr.invalidType'))
      return
    }
    try {
      const next = await toChosen(file, file.name, mimeType)
      assignImage(next)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.tradeLicenseOcr.tooLarge')
          : reason === 'empty'
            ? t('contracts.tradeLicenseOcr.emptyFile')
            : t('contracts.tradeLicenseOcr.readFailed'),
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
      const next = await toChosen(blob, `trade-license-${Date.now()}.jpg`, 'image/jpeg')
      assignImage(next)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : ''
      setError(
        reason === 'tooLarge'
          ? t('contracts.tradeLicenseOcr.tooLarge')
          : reason === 'empty'
            ? t('contracts.tradeLicenseOcr.emptyFile')
            : t('contracts.tradeLicenseOcr.readFailed'),
      )
    }
  }

  const clearImage = () => {
    stopCamera()
    setChosen((current) => {
      revokeChosen(current)
      return null
    })
    setError(undefined)
  }

  const onSubmit = async () => {
    if (!chosen) {
      setError(t('contracts.tradeLicenseOcr.imageRequired'))
      return
    }
    setError(undefined)
    try {
      const result = await previewOcr({
        image: {
          filename: chosen.filename,
          mimeType: chosen.mimeType,
          contentBase64: chosen.contentBase64,
        },
      }).unwrap()

      if (!tradeLicenseOcrHasCore(result.fields)) {
        setError(
          result.warning
            ? tm(result.warning)
            : t('contracts.tradeLicenseOcr.readFailedFields'),
        )
        return
      }

      onApply({ fields: result.fields })
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  return (
    <Modal
      open={open}
      size="medium"
      title={t('contracts.tradeLicenseOcr.title')}
      description={t('contracts.tradeLicenseOcr.description')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        {cameraError ? (
          <Alert tone="warning">{t(`customers.documents.camera.${cameraError}`)}</Alert>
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
          <p className="text-ink text-sm font-medium">{t('contracts.tradeLicenseOcr.captureTitle')}</p>
          <p className="text-muted text-sm">{t('contracts.tradeLicenseOcr.captureHint')}</p>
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
              {t('contracts.tradeLicenseOcr.browse')}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void openCamera()}>
              {t('contracts.tradeLicenseOcr.openCamera')}
            </Button>
            {chosen ? (
              <Button type="button" variant="secondary" onClick={clearImage}>
                {t('contracts.tradeLicenseOcr.clear')}
              </Button>
            ) : null}
          </div>
        </div>

        {cameraLive ? (
          <div className="grid gap-3">
            <p className="text-muted text-sm">{t('contracts.tradeLicenseOcr.capturing')}</p>
            <video
              ref={videoRef}
              className="bg-ink max-h-80 w-full rounded-xl object-contain"
              autoPlay
              playsInline
              muted
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void captureFrame()}>
                {t('contracts.tradeLicenseOcr.capture')}
              </Button>
              <Button type="button" variant="secondary" onClick={stopCamera}>
                {t('contracts.tradeLicenseOcr.closeCamera')}
              </Button>
            </div>
          </div>
        ) : null}

        {chosen?.previewUrl ? (
          <div className="grid gap-2">
            <p className="text-muted text-xs font-medium">{t('contracts.tradeLicenseOcr.previewLabel')}</p>
            <img
              src={chosen.previewUrl}
              alt={t('contracts.tradeLicenseOcr.previewAlt')}
              className="max-h-56 w-full rounded-xl object-contain"
            />
          </div>
        ) : null}

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose} disabled={previewState.isLoading}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            loading={previewState.isLoading}
            disabled={!chosen}
            onClick={() => void onSubmit()}
          >
            {previewState.isLoading
              ? t('contracts.tradeLicenseOcr.scanning')
              : t('contracts.tradeLicenseOcr.apply')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
