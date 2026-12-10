import { useEffect, useState } from 'react'
import { useLazyGetContractDamageContentQuery } from '@/features/contracts/api/contractsApi'
import type { ContractDamage } from '@/features/contracts/schemas/contract.schema'
import { useTranslation, type MessageKey } from '@/i18n'

export function ContractDamageCard({
  contractId,
  damage,
  meta,
}: {
  contractId: string
  damage: ContractDamage
  meta: string
}) {
  const { t } = useTranslation()
  const [loadImage] = useLazyGetContractDamageContentQuery()
  const [imageUrl, setImageUrl] = useState<string>()

  useEffect(() => {
    let objectUrl: string | undefined
    let cancelled = false
    void loadImage({ id: contractId, damageId: damage.id })
      .unwrap()
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setImageUrl(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [contractId, damage.id, loadImage])

  return (
    <article className="border-line bg-surface grid gap-3 rounded-xl border p-3">
      {imageUrl ? (
        <img src={imageUrl} alt={damage.partType} className="max-h-40 w-full rounded-lg object-contain" />
      ) : (
        <div className="bg-control/40 text-muted flex h-28 items-center justify-center rounded-lg text-xs">
          {t('contracts.damages.loadingImage')}
        </div>
      )}
      <div className="grid gap-1 text-sm">
        <p className="text-ink font-medium">
          {t(`contracts.damages.parts.${damage.partType}` as MessageKey)} ·{' '}
          {damage.direction === 'out'
            ? t('contracts.damages.directionOutShort')
            : t('contracts.damages.directionInShort')}
        </p>
        <p className="whitespace-pre-wrap">{damage.description}</p>
        <p className="text-muted text-xs">{meta}</p>
      </div>
    </article>
  )
}
