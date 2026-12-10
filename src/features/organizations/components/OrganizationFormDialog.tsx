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
  remove?: boolean
}

function toDefaults(organization?: Organization): OrganizationFormValues {
  return {
    name: organization?.name ?? '',
    code: organization?.code ?? '',
    status: organization?.status === 'inactive' ? 'inactive' : 'active',
    termsAndConditions: organization?.pdfBranding?.termsAndConditions ?? '',
  }
}

function BrandingImageField({
  label,
  hint,
  existingUrl,
  draft,
  onPick,
  onClear,
  onRestore,
}: {
  label: string
  hint: string
  existingUrl?: string
  draft: ImageDraft
  onPick: (file: File) => void
  onClear: () => void
  onRestore: () => void
}) {
  const { t } = useTranslation()
  const preview = draft.remove ? undefined : draft.previewUrl || existingUrl
  const inputId = `org-pdf-${label.replace(/\s+/g, '-').toLowerCase()}`

  return (
    <div className="border-line grid gap-3 rounded-xl border p-3">
      <div>
        <p className="text-ink text-sm font-medium">{label}</p>
        <p className="text-muted mt-0.5 text-xs">{hint}</p>
      </div>
      <div
        className={cn(
          'border-line bg-control/40 flex min-h-28 items-center justify-center overflow-hidden rounded-lg border border-dashed',
          preview ? 'p-2' : 'p-6',
        )}
      >
        {preview ? (
          <img src={preview} alt={label} className="max-h-24 w-full object-contain" />
        ) : (
          <p className="text-muted text-center text-xs">{t('organizations.form.imageEmpty')}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <label
          htmlFor={inputId}
          className="border-line bg-surface text-ink hover:bg-control inline-flex cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-sm font-medium"
        >
          {t('organizations.form.chooseImage')}
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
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
  const [headerDraft, setHeaderDraft] = useState<ImageDraft>({})
  const [footerDraft, setFooterDraft] = useState<ImageDraft>({})
  const isEdit = Boolean(organization)

  const headerQuery = useGetOrganizationPdfImageQuery(
    { id: organization?.id ?? '', slot: 'header' },
    { skip: !open || !organization?.id || !organization.pdfBranding?.hasHeaderImage },
  )
  const footerQuery = useGetOrganizationPdfImageQuery(
    { id: organization?.id ?? '', slot: 'footer' },
    { skip: !open || !organization?.id || !organization.pdfBranding?.hasFooterImage },
  )

  const existingHeaderUrl = useMemo(() => {
    if (!headerQuery.data) return undefined
    return URL.createObjectURL(headerQuery.data)
  }, [headerQuery.data])
  const existingFooterUrl = useMemo(() => {
    if (!footerQuery.data) return undefined
    return URL.createObjectURL(footerQuery.data)
  }, [footerQuery.data])

  useEffect(() => {
    return () => {
      if (existingHeaderUrl) URL.revokeObjectURL(existingHeaderUrl)
    }
  }, [existingHeaderUrl])
  useEffect(() => {
    return () => {
      if (existingFooterUrl) URL.revokeObjectURL(existingFooterUrl)
    }
  }, [existingFooterUrl])

  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationFormSchema),
    defaultValues: toDefaults(organization),
  })

  useEffect(() => {
    if (!open) return
    form.reset(toDefaults(organization))
    setHeaderDraft({})
    setFooterDraft({})
  }, [open, organization, form])

  const statusOptions = [
    { value: 'active', label: t('status.active') },
    { value: 'inactive', label: t('status.inactive') },
  ]

  async function pickImage(slot: 'header' | 'footer', file: File) {
    const contentBase64 = await fileToBase64(file)
    const upload: OrganizationBrandingImageUpload = {
      filename: file.name,
      mimeType: file.type || 'image/png',
      contentBase64,
    }
    const previewUrl = URL.createObjectURL(file)
    if (slot === 'header') {
      if (headerDraft.previewUrl) URL.revokeObjectURL(headerDraft.previewUrl)
      setHeaderDraft({ upload, previewUrl, remove: false })
    } else {
      if (footerDraft.previewUrl) URL.revokeObjectURL(footerDraft.previewUrl)
      setFooterDraft({ upload, previewUrl, remove: false })
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const nextTerms = values.termsAndConditions?.trim() || ''
      const previousTerms = organization?.pdfBranding?.termsAndConditions?.trim() || ''
      const termsChanged = nextTerms !== previousTerms
      const pdfBranding =
        headerDraft.upload ||
        headerDraft.remove ||
        footerDraft.upload ||
        footerDraft.remove ||
        termsChanged
          ? {
              ...(headerDraft.upload
                ? { headerImage: headerDraft.upload }
                : headerDraft.remove
                  ? { headerImage: null }
                  : {}),
              ...(footerDraft.upload
                ? { footerImage: footerDraft.upload }
                : footerDraft.remove
                  ? { footerImage: null }
                  : {}),
              ...(termsChanged ? { termsAndConditions: nextTerms || null } : {}),
            }
          : undefined

      if (organization) {
        await updateOrganization({
          id: organization.id,
          body: {
            name: values.name.trim(),
            ...(accessAllOrganizations ? { status: values.status } : {}),
            ...(pdfBranding ? { pdfBranding } : {}),
          },
        }).unwrap()
      } else {
        const createBranding =
          headerDraft.upload || footerDraft.upload || nextTerms
            ? {
                ...(headerDraft.upload ? { headerImage: headerDraft.upload } : {}),
                ...(footerDraft.upload ? { footerImage: footerDraft.upload } : {}),
                ...(nextTerms ? { termsAndConditions: nextTerms } : {}),
              }
            : undefined
        await createOrganization({
          name: values.name.trim(),
          code: values.code,
          status: values.status,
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
            <h3 className="text-ink text-sm font-semibold">{t('organizations.sections.pdfBranding')}</h3>
            <p className="text-muted mt-1 text-sm">{t('organizations.sections.pdfBrandingHint')}</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <BrandingImageField
              label={t('organizations.form.headerImage')}
              hint={t('organizations.form.headerImageHint')}
              existingUrl={existingHeaderUrl}
              draft={headerDraft}
              onPick={(file) => void pickImage('header', file)}
              onClear={() => {
                if (headerDraft.previewUrl) URL.revokeObjectURL(headerDraft.previewUrl)
                setHeaderDraft({ remove: true })
              }}
              onRestore={() => {
                if (headerDraft.previewUrl) URL.revokeObjectURL(headerDraft.previewUrl)
                setHeaderDraft({})
              }}
            />
            <BrandingImageField
              label={t('organizations.form.footerImage')}
              hint={t('organizations.form.footerImageHint')}
              existingUrl={existingFooterUrl}
              draft={footerDraft}
              onPick={(file) => void pickImage('footer', file)}
              onClear={() => {
                if (footerDraft.previewUrl) URL.revokeObjectURL(footerDraft.previewUrl)
                setFooterDraft({ remove: true })
              }}
              onRestore={() => {
                if (footerDraft.previewUrl) URL.revokeObjectURL(footerDraft.previewUrl)
                setFooterDraft({})
              }}
            />
          </div>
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
