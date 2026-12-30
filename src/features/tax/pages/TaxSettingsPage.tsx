import { useEffect, useMemo, useState } from 'react'
import { PERMISSIONS, taxDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useGetTaxCodeRatesQuery,
  useGetTaxCodesQuery,
  useGetTaxConfigurationQuery,
  useSeedTaxCodesMutation,
  useUpdateTaxConfigurationMutation,
} from '@/features/tax/api/taxApi'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

type TaxReadiness = {
  ready?: boolean
  vatReady?: boolean
  zeroTaxReady?: boolean
  vatRatePercent?: string
  issues?: string[]
}

function currentRatePercent(
  rates: Array<{ ratePercent: string; effectiveFrom?: string; effectiveTo?: string }> | undefined,
): string {
  if (!rates?.length) return ''
  const now = Date.now()
  const active = rates.find((rate) => {
    const from = rate.effectiveFrom ? Date.parse(rate.effectiveFrom) : 0
    const to = rate.effectiveTo ? Date.parse(rate.effectiveTo) : Number.POSITIVE_INFINITY
    return from <= now && now < to
  })
  return active?.ratePercent ?? rates[0]?.ratePercent ?? ''
}

function normalizePercent(value: string): string {
  const trimmed = value.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return ''
  const [whole = '0', fraction = ''] = trimmed.split('.')
  return `${whole}.${fraction.padEnd(2, '0')}`
}

