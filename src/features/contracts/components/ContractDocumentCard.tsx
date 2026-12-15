import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useLazyGetContractDocumentContentQuery } from '@/features/contracts/api/contractsApi'
import type { ContractDocument } from '@/features/contracts/schemas/contract.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { cn } from '@/utils/cn'

type Props = {
  contractId: string
  document: ContractDocument
  canView: boolean
  canRemove?: boolean
  markedForRemoval?: boolean
  size?: 'sm' | 'lg'
  typeLabel?: string
  meta?: string
  onRemove?: () => void
  onRestore?: () => void
  onDownload?: () => void
  onOpen?: () => void
  openLabel?: string
  downloadLoading?: boolean
  openLoading?: boolean
}

/** Loads the stored file and shows an image thumbnail when the attachment is an image. */
export function ContractDocumentCard({
  contractId,
  document,
  canView,
  canRemove = false,
  markedForRemoval = false,
  size = 'sm',
  typeLabel,
  meta,
  onRemove,
  onRestore,
  onDownload,
  onOpen,
  openLabel,
  downloadLoading,
  openLoading,
}: Props) {
  const { t, tm } = useTranslation()
  const [loadContent, state] = useLazyGetContractDocumentContentQuery()
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [previewError, setPreviewError] = useState<string>()
  const isImage = document.mimeType.startsWith('image/')
  const large = size === 'lg'

  useEffect(() => {
    setPreviewUrl(undefined)
    if (!canView || !isImage) return
    let active = true
    let objectUrl: string | undefined
    setPreviewError(undefined)
    void loadContent({ id: contractId, documentId: document.id })
      .unwrap()
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setPreviewUrl(objectUrl)
      })
      .catch((caught) => {
        if (active) setPreviewError(normalizeApiError(caught).message)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [canView, contractId, document.id, isImage, loadContent])

  return (
    <figure
      className={cn(
        'border-line flex min-w-0 max-w-full gap-2 rounded-md border p-1.5 text-xs',
        large && 'grid gap-2 rounded-xl p-3 sm:grid-cols-[auto_1fr]',
        markedForRemoval && 'opacity-50',
      )}
    >
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={document.originalFilename}
          className={cn(
            'shrink-0 rounded bg-white',
            large
              ? 'h-28 w-full max-w-48 rounded-lg object-contain sm:h-32 sm:w-40'
              : 'size-10 object-cover',
          )}
        />
      ) : (
        <span
          className={cn(
            'bg-control text-muted grid shrink-0 place-items-center rounded font-semibold',
            large ? 'h-28 w-full max-w-48 rounded-lg sm:h-32 sm:w-40' : 'size-10',
          )}
        >
          {isImage && state.isFetching
            ? t('common.loading')
            : document.mimeType.split('/').pop()?.slice(0, 4).toUpperCase()}
        </span>
      )}
      <figcaption className="grid min-w-0 flex-1 content-start gap-0.5">
        {typeLabel ? <span className="text-sm font-semibold">{typeLabel}</span> : null}
        <span className="truncate text-xs font-medium" title={document.originalFilename}>
          {document.originalFilename}
        </span>
        {meta ? (
          <span className="text-muted text-xs" dir="ltr">
            {meta}
          </span>
        ) : null}
        {markedForRemoval ? (
          <span className="text-danger text-xs">{t('contracts.form.documentPendingRemoval')}</span>
        ) : null}
        {!canView ? (
          <span className="text-muted text-xs">{t('contracts.documents.previewUnavailable')}</span>
        ) : null}
        {previewError ? <span className="text-danger text-xs">{tm(previewError)}</span> : null}
        <div className="mt-1 flex flex-wrap gap-2">
          {canView && onOpen ? (
            <Button type="button" size="sm" loading={openLoading} onClick={onOpen}>
              {openLabel ?? t('contracts.agreementHistory.openPdf')}
            </Button>
          ) : null}
          {canView && onDownload ? (
            <Button type="button" size="sm" variant="secondary" loading={downloadLoading} onClick={onDownload}>
              {t('contracts.documents.download')}
            </Button>
          ) : null}
          {canRemove ? (
            <button
              type="button"
              className="text-brand min-h-8 shrink-0 px-2 text-xs font-medium hover:underline"
              aria-label={t(
                markedForRemoval ? 'contracts.form.restoreDocument' : 'contracts.form.removeDocument',
                { name: document.originalFilename },
              )}
              onClick={markedForRemoval ? onRestore : onRemove}
            >
              {t(markedForRemoval ? 'contracts.form.restoreDocumentAction' : 'contracts.form.removeDocumentAction')}
            </button>
          ) : null}
        </div>
      </figcaption>
    </figure>
  )
}
