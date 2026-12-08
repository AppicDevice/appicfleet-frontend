import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import {
  useApplyPriceRuleMutation,
  useDisablePriceRuleMutation,
  useGetPriceRulesQuery,
} from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { formatDateTime } from '@/utils/formatDate'

export function PriceRulesDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t, locale, tm } = useTranslation()
  const organizationScope = useOrganizationScope()
  const query = useGetPriceRulesQuery(
    organizationScope.organizationId
      ? { organizationId: organizationScope.organizationId }
      : undefined,
    { skip: !open || organizationScope.needsOrganization },
  )
  const [applyRule, applyState] = useApplyPriceRuleMutation()
  const [disableRule, disableState] = useDisablePriceRuleMutation()
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [percentChange, setPercentChange] = useState('5')
  const [rateType, setRateType] = useState('all')

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await applyRule({
        name: name.trim(),
        percentChange: Number(percentChange),
        rateType,
        organizationId: organizationScope.organizationId,
      }).unwrap()
      setName('')
      setPercentChange('5')
      setRateType('all')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function onDisable(id: string) {
    setError(null)
    try {
      await disableRule(id).unwrap()
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <Modal
      open={open}
      size="wide"
      title={t('vehicles.priceRules.title')}
      description={t('vehicles.priceRules.description')}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        <form className="grid gap-3 md:grid-cols-3" onSubmit={onSubmit}>
          <Input
            label={t('vehicles.priceRules.name')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <Input
            label={t('vehicles.priceRules.percentChange')}
            value={percentChange}
            onChange={(event) => setPercentChange(event.target.value)}
            numeric="decimal"
            required
          />
          <Select
            label={t('vehicles.priceRules.rateType')}
            value={rateType}
            onChange={(event) => setRateType(event.target.value)}
            options={[
              { value: 'all', label: t('vehicles.priceRules.allRates') },
              { value: 'daily', label: t('vehicles.rateType.daily') },
              { value: 'weekly', label: t('vehicles.rateType.weekly') },
              { value: 'monthly', label: t('vehicles.rateType.monthly') },
            ]}
          />
          <div className="md:col-span-3">
            <Button type="submit" size="sm" disabled={applyState.isLoading}>
              {t('vehicles.priceRules.apply')}
            </Button>
          </div>
        </form>

        <div className="border-line divide-line max-h-72 divide-y overflow-auto rounded-xl border">
          {(query.data?.items ?? []).length === 0 ? (
            <p className="text-muted p-4 text-sm">{t('vehicles.priceRules.empty')}</p>
          ) : (
            (query.data?.items ?? []).map((row) => {
              const id = String(row.id ?? '')
              const status = String(row.status ?? '')
              return (
                <div key={id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                  <div className="grid gap-1">
                    <p className="text-ink font-medium">{String(row.name ?? '')}</p>
                    <p className="text-muted">
                      {String(row.percentChange ?? 0)}% · {String(row.rateType ?? '')} · {status} ·{' '}
                      {formatDateTime(String(row.createdAt ?? ''), locale)}
                    </p>
                  </div>
                  {status === 'active' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disableState.isLoading}
                      onClick={() => void onDisable(id)}
                    >
                      {t('vehicles.priceRules.disable')}
                    </Button>
                  ) : null}
                </div>
              )
            })
          )}
        </div>

        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}