export function TaxSettingsPage() {
  const { t, tm } = useTranslation()
  useDocumentTitle(t('tax.settings.title'))
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const legalEntities = useLegalEntityOptions()
  const [legalEntityId, setLegalEntityId] = useState('')
  const configQuery = useGetTaxConfigurationQuery({ legalEntityId }, { skip: !legalEntityId })
  const codesQuery = useGetTaxCodesQuery({ page: 1, pageSize: 100, sort: 'code', order: 'asc' })
  const [updateConfig, updateState] = useUpdateTaxConfigurationMutation()
  const [seed, seedState] = useSeedTaxCodesMutation()
  const [vatStatus, setVatStatus] = useState('not_registered')
  const [vatNumber, setVatNumber] = useState('')
  const [registeredName, setRegisteredName] = useState('')
  const [registeredAddress, setRegisteredAddress] = useState('')
  const [einvoicingEnabled, setEinvoicingEnabled] = useState(false)
  const [defaultTaxCodeId, setDefaultTaxCodeId] = useState('')
  const [defaultPricingMode, setDefaultPricingMode] = useState('exclusive')
  const [vatRatePercent, setVatRatePercent] = useState('')
  const [rateTouched, setRateTouched] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [error, setError] = useState<string>()
  const canManage =
    can(PERMISSIONS.einvoiceManageSettings) ||
    can(PERMISSIONS.taxManageCodes) ||
    hasAnyRole(roles, taxDirectoryRoles)
  const canSeed = can(PERMISSIONS.taxManageCodes) || hasAnyRole(roles, taxDirectoryRoles)
  const readiness = (configQuery.data?.readiness ?? undefined) as TaxReadiness | undefined
  const ratesQuery = useGetTaxCodeRatesQuery(defaultTaxCodeId, { skip: !defaultTaxCodeId })
  const loadedRate = useMemo(
    () =>
      currentRatePercent(ratesQuery.data) ||
      String(configQuery.data?.vatRatePercent ?? readiness?.vatRatePercent ?? ''),
    [configQuery.data?.vatRatePercent, ratesQuery.data, readiness?.vatRatePercent],
  )

  useEffect(() => {
    const data = configQuery.data
    if (!data) return
    setVatStatus(String(data.vatRegistrationStatus ?? 'not_registered'))
    setVatNumber(String(data.vatRegistrationNumber ?? ''))
    setRegisteredName(String(data.registeredName ?? ''))
    setRegisteredAddress(String(data.registeredAddress ?? ''))
    setEinvoicingEnabled(Boolean(data.einvoicingEnabled))
    const savedCodeId = String(data.defaultTaxCodeId ?? '')
    const standard = codesQuery.data?.items.find((code) => code.code.toUpperCase() === 'STANDARD')
    setDefaultTaxCodeId(savedCodeId || standard?.id || '')
    setDefaultPricingMode(String(data.defaultPricingMode ?? 'exclusive'))
    setRateTouched(false)
  }, [codesQuery.data?.items, configQuery.data])

  useEffect(() => {
    if (!rateTouched && loadedRate) setVatRatePercent(loadedRate)
  }, [loadedRate, rateTouched])

  async function saveSettings() {
    setNotice(undefined)
    setError(undefined)
    const rate = normalizePercent(vatRatePercent)
    if (!legalEntityId) {
      setError(t('tax.settings.selectEntity'))
      return
    }
    if (!rate) {
      setError(t('tax.settings.vatRateRequired'))
      return
    }
    try {
      let codeId = defaultTaxCodeId
      if (!codeId || (codesQuery.data?.items.length ?? 0) === 0) {
        if (!canSeed) {
          setError(t('tax.settings.defaultCodeRequired'))
          return
        }
        await seed({ legalEntityId }).unwrap()
        const refreshed = await codesQuery.refetch()
        const standard = refreshed.data?.items.find((code) => code.code.toUpperCase() === 'STANDARD')
        codeId = codeId || standard?.id || refreshed.data?.items[0]?.id || ''
        if (codeId) setDefaultTaxCodeId(codeId)
      }
      if (!codeId) {
        setError(t('tax.settings.defaultCodeRequired'))
        return
      }
      await updateConfig({
        legalEntityId,
        vatRegistrationStatus: vatStatus,
        vatRegistrationNumber: vatNumber || undefined,
        registeredName: registeredName || undefined,
        registeredAddress: registeredAddress || undefined,
        defaultTaxCodeId: codeId,
        defaultPricingMode,
        vatRatePercent: rate,
        einvoicingEnabled,
        einvoiceProvider: 'sandbox',
        einvoiceEnvironment: 'sandbox',
      }).unwrap()
      setRateTouched(false)
      await Promise.all([configQuery.refetch(), codesQuery.refetch()])
      setNotice(t('tax.settings.saved'))
    } catch (caught) {
      setError(tm(normalizeApiError(caught).message))
    }
  }

  return (
    <>
      <PageHeader title={t('tax.settings.title')} description={t('tax.settings.description')} />
      <Select
        label={t('tax.fields.legalEntity')}
        value={legalEntityId}
        onChange={(e) => {
          setLegalEntityId(e.target.value)
          setNotice(undefined)
          setError(undefined)
          setRateTouched(false)
        }}
        options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
      />
      {legalEntityId ? (
        <div className="mt-4 grid gap-3">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}
          {configQuery.isError ? (
            <Alert tone="danger">{tm(normalizeApiError(configQuery.error).message)}</Alert>
          ) : null}
          {codesQuery.isError ? (
            <Alert tone="danger">{tm(normalizeApiError(codesQuery.error).message)}</Alert>
          ) : null}
          {readiness && !readiness.ready ? (
            <Alert tone="danger">
              <p>{t('tax.settings.incomplete')}</p>
              {readiness.issues?.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {readiness.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          ) : null}
          {readiness?.ready ? (
            <Alert tone="success">
              {t('tax.settings.ready')}
              {readiness.vatRatePercent ? ` (${readiness.vatRatePercent}%)` : ''}
            </Alert>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            <Select
              label={t('tax.fields.vatStatus')}
              value={vatStatus}
              onChange={(e) => setVatStatus(e.target.value)}
              options={[
                { value: 'not_registered', label: t('tax.vatStatus.notRegistered') },
                { value: 'registered', label: t('tax.vatStatus.registered') },
                { value: 'suspended', label: t('tax.vatStatus.suspended') },
              ]}
            />
            <Input label={t('tax.fields.vatNumber')} value={vatNumber} onChange={(e) => setVatNumber(e.target.value)} dir="ltr" />
            <Input label={t('tax.fields.registeredName')} value={registeredName} onChange={(e) => setRegisteredName(e.target.value)} />
            <Input
              label={t('tax.fields.registeredAddress')}
              value={registeredAddress}
              onChange={(e) => setRegisteredAddress(e.target.value)}
            />
            <Select
              label={t('tax.fields.defaultTaxCode')}
              value={defaultTaxCodeId}
              onChange={(e) => {
                setDefaultTaxCodeId(e.target.value)
                setRateTouched(false)
              }}
              options={[
                { value: '', label: t('common.none') },
                ...(codesQuery.data?.items ?? []).map((code) => ({
                  value: code.id,
                  label: `${code.code} — ${code.name}${code.currentRatePercent ? ` (${code.currentRatePercent}%)` : ''}`,
                })),
              ]}
            />
            <Input
              label={t('tax.fields.vatRatePercent')}
              value={vatRatePercent}
              onChange={(e) => {
                setRateTouched(true)
                setVatRatePercent(e.target.value)
              }}
              dir="ltr"
              inputMode="decimal"
            />
            <Select
              label={t('tax.fields.defaultPricingMode')}
              value={defaultPricingMode}
              onChange={(e) => setDefaultPricingMode(e.target.value)}
              options={[
                { value: 'exclusive', label: t('tax.pricingMode.exclusive') },
                { value: 'inclusive', label: t('tax.pricingMode.inclusive') },
              ]}
            />
            <Select
              label={t('tax.fields.einvoicingEnabled')}
              value={einvoicingEnabled ? 'yes' : 'no'}
              onChange={(e) => setEinvoicingEnabled(e.target.value === 'yes')}
              options={[
                { value: 'yes', label: t('common.yes') },
                { value: 'no', label: t('common.no') },
              ]}
            />
            {canSeed ? (
              <Button
                disabled={seedState.isLoading}
                onClick={() =>
                  void seed({ legalEntityId })
                    .unwrap()
                    .then(() => {
                      setNotice(t('tax.settings.seeded'))
                      void configQuery.refetch()
                      void codesQuery.refetch()
                    })
                    .catch((caught) => setError(tm(normalizeApiError(caught).message)))
                }
              >
                {t('tax.codes.seed')}
              </Button>
            ) : null}
            {canManage ? (
              <Button disabled={updateState.isLoading} onClick={() => void saveSettings()}>
                {t('common.save')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-muted mt-3 text-sm">{t('tax.settings.selectEntity')}</p>
      )}
      <p className="text-muted mt-3 text-sm">{t('tax.settings.setupHint')}</p>
      <p className="text-muted text-sm">{t('tax.settings.secretNote')}</p>
    </>
  )
}
