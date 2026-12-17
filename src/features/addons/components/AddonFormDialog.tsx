import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import {
  useCreateAddonMutation,
  useUpdateAddonMutation,
} from '@/features/addons/api/addonsApi'
import {
  addonFormSchema,
  toAddonCreateBody,
  toAddonUpdateBody,
  type Addon,
  type AddonFormValues,
} from '@/features/addons/schemas/addon.schema'
import { MultiChoice } from '@/features/contracts/components/ContractFormFields'
import { useOrganizationOptions } from '@/features/organizations/hooks/useOrganizationOptions'
import { useGetVehicleTypesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { applyApiFieldErrors } from '@/utils/forms'

function toDefaults(addon?: Addon): AddonFormValues {
  return {
    organizationId: addon?.organizationId ?? '',
    code: addon?.code ?? '',
    name: addon?.name ?? '',
    nameAr: addon?.nameAr ?? '',
    category: addon?.category ?? 'extra',
    chargeType: addon?.chargeType ?? 'fixed',
    liabilityKind:
      addon?.liabilityKind ??
      (addon?.category === 'protection' ? 'waiver' : 'none'),
    includesProtection: addon?.includesProtection ?? false,
    dailyFee:
      addon?.dailyFee != null
        ? String(addon.dailyFee)
        : addon?.defaultFee != null
          ? String(addon.defaultFee)
          : '',
    weeklyFee: addon?.weeklyFee != null ? String(addon.weeklyFee) : '',
    monthlyFee: addon?.monthlyFee != null ? String(addon.monthlyFee) : '',
    vehicleTypes: addon?.vehicleTypes ?? [],
    showOnContract: addon?.showOnContract ?? true,
    sortOrder: addon?.sortOrder != null ? String(addon.sortOrder) : '200',
    status: addon?.status === 'inactive' ? 'inactive' : 'active',
  }
}

export function AddonFormDialog({
  open,
  addon,
  onClose,
}: {
  open: boolean
  addon?: Addon
  onClose: () => void
}) {
  const { t, tm } = useTranslation()
  const organizations = useOrganizationOptions()
  const [createAddon] = useCreateAddonMutation()
  const [updateAddon] = useUpdateAddonMutation()
  const isEdit = Boolean(addon)
  const showOrganization = !isEdit && organizations.required
  const form = useForm<AddonFormValues>({
    resolver: zodResolver(addonFormSchema),
    defaultValues: toDefaults(addon),
  })

  const organizationId = form.watch('organizationId') || addon?.organizationId
  const typesQuery = useGetVehicleTypesQuery(
    organizationId ? { organizationId } : undefined,
    { skip: !open },
  )

  useEffect(() => {
    if (open) form.reset(toDefaults(addon))
  }, [open, addon, form])

  const category = form.watch('category')
  const chargeType = form.watch('chargeType')
  const showOnContract = form.watch('showOnContract')
  const includesProtection = form.watch('includesProtection')
  const vehicleTypes = form.watch('vehicleTypes')

  const vehicleTypeOptions = (typesQuery.data ?? []).map((row) => ({
    value: row.name,
    label: row.name,
  }))

  const onSubmit = form.handleSubmit(async (values) => {
    if (showOrganization && !values.organizationId) {
      form.setError('organizationId', { message: 'validation.selectRequired' })
      return
    }
    try {
      if (isEdit && addon) {
        await updateAddon({ id: addon.id, body: toAddonUpdateBody(values) }).unwrap()
      } else {
        await createAddon(toAddonCreateBody(values)).unwrap()
      }
      onClose()
    } catch (caught) {
      const error = normalizeApiError(caught)
      applyApiFieldErrors(form.setError, error.fieldErrors)
      form.setError('root', { message: error.message })
    }
  })

  return (
    <Modal
      open={open}
      title={isEdit ? t('addons.editTitle') : t('addons.addTitle')}
      description={t('addons.formHint')}
      onClose={onClose}
    >
      <form className="grid gap-3" onSubmit={(event) => void onSubmit(event)} noValidate>
        {form.formState.errors.root?.message ? (
          <Alert tone="danger">{tm(form.formState.errors.root.message)}</Alert>
        ) : null}

        {showOrganization ? (
          <Select
            label={t('addons.form.organization')}
            {...form.register('organizationId')}
            error={form.formState.errors.organizationId?.message}
            options={[
              { value: '', label: t('addons.form.organizationPlaceholder') },
              ...organizations.options,
            ]}
          />
        ) : null}

        <Input
          label={t('addons.form.code')}
          {...form.register('code')}
          error={form.formState.errors.code?.message}
          disabled={isEdit}
          dir="ltr"
          required
        />
        <Input
          label={t('addons.form.name')}
          {...form.register('name')}
          error={form.formState.errors.name?.message}
          required
        />
        <Input
          label={t('addons.form.nameAr')}
          {...form.register('nameAr')}
          error={form.formState.errors.nameAr?.message}
        />

        <Select
          label={t('addons.form.category')}
          {...form.register('category')}
          disabled={addon?.isSystem}
          options={[
            { value: 'extra', label: t('addons.category.extra') },
            { value: 'protection', label: t('addons.category.protection') },
          ]}
        />

        <div className="grid gap-1.5">
          <MultiChoice
            label={t('addons.form.vehicleTypes')}
            options={vehicleTypeOptions}
            values={vehicleTypes}
            onChange={(value) => form.setValue('vehicleTypes', value, { shouldDirty: true })}
          />
          <p className="text-muted text-xs">{t('addons.form.vehicleTypesHint')}</p>
        </div>

        {category === 'extra' ? (
          <Select
            label={t('addons.form.chargeType')}
            {...form.register('chargeType')}
            options={[
              { value: 'none', label: t('addons.chargeType.none') },
              { value: 'fixed', label: t('addons.chargeType.fixed') },
              { value: 'per_unit', label: t('addons.chargeType.perUnit') },
              { value: 'address_fee', label: t('addons.chargeType.addressFee') },
            ]}
          />
        ) : (
          <Select
            label={t('addons.form.chargeType')}
            {...form.register('chargeType')}
            options={[
              { value: 'none', label: t('addons.chargeType.none') },
              { value: 'fixed', label: t('addons.chargeType.fixed') },
            ]}
          />
        )}

        {category === 'protection' ? (
          <Alert tone="info">{t('addons.form.waiverNotDeposit')}</Alert>
        ) : (
          <Select
            label={t('addons.form.liabilityKind')}
            {...form.register('liabilityKind')}
            options={[
              { value: 'none', label: t('addons.liability.none') },
              { value: 'waiver', label: t('addons.liability.waiver') },
              { value: 'security_deposit', label: t('addons.liability.securityDeposit') },
            ]}
          />
        )}

        {category === 'extra' ? (
          <label className="border-line bg-canvas/40 flex items-start gap-3 rounded-xl border px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              className="border-line text-brand mt-0.5 size-4 rounded"
              checked={includesProtection}
              onChange={(event) => form.setValue('includesProtection', event.target.checked)}
            />
            <span>
              <span className="text-ink font-medium">{t('addons.form.includesProtection')}</span>
              <span className="text-muted mt-0.5 block text-xs">
                {t('addons.form.includesProtectionHint')}
              </span>
            </span>
          </label>
        ) : null}

        {chargeType !== 'none' ? (
          <div className="grid gap-3">
            <p className="text-muted text-xs">{t('addons.form.chargesHint')}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label={t('addons.form.dailyFee')}
                {...form.register('dailyFee')}
                error={form.formState.errors.dailyFee?.message}
                inputMode="decimal"
                dir="ltr"
              />
              <Input
                label={t('addons.form.weeklyFee')}
                {...form.register('weeklyFee')}
                error={form.formState.errors.weeklyFee?.message}
                inputMode="decimal"
                dir="ltr"
              />
              <Input
                label={t('addons.form.monthlyFee')}
                {...form.register('monthlyFee')}
                error={form.formState.errors.monthlyFee?.message}
                inputMode="decimal"
                dir="ltr"
              />
            </div>
          </div>
        ) : null}

        <Input
          label={t('addons.form.sortOrder')}
          {...form.register('sortOrder')}
          error={form.formState.errors.sortOrder?.message}
          inputMode="numeric"
          dir="ltr"
        />

        <label className="border-line bg-canvas/40 flex items-start gap-3 rounded-xl border px-3 py-2.5 text-sm">
          <input
            type="checkbox"
            className="border-line text-brand mt-0.5 size-4 rounded"
            checked={showOnContract}
            onChange={(event) => form.setValue('showOnContract', event.target.checked)}
          />
          <span>
            <span className="text-ink font-medium">{t('addons.form.showOnContract')}</span>
            <span className="text-muted mt-0.5 block text-xs">
              {t('addons.form.showOnContractHint')}
            </span>
          </span>
        </label>

        <Select
          label={t('addons.form.status')}
          {...form.register('status')}
          options={[
            { value: 'active', label: t('status.active') },
            { value: 'inactive', label: t('status.inactive') },
          ]}
        />

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {isEdit ? t('common.saveChanges') : t('addons.add')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
