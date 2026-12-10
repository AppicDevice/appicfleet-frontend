import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { useCreateContractDamageMutation } from '@/features/contracts/api/contractsApi'
import type { DamageDirection, DamagePartType } from '@/features/contracts/constants/damageParts'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { fileToBase64 } from '@/utils/file'

export function DamageReportModal({
  open,
  contractId,
  partType,
  onClose,
  onSaved,
}: {
  open: boolean
  contractId: string
  partType: DamagePartType | null
  onClose: () => void
  onSaved: () => void
}) {
  const { t, tm } = useTranslation()
  const [createDamage, state] = useCreateContractDamageMutation()
  const [direction, setDirection] = useState<DamageDirection>('in')
  const [description, setDescription] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [file, setFile] = useState<File>()
  const [error, setError] = useState<string>()
  const [cameraOpen, setCameraOpen] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setDirection('in')
    setDescription('')
    setError(undefined)
    setCameraOpen(false)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(undefined)
    setFile(undefined)
  }, [open, partType])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [previewUrl])

  async function startCamera() {
    setError(undefined)
    try {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOpen(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      })
    } catch {
      setError(t('contracts.damages.cameraDenied'))
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOpen(false)
  }

  function capturePhoto() {
    const video = videoRef.current
    if (!video) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const captured = new File([blob], `damage-${Date.now()}.jpg`, { type: 'image/jpeg' })
        if (previewUrl) URL.revokeObjectURL(previewUrl)
        setFile(captured)
        setPreviewUrl(URL.createObjectURL(captured))
        stopCamera()
      },
      'image/jpeg',
      0.9,
    )
  }

  function onPickFile(next: File | undefined) {
    if (!next) return
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setFile(next)
    setPreviewUrl(URL.createObjectURL(next))
  }

  async function onSave() {
    if (!partType) return
    setError(undefined)
    if (!file) {
      setError(t('contracts.damages.imageRequired'))
      return
    }
    if (!description.trim()) {
      setError(t('contracts.damages.descriptionRequired'))
      return
    }
    try {
      const contentBase64 = await fileToBase64(file)
      await createDamage({
        id: contractId,
        body: {
          direction,
          partType,
          description: description.trim(),
          filename: file.name,
          mimeType: (file.type || 'image/jpeg') as 'image/jpeg' | 'image/png' | 'image/webp',
          contentBase64,
        },
      }).unwrap()
      onSaved()
      onClose()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  if (!partType) return null

  return (
    <Modal
      open={open}
      size="medium"
      title={t('contracts.damages.reportTitle')}
      description={t(`contracts.damages.parts.${partType}` as MessageKey)}
      onClose={() => {
        stopCamera()
        onClose()
      }}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <Select
          label={t('contracts.damages.direction')}
          value={direction}
          onChange={(event) => setDirection(event.target.value as DamageDirection)}
          options={[
            { value: 'in', label: t('contracts.damages.directionIn') },
            { value: 'out', label: t('contracts.damages.directionOut') },
          ]}
        />
        <div className="grid gap-2">
          <p className="text-ink text-sm font-medium">{t('contracts.damages.image')}</p>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={t('contracts.damages.image')}
              className="border-line max-h-48 w-full rounded-xl border object-contain"
            />
          ) : null}
          {cameraOpen ? (
            <div className="grid gap-2">
              <video ref={videoRef} className="border-line max-h-56 w-full rounded-xl border bg-black" muted playsInline />
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={capturePhoto}>
                  {t('contracts.damages.capture')}
                </Button>
                <Button type="button" variant="ghost" onClick={stopCamera}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                {t('contracts.damages.upload')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => void startCamera()}>
                {t('contracts.damages.camera')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                onChange={(event) => {
                  onPickFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </div>
          )}
        </div>
        <div className="grid gap-1.5">
          <p className="text-ink text-sm font-medium">{t('contracts.damages.type')}</p>
          <p className="border-line bg-control/40 rounded-xl border px-3 py-2 text-sm">
            {t(`contracts.damages.parts.${partType}` as MessageKey)}
          </p>
        </div>
        <Textarea
          label={t('contracts.damages.description')}
          rows={4}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      <ModalActions>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            stopCamera()
            onClose()
          }}
        >
          {t('common.cancel')}
        </Button>
        <Button type="button" loading={state.isLoading} onClick={() => void onSave()}>
          {t('common.save')}
        </Button>
      </ModalActions>
    </Modal>
  )
}
