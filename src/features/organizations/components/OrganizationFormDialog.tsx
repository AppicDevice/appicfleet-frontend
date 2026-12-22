import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import {
  useCreateOrganizationMutation,
  useGetOrganizationPdfImageQuery,
  useUpdateOrganizationMutation,
} from '@/features/organizations/api/organizationsApi'
import {
  organizationFormSchema,
  type Organization,
  type OrganizationBrandingImageUpload,
  type OrganizationFormValues,
} from '@/features/organizations/schemas/organization.schema'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { fileToBase64 } from '@/utils/file'
import { applyApiFieldErrors } from '@/utils/forms'
import { cn } from '@/utils/cn'

type ImageDraft = {
  upload?: OrganizationBrandingImageUpload
  previewUrl?: string
  mimeType?: string
  remove?: boolean
}

function toDefaults(organization?: Organization): OrganizationFormValues {
  return {
    name: organization?.name ?? '',
    code: organization?.code ?? '',
    status: organization?.status === 'inactive' ? 'inactive' : 'active',
    applyProratedRental: organization?.applyProratedRental === true ? 'yes' : 'no',
    termsAndConditions: organization?.pdfBranding?.termsAndConditions ?? '',
  }
}

function BrandingLetterheadField({
  label,
  hint,
  existingUrl,
  existingMimeType,
  draft,
  onPick,
  onClear,
  onRestore,
}: {
  label: string
  hint: string
  existingUrl?: string
  existingMimeType?: string
  draft: ImageDraft
  onPick: (file: File) => void
  onClear: () => void
  onRestore: () => void
}) {
  const { t } = useTranslation()
  const preview = draft.remove ? undefined : draft.previewUrl || existingUrl
  const mimeType = draft.remove ? undefined : draft.mimeType || existingMimeType
  const isPdf = mimeType === 'application/pdf' || Boolean(preview && !mimeType?.startsWith('image/'))
  const inputId = 'org-pdf-letterhead'

  return (
    <div className="border-line grid gap-3 rounded-xl border p-3">
      <div>
        <p className="text-ink text-sm font-medium">{label}</p>
        <p className="text-muted mt-0.5 text-xs">{hint}</p>
      </div>
      <div
        className={cn(
          'border-line bg-control/40 flex min-h-48 items-center justify-center overflow-hidden rounded-lg border border-dashed',
          preview ? 'p-2' : 'p-6',
        )}
      >
        {preview ? (
          isPdf ? (
            <iframe
              title={label}
              src={preview}
              className="bg-surface h-56 w-full rounded-md"
            />
          ) : (
            <img src={preview} alt={label} className="max-h-40 w-full object-contain" />
          )
        ) : (
          <p className="text-muted text-center text-xs">{t('organizations.form.imageEmpty')}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <label
          htmlFor={inputId}
          className="border-line bg-surface text-ink hover:bg-control inline-flex cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-sm font-medium"
        >
          {t('organizations.form.choosePdf')}
          <input
            id={inputId}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onPick(file)
              event.target.value = ''
            }}
          />
        </label>
        {preview || draft.upload ? (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            {t('organizations.form.removeImage')}
          </Button>
        ) : null}
        {draft.remove || draft.upload ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRestore}>
            {t('organizations.form.keepCurrentImage')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** Creates an organization, or edits one when `organization` is provided. */
export function OrganizationFormDialog({
  open,
  organization,
  onClose,
}: {
  open: boolean
  organization?: Organization
  onClose: () => void
}) {
  const { t, tm } = useTranslation()
  const { accessAllOrganizations } = usePermissions()
  const [createOrganization] = useCreateOrganizationMutation()
  const [updateOrganization] = useUpdateOrganizationMutation()
  const [letterheadDraft, setLetterheadDraft] = useState<ImageDraft>({})
  const isEdit = Boolean(organization)

  const letterheadQuery = useGetOrganizationPdfImageQuery(
    { id: organization?.id ?? '', slot: 'letterhead' },
    { skip: !open || !organization?.id || !organization.pdfBranding?.hasLetterheadImage },
  )

  const existingLetterheadUrl = useMemo(() => {
    if (!letterheadQuery.data) return undefined
    return URL.createObjectURL(letterheadQuery.data)
  }, [letterheadQuery.data])

  useEffect(() => {
    return () => {
      if (existingLetterheadUrl) URL.revokeObjectURL(existingLetterheadUrl)
    }
  }, [existingLetterheadUrl])

  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationFormSchema),
    defaultValues: toDefaults(organization),
  })

  useEffect(() => {
    if (!open) return
    form.reset(toDefaults(organization))
    setLetterheadDraft({})
  }, [open, organization, form])

  const statusOptions = [
    { value: 'active', label: t('status.active') },
    { value: 'inactive', label: t('status.inactive') },
  ]
  const prorateOptions = [
    { value: 'no', label: t('common.no') },
    { value: 'yes', label: t('common.yes') },
  ]

  async function pickLetterhead(file: File) {
    const mimeType = file.type === 'application/pdf' ? 'application/pdf' : file.name.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : file.type
    if (mimeType !== 'application/pdf') return
    const contentBase64 = await fileToBase64(file)
    const upload: OrganizationBrandingImageUpload = {
      filename: file.name,
      mimeType: 'application/pdf',
      contentBase64,
    }
    const previewUrl = URL.createObjectURL(file)
    if (letterheadDraft.previewUrl) URL.revokeObjectURL(letterheadDraft.previewUrl)
    setLetterheadDraft({ upload, previewUrl, mimeType: 'application/pdf', remove: false })
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const nextTerms = values.termsAndConditions?.trim() || ''
      const previousTerms = organization?.pdfBranding?.termsAndConditions?.trim() || ''
      const termsChanged = nextTerms !== previousTerms
      const pdfBranding =
        letterheadDraft.upload || letterheadDraft.remove || termsChanged
          ? {
              ...(letterheadDraft.upload
                ? { letterheadImage: letterheadDraft.upload }
                : letterheadDraft.remove
                  ? { letterheadImage: null }
                  : {}),
              ...(termsChanged ? { termsAndConditions: nextTerms || null } : {}),
            }
          : undefined

      if (organization) {
        await updateOrganization({
          id: organization.id,
          body: {
            name: values.name.trim(),
            applyProratedRental: values.applyProratedRental === 'yes',
            ...(accessAllOrganizations ? { status: values.status } : {}),
            ...(pdfBranding ? { pdfBranding } : {}),
          },
        }).unwrap()
      } else {
        const createBranding =
          letterheadDraft.upload || nextTerms
            ? {
                ...(letterheadDraft.upload ? { letterheadImage: letterheadDraft.upload } : {}),
                ...(nextTerms ? { termsAndConditions: nextTerms } : {}),
              }
            : undefined
        await createOrganization({
          name: values.name.trim(),
          code: values.code,
          status: values.status,
          applyProratedRental: values.applyProratedRental === 'yes',
          ...(createBranding ? { pdfBranding: createBranding } : {}),
        }).unwrap()
      }
      onClose()
    } catch (error) {
      const normalized = normalizeApiError(error)
      if (!applyApiFieldErrors(form.setError, normalized)) {
        form.setError('root', { message: normalized.message })
      }
    }
  })

  const errors = form.formState.errors

  return (
    <Modal
      open={open}
      size="wide"
      title={isEdit ? t('organizations.edit.title') : t('organizations.create.title')}
      description={
        organization
          ? t('organizations.edit.description', { name: organization.name })
          : t('organizations.create.description')
      }
      onClose={onClose}
    >
      <form className="grid gap-5" noValidate onSubmit={onSubmit}>
        {errors.root ? <Alert tone="danger">{tm(errors.root.message)}</Alert> : null}

        <section className="grid gap-4">
          <div>
            <h3 className="text-ink text-sm font-semibold">{t('organizations.sections.identity')}</h3>
            <p className="text-muted mt-1 text-sm">{t('organizations.sections.identityHint')}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={t('organizations.form.name')}
              required
              error={tm(errors.name?.message)}
              {...form.register('name')}
            />
            <Input
              label={t('organizations.form.code')}
              required
              disabled={isEdit}
              autoCapitalize="characters"
              dir="ltr"
              hint={t('organizations.form.codeHint')}
              error={tm(errors.code?.message)}
              {...form.register('code')}
            />
          </div>
          <div className="grid gap-1.5">
            <Select
              label={t('organizations.form.status')}
              options={statusOptions}
              disabled={isEdit && !accessAllOrganizations}
              error={tm(errors.status?.message)}
              {...form.register('status')}
            />
            {isEdit && !accessAllOrganizations ? (
              <p className="text-muted text-sm">{t('organizations.form.statusLocked')}</p>
            ) : null}
          </div>
        </section>

        <section className="border-line bg-surface/60 grid gap-4 rounded-2xl border p-4">
          <div>
            <h3 className="text-ink text-sm font-semibold">{t('organizations.sections.rentalBilling')}</h3>
            <p className="text-muted mt-1 text-sm">{t('organizations.sections.rentalBillingHint')}</p>
          </div>
          <Select
            label={t('organizations.form.applyProratedRental')}
            hint={t('organizations.form.applyProratedRentalHint')}
            options={prorateOptions}
            error={tm(errors.applyProratedRental?.message)}
            {...form.register('applyProratedRental')}
          />
        </section>

        <section className="border-line bg-surface/60 grid gap-4 rounded-2xl border p-4">
          <div>
            <h3 className="text-ink text-sm font-semibold">{t('organizations.sections.pdfBranding')}</h3>
            <p className="text-muted mt-1 text-sm">{t('organizations.sections.pdfBrandingHint')}</p>
          </div>
          <BrandingLetterheadField
            label={t('organizations.form.letterheadImage')}
            hint={t('organizations.form.letterheadImageHint')}
            existingUrl={existingLetterheadUrl}
            existingMimeType={letterheadQuery.data?.type}
            draft={letterheadDraft}
            onPick={(file) => void pickLetterhead(file)}
            onClear={() => {
              if (letterheadDraft.previewUrl) URL.revokeObjectURL(letterheadDraft.previewUrl)
              setLetterheadDraft({ remove: true })
            }}
            onRestore={() => {
              if (letterheadDraft.previewUrl) URL.revokeObjectURL(letterheadDraft.previewUrl)
              setLetterheadDraft({})
            }}
          />
          <Textarea
            label={t('organizations.form.termsAndConditions')}
            hint={t('organizations.form.termsAndConditionsHint')}
            rows={8}
            error={tm(errors.termsAndConditions?.message)}
            {...form.register('termsAndConditions')}
          />
        </section>

        <ModalActions>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={form.formState.isSubmitting}
          >
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {isEdit ? t('organizations.edit.submit') : t('organizations.create.submit')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
