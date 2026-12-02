import type { ChangeEvent, ReactNode } from 'react'
import { Input } from '@/components/ui/Input'
import { useTranslation, type MessageKey } from '@/i18n'
import {
  fileKeys,
  type ContractDetails,
  type TextKey,
} from '@/features/contracts/utils/contractFormState'
import { FieldError, FieldGrid, FileField, Section } from './ContractFormFields'

type FieldEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>

type Props = {
  details: ContractDetails
  onDetailChange: <K extends keyof ContractDetails>(key: K, value: ContractDetails[K]) => void
  files: Record<string, File[]>
  onFilesChange: (key: string, next: File[]) => void
  tradeLicenseExpiryError?: MessageKey
  existingTradeLicenseCards?: ReactNode
  existingLpoCards?: ReactNode
  readOnly?: boolean
}

/** B2B-only business profile block shown before the customer section. */
export function ContractBusinessSection({
  details,
  onDetailChange,
  files,
  onFilesChange,
  tradeLicenseExpiryError,
  existingTradeLicenseCards,
  existingLpoCards,
  readOnly = false,
}: Props) {
  const { t } = useTranslation()
  const text = (key: Extract<
    TextKey,
    | 'businessName'
    | 'businessAddress'
    | 'taxRegNumber'
    | 'tradeLicenseNumber'
    | 'tradeLicenseExpiry'
    | 'vatNumber'
  >) => ({
    value: details[key],
    onChange: (event: FieldEvent) => onDetailChange(key, event.target.value),
    readOnly,
  })

  return (
    <Section title={t('contracts.steps.business')} wide>
      <FieldGrid>
        <Input label={t('contracts.form.businessName')} {...text('businessName')} />
        <Input label={t('contracts.form.businessAddress')} {...text('businessAddress')} />
        <Input label={t('contracts.form.taxRegNumber')} dir="ltr" {...text('taxRegNumber')} />
        <Input label={t('contracts.form.tradeLicenseNumber')} dir="ltr" {...text('tradeLicenseNumber')} />
        <div className="grid min-w-0 content-start gap-1">
          <Input
            label={t('contracts.form.tradeLicenseExpiry')}
            type="date"
            {...text('tradeLicenseExpiry')}
          />
          {tradeLicenseExpiryError ? <FieldError>{t(tradeLicenseExpiryError)}</FieldError> : null}
        </div>
        <Input label={t('contracts.form.vat')} dir="ltr" {...text('vatNumber')} />
        <div className="grid min-w-0 gap-2">
          <FileField
            label={t('contracts.form.tradeLicenseImage')}
            files={files[fileKeys.tradeLicenseImage] ?? []}
            onChange={(next) => onFilesChange(fileKeys.tradeLicenseImage, next)}
          />
          {existingTradeLicenseCards}
        </div>
        <div className="grid min-w-0 gap-2">
          <FileField
            label={t('contracts.form.lpoAttachment')}
            files={files[fileKeys.lpoAttachment] ?? []}
            onChange={(next) => onFilesChange(fileKeys.lpoAttachment, next)}
            accept="image/jpeg,image/png,image/webp,application/pdf"
          />
          {existingLpoCards}
        </div>
      </FieldGrid>
    </Section>
  )
}
