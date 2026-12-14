import { useEffect, useId, useRef, useState } from 'react'
import { VehicleThumbnail } from '@/features/vehicles/components/VehicleThumbnail'
import { useTranslation } from '@/i18n'
import { cn } from '@/utils/cn'

const PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** Image picker with live preview for vehicle primary photo. */
export function VehiclePhotoField({
  vehicleId,
  hasPhoto = false,
  alt = '',
  file,
  onFileChange,
  error,
  className,
}: {
  vehicleId?: string
  hasPhoto?: boolean
  alt?: string
  file: File | null
  onFileChange: (file: File | null) => void
  error?: string
  className?: string
}) {
  const { t } = useTranslation()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [localError, setLocalError] = useState<string>()

  useEffect(() => {
    if (!file) {
      setPreviewUrl(undefined)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const showExisting = Boolean(vehicleId && hasPhoto && !file)

  return (
    <div className={cn('grid gap-2', className)}>
      <label htmlFor={inputId} className="text-ink text-sm font-medium">
        {t('vehicles.form.photo')}
      </label>

      <div className="border-line bg-surface flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center">
        <div className="bg-brand-soft flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl">
          {previewUrl ? (
            <img src={previewUrl} alt={alt || file?.name || ''} className="size-full object-cover" />
          ) : showExisting ? (
            <VehicleThumbnail size="lg" className="size-24 rounded-xl" vehicleId={vehicleId} hasPhoto alt={alt} />
          ) : (
            <span className="text-muted px-2 text-center text-xs">{t('vehicles.form.photoPlaceholder')}</span>
          )}
        </div>

        <div className="grid min-w-0 flex-1 gap-2">
          <p className="text-muted text-sm">
            {file
              ? file.name
              : hasPhoto
                ? t('vehicles.form.currentPhoto')
                : t('vehicles.form.chooseFile')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="border-line bg-control text-ink hover:bg-brand-soft inline-flex h-9 cursor-pointer items-center rounded-lg border px-3 text-sm font-medium"
              onClick={() => inputRef.current?.click()}
            >
              {t('vehicles.form.browse')}
            </button>
            {file ? (
              <button
                type="button"
                className="text-muted hover:text-danger inline-flex h-9 cursor-pointer items-center rounded-lg px-2 text-sm"
                onClick={() => {
                  setLocalError(undefined)
                  onFileChange(null)
                  if (inputRef.current) inputRef.current.value = ''
                }}
              >
                {t('common.remove')}
              </button>
            ) : null}
          </div>
          <p className="text-muted text-xs">{t('vehicles.form.photoHint')}</p>
        </div>
      </div>

      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(event) => {
          const next = event.target.files?.[0] ?? null
          if (!next) {
            setLocalError(undefined)
            onFileChange(null)
            return
          }
          if (!PHOTO_MIME_TYPES.has(next.type)) {
            setLocalError(t('vehicles.validation.photoType'))
            onFileChange(null)
            event.target.value = ''
            return
          }
          setLocalError(undefined)
          onFileChange(next)
        }}
      />

      {error || localError ? (
        <p className="text-danger text-sm">{error || localError}</p>
      ) : null}
    </div>
  )
}
