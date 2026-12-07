import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useRunChartOfAccountsActionMutation } from '@/features/accounting/api/accountingApi'
import {
  accountFormSchema,
  type AccountFormValues,
  type ChartAccount,
} from '@/features/accounting/schemas/chart-of-accounts.schema'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type Props = {
  open: boolean
  account?: ChartAccount
  parentOptions: Array<{ value: string; label: string }>
  legalEntityId?: string
  onClose: () => void
}

export function AccountFormDialog({ open, account, parentOptions, legalEntityId, onClose }: Props) {
  const { t } = useTranslation()
  const organizationScope = useOrganizationScope()
  const [runAction, state] = useRunChartOfAccountsActionMutation()
  const isEdit = Boolean(account)
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: {
      code: '',
      name: '',
      accountType: 'asset',
      parentAccountId: '',
      description: '',
      legalEntityId: legalEntityId ?? '',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      code: account?.code ?? '',
      name: account?.name ?? '',
      accountType: (account?.accountType as AccountFormValues['accountType']) ?? 'asset',
      parentAccountId: account?.parentAccountId ?? '',
      description: account?.description ?? '',
      legalEntityId: legalEntityId ?? account?.legalEntityId ?? '',
    })
  }, [open, account, legalEntityId, form])

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEdit && account) {
        await runAction({
          action: 'update',
          body: {
            accountId: account.id,
            expectedVersion: account.version,
            name: values.name,
            description: values.description || undefined,
            parentAccountId: values.parentAccountId || null,
          },
        }).unwrap()
      } else {
        await runAction({
          action: 'create-custom',
          body: {
            organizationId: organizationScope.organizationId,
            legalEntityId: values.legalEntityId || legalEntityId || undefined,
            code: values.code,
            name: values.name,
            accountType: values.accountType,
            parentAccountId: values.parentAccountId || undefined,
            description: values.description || undefined,
          },
        }).unwrap()
      }
      onClose()
    } catch (err) {
      form.setError('root', { message: normalizeApiError(err).message })
    }
  })

  return (
    <Modal
      open={open}
      title={isEdit ? t('accounting.accounts.editTitle') : t('accounting.accounts.createTitle')}
      description={
        isEdit
          ? t('accounting.accounts.editDescription')
          : t('accounting.accounts.createDescription')
      }
      onClose={onClose}
    >
      <form className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        {form.formState.errors.root?.message ? (
          <Alert tone="danger">{form.formState.errors.root.message}</Alert>
        ) : null}
        {account?.isSystem ? (
          <Alert tone="info">{t('accounting.accounts.systemProtected')}</Alert>
        ) : null}
        <Input
          label={t('accounting.fields.code')}
          {...form.register('code')}
          disabled={isEdit}
          required={!isEdit}
          dir="ltr"
        />
        <Input label={t('accounting.fields.name')} {...form.register('name')} required />
        <Select
          label={t('accounting.fields.accountType')}
          value={form.watch('accountType')}
          disabled={isEdit && Boolean(account?.isSystem)}
          onChange={(event) =>
            form.setValue('accountType', event.target.value as AccountFormValues['accountType'])
          }
          options={[
            { value: 'asset', label: t('accounting.accountTypes.asset') },
            { value: 'liability', label: t('accounting.accountTypes.liability') },
            { value: 'equity', label: t('accounting.accountTypes.equity') },
            { value: 'revenue', label: t('accounting.accountTypes.revenue') },
            { value: 'expense', label: t('accounting.accountTypes.expense') },
          ]}
        />
        <Select
          label={t('accounting.accounts.parentAccount')}
          value={form.watch('parentAccountId') ?? ''}
          onChange={(event) => form.setValue('parentAccountId', event.target.value)}
          options={[
            { value: '', label: t('common.none') },
            ...parentOptions.filter((option) => option.value !== account?.id),
          ]}
        />
        <Textarea label={t('accounting.fields.description')} {...form.register('description')} rows={3} />
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={state.isLoading}>
            {isEdit ? t('common.saveChanges') : t('accounting.accounts.create')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
