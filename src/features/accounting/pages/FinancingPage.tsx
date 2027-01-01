import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PERMISSIONS } from '@/app/router/access'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Input, Select } from '@/components/ui/Input'
import { appConfig } from '@/config/app.config'
import {
  useActivateFinanceAgreementMutation,
  useCreateFinanceAgreementMutation,
  useCreateInvestorInterestMutation,
  useGetFinanceAgreementQuery,
  useGetFinanceAgreementsQuery,
  useGetInvestorInterestsQuery,
  useLazyPreviewFinancePaymentQuery,
  useRecordFinancePaymentMutation,
} from '@/features/accounting/api/accountingApi'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type AgreementRow = {
  id: string
  agreementNumber: string
  agreementType: string
  legalOwnerName: string
  principal: string
  remainingPrincipal: string
  status: string
}

type ScheduleRow = {
  installmentNumber: number
  dueDate: string
  openingPrincipal: string
  interestAmount: string
  principalRepayment: string
  totalInstallment: string
  closingPrincipal: string
  status: string
}

type InvestorRow = {
  id: string
  investorName: string
  sharePercent: string
  status: string
}

export function FinancingPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('accounting.financing.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const legalEntities = useLegalEntityOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [legalEntityId, setLegalEntityId] = useState('')
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: Boolean(legalEntityId) && !organizationScope.needsOrganization,
  })
  const [branchId, setBranchId] = useState('')
  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => !legalEntityId || branch.legalEntityId === legalEntityId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, legalEntityId],
  )
  const [selectedId, setSelectedId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('1000.00')
  const [paymentDate, setPaymentDate] = useState(todayDateInput())
  const [paymentKind, setPaymentKind] = useState('INSTALLMENT')
  const [preview, setPreview] = useState<Record<string, unknown>>()
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [showAgreementForm, setShowAgreementForm] = useState(false)
  const [showInvestorForm, setShowInvestorForm] = useState(false)
  const [agreementForm, setAgreementForm] = useState({
    agreementNumber: '',
    agreementType: 'FINANCED',
    legalOwnerName: '',
    counterpartyName: '',
    principal: '',
    interestRatePercent: '6.00',
    installmentCount: '48',
    startsOn: todayDateInput(),
    firstInstallmentDate: todayDateInput(),
    paymentFrequency: 'MONTHLY',
    installmentAmount: '',
    downPayment: '0.00',
    fees: '0.00',
    balloonPayment: '0.00',
    interestMethod: 'REDUCING_BALANCE',
    agreementReference: '',
  })
  const [investorForm, setInvestorForm] = useState({
    investorName: '',
    investorReference: '',
    sharePercent: '',
  })
  const canManage = can(PERMISSIONS.accountingManageFinancing)

  const agreementsQuery = useGetFinanceAgreementsQuery(
    {
      page: 1,
      pageSize: 50,
      legalEntityId: legalEntityId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const investorsQuery = useGetInvestorInterestsQuery(
    {
      page: 1,
      pageSize: 50,
      legalEntityId: legalEntityId || undefined,
      organizationId: organizationScope.organizationId,
    },
    { skip: organizationScope.needsOrganization },
  )
  const detailQuery = useGetFinanceAgreementQuery(selectedId, { skip: !selectedId })
  const [createAgreement, createState] = useCreateFinanceAgreementMutation()
  const [activateAgreement, activateState] = useActivateFinanceAgreementMutation()
  const [createInvestor, investorState] = useCreateInvestorInterestMutation()
  const [recordPayment, paymentState] = useRecordFinancePaymentMutation()
  const [loadPreview] = useLazyPreviewFinancePaymentQuery()
  const schedule = (detailQuery.data?.schedule as ScheduleRow[] | undefined) ?? []
  const reports = detailQuery.data?.reports as Record<string, unknown> | undefined

  const selected = useMemo(
    () =>
      (agreementsQuery.data?.items as AgreementRow[] | undefined)?.find((row) => row.id === selectedId),
    [agreementsQuery.data, selectedId],
  )

  const agreementColumns: DataTableColumn<AgreementRow>[] = [
    {
      id: 'number',
      header: t('accounting.financing.agreementNumber'),
      cell: (row) => <span dir="ltr">{row.agreementNumber}</span>,
    },
    { id: 'type', header: t('accounting.financing.agreementType'), cell: (row) => row.agreementType },
    { id: 'owner', header: t('accounting.financing.legalOwner'), cell: (row) => row.legalOwnerName },
    {
      id: 'principal',
      header: t('accounting.financing.principal'),
      cell: (row) => <span dir="ltr">{row.principal}</span>,
    },
    {
      id: 'remaining',
      header: t('accounting.financing.remaining'),
      cell: (row) => <span dir="ltr">{row.remainingPrincipal}</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
          {t('accounting.financing.select')}
        </Button>
      ),
    },
  ]

  const investorColumns: DataTableColumn<InvestorRow>[] = [
    { id: 'name', header: t('accounting.financing.investorName'), cell: (row) => row.investorName },
    {
      id: 'share',
      header: t('accounting.financing.sharePercent'),
      cell: (row) => <span dir="ltr">{row.sharePercent}%</span>,
    },
    { id: 'status', header: t('common.status'), cell: (row) => row.status },
  ]

  async function submitAgreement() {
    if (!legalEntityId || !branchId) {
      setError(t('accounting.financing.entityBranchRequired'))
      return
    }
    if (
      !agreementForm.agreementNumber.trim() ||
      !agreementForm.legalOwnerName.trim() ||
      !agreementForm.principal ||
      !agreementForm.startsOn ||
      !Number.isInteger(Number(agreementForm.installmentCount)) ||
      Number(agreementForm.installmentCount) < 1 ||
      Number(agreementForm.installmentCount) > 600
    ) {
      setError(t('accounting.financing.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      const created = await createAgreement({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        branchId,
        agreementNumber: agreementForm.agreementNumber.trim(),
        agreementType: agreementForm.agreementType,
        legalOwnerName: agreementForm.legalOwnerName.trim(),
        counterpartyName: agreementForm.counterpartyName.trim() || undefined,
        principal: agreementForm.principal,
        interestRatePercent: agreementForm.interestRatePercent,
        installmentCount: Number(agreementForm.installmentCount),
        startsOn: new Date(`${agreementForm.startsOn}T00:00:00.000Z`).toISOString(),
        firstInstallmentDate: new Date(`${agreementForm.firstInstallmentDate}T00:00:00.000Z`).toISOString(),
        durationMonths: Number(agreementForm.installmentCount),
        paymentFrequency: agreementForm.paymentFrequency,
        installmentAmount: agreementForm.installmentAmount || undefined,
        downPayment: agreementForm.downPayment || '0.00',
        fees: agreementForm.fees || '0.00',
        balloonPayment: agreementForm.balloonPayment || '0.00',
        interestMethod: agreementForm.interestMethod,
        agreementReference: agreementForm.agreementReference.trim() || undefined,
        activate: true,
      }).unwrap()
      setSelectedId(String(created.id))
      setAgreementForm({
        agreementNumber: '',
        agreementType: 'FINANCED',
        legalOwnerName: '',
        counterpartyName: '',
        principal: '',
        interestRatePercent: '6.00',
        installmentCount: '48',
        startsOn: todayDateInput(),
        firstInstallmentDate: todayDateInput(),
        paymentFrequency: 'MONTHLY',
        installmentAmount: '',
        downPayment: '0.00',
        fees: '0.00',
        balloonPayment: '0.00',
        interestMethod: 'REDUCING_BALANCE',
        agreementReference: '',
      })
      setShowAgreementForm(false)
      setSuccess(t('accounting.financing.agreementCreated'))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function submitInvestor() {
    if (!legalEntityId || !branchId) {
      setError(t('accounting.financing.entityBranchRequired'))
      return
    }
    if (!investorForm.investorName.trim() || !investorForm.sharePercent) {
      setError(t('accounting.financing.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await createInvestor({
        organizationId: organizationScope.organizationId,
        legalEntityId,
        branchId,
        investorName: investorForm.investorName.trim(),
        investorReference: investorForm.investorReference.trim() || undefined,
        sharePercent: investorForm.sharePercent,
      }).unwrap()
      setInvestorForm({ investorName: '', investorReference: '', sharePercent: '' })
      setShowInvestorForm(false)
      setSuccess(t('accounting.financing.investorCreated'))
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPreview() {
    if (!selected) return
    setError(undefined)
    setSuccess(undefined)
    try {
      setPreview(
        await loadPreview({
          id: selected.id,
          paymentAmount: paymentKind === 'EARLY_SETTLEMENT' ? '0.00' : paymentAmount,
          paymentDate: new Date(`${paymentDate}T00:00:00.000Z`).toISOString(),
          kind: paymentKind,
        }).unwrap(),
      )
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function runPayment() {
    if (!selected) return
    setError(undefined)
    setSuccess(undefined)
    try {
      await recordPayment({
        id: selected.id,
        body: {
          paymentAmount: paymentKind === 'EARLY_SETTLEMENT' ? '0.01' : paymentAmount,
          paymentDate: new Date(`${paymentDate}T00:00:00.000Z`).toISOString(),
          kind: paymentKind,
          post: true,
          useBank: true,
        },
      }).unwrap()
      setPreview(undefined)
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <>
      <PageHeader
        title={t('accounting.financing.title')}
        description={t('accounting.financing.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName({ variant: 'secondary' })} to={appConfig.routes.accountingJournals}>
              {t('accounting.overview.links.journals')}
            </Link>
            {canManage ? (
              <>
                <Button type="button" onClick={() => setShowAgreementForm((current) => !current)}>
                  {showAgreementForm ? t('common.cancel') : t('accounting.financing.createAgreement')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowInvestorForm((current) => !current)}
                >
                  {showInvestorForm ? t('common.cancel') : t('accounting.financing.createInvestor')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label={t('accounting.fields.legalEntity')}
          value={legalEntityId}
          onChange={(event) => {
            setLegalEntityId(event.target.value)
            setBranchId('')
          }}
          options={[{ value: '', label: t('common.none') }, ...legalEntities.options]}
        />
        <Select
          label={t('accounting.fields.branch')}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[{ value: '', label: t('common.none') }, ...branchOptions]}
        />
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {showAgreementForm && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-3">
          <Input
            label={t('accounting.financing.agreementNumber')}
            value={agreementForm.agreementNumber}
            onChange={(event) => setAgreementForm((current) => ({ ...current, agreementNumber: event.target.value }))}
            maxLength={40}
            required
          />
          <Select
            label={t('accounting.financing.agreementType')}
            value={agreementForm.agreementType}
            onChange={(event) => setAgreementForm((current) => ({ ...current, agreementType: event.target.value }))}
            options={[
              { value: 'OWNED', label: t('accounting.financing.types.owned') },
              { value: 'BORROWED', label: t('accounting.financing.types.borrowed') },
              { value: 'FINANCED', label: t('accounting.financing.types.financed') },
              { value: 'LEASED', label: t('accounting.financing.types.leased') },
              { value: 'INVESTOR', label: t('accounting.financing.types.investor') },
            ]}
          />
          <Input
            label={t('accounting.financing.legalOwner')}
            value={agreementForm.legalOwnerName}
            onChange={(event) => setAgreementForm((current) => ({ ...current, legalOwnerName: event.target.value }))}
            maxLength={200}
            required
          />
          <Input
            label={t('accounting.financing.counterparty')}
            value={agreementForm.counterpartyName}
            onChange={(event) => setAgreementForm((current) => ({ ...current, counterpartyName: event.target.value }))}
            maxLength={200}
          />
          <Input
            label={t('accounting.financing.principal')}
            value={agreementForm.principal}
            onChange={(event) => setAgreementForm((current) => ({ ...current, principal: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('accounting.financing.interestRatePercent')}
            value={agreementForm.interestRatePercent}
            onChange={(event) => setAgreementForm((current) => ({ ...current, interestRatePercent: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('accounting.financing.installmentCount')}
            type="number"
            min={1}
            max={600}
            value={agreementForm.installmentCount}
            onChange={(event) => setAgreementForm((current) => ({ ...current, installmentCount: event.target.value }))}
            required
          />
          <Input
            label={t('accounting.financing.startsOn')}
            type="date"
            value={agreementForm.startsOn}
            onChange={(event) => setAgreementForm((current) => ({ ...current, startsOn: event.target.value }))}
            required
          />
          <Input
            label={t('accounting.financing.firstInstallmentDate')}
            type="date"
            value={agreementForm.firstInstallmentDate}
            onChange={(event) => setAgreementForm((current) => ({ ...current, firstInstallmentDate: event.target.value }))}
            required
          />
          <Select
            label={t('accounting.financing.paymentFrequency')}
            value={agreementForm.paymentFrequency}
            onChange={(event) => setAgreementForm((current) => ({ ...current, paymentFrequency: event.target.value }))}
            options={[
              { value: 'WEEKLY', label: t('accounting.financing.frequencies.weekly') },
              { value: 'MONTHLY', label: t('accounting.financing.frequencies.monthly') },
              { value: 'QUARTERLY', label: t('accounting.financing.frequencies.quarterly') },
              { value: 'YEARLY', label: t('accounting.financing.frequencies.yearly') },
            ]}
          />
          <Select
            label={t('accounting.financing.interestMethod')}
            value={agreementForm.interestMethod}
            onChange={(event) => setAgreementForm((current) => ({ ...current, interestMethod: event.target.value }))}
            options={[
              { value: 'REDUCING_BALANCE', label: t('accounting.financing.methods.reducing') },
              { value: 'FLAT', label: t('accounting.financing.methods.flat') },
            ]}
          />
          <Input
            label={t('accounting.financing.installmentAmount')}
            value={agreementForm.installmentAmount}
            onChange={(event) => setAgreementForm((current) => ({ ...current, installmentAmount: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
          />
          <Input
            label={t('accounting.financing.downPayment')}
            value={agreementForm.downPayment}
            onChange={(event) => setAgreementForm((current) => ({ ...current, downPayment: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
          />
          <Input
            label={t('accounting.financing.fees')}
            value={agreementForm.fees}
            onChange={(event) => setAgreementForm((current) => ({ ...current, fees: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
          />
          <Input
            label={t('accounting.financing.balloonPayment')}
            value={agreementForm.balloonPayment}
            onChange={(event) => setAgreementForm((current) => ({ ...current, balloonPayment: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
          />
          <Input
            label={t('accounting.financing.agreementReference')}
            value={agreementForm.agreementReference}
            onChange={(event) => setAgreementForm((current) => ({ ...current, agreementReference: event.target.value }))}
          />
          <div className="md:col-span-2 xl:col-span-3">
            <Button type="button" disabled={createState.isLoading} onClick={() => void submitAgreement()}>
              {t('accounting.financing.createAgreement')}
            </Button>
          </div>
        </section>
      ) : null}
      {showInvestorForm && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-4">
          <Input
            label={t('accounting.financing.investorName')}
            value={investorForm.investorName}
            onChange={(event) => setInvestorForm((current) => ({ ...current, investorName: event.target.value }))}
            maxLength={200}
            required
          />
          <Input
            label={t('accounting.financing.investorReference')}
            value={investorForm.investorReference}
            onChange={(event) => setInvestorForm((current) => ({ ...current, investorReference: event.target.value }))}
            maxLength={80}
          />
          <Input
            label={t('accounting.financing.sharePercent')}
            value={investorForm.sharePercent}
            onChange={(event) => setInvestorForm((current) => ({ ...current, sharePercent: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <div className="flex items-end">
            <Button type="button" disabled={investorState.isLoading} onClick={() => void submitInvestor()}>
              {t('accounting.financing.createInvestor')}
            </Button>
          </div>
        </section>
      ) : null}

      <QueryState
        data={agreementsQuery.data}
        isLoading={agreementsQuery.isLoading}
        error={agreementsQuery.error}
        onRetry={agreementsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.financing.emptyAgreements')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={agreementColumns} rows={data.items as AgreementRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>

      {selected && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4">
          <p className="text-muted text-sm">
            {t('accounting.financing.selected')}: {selected.agreementNumber} · remaining{' '}
            <span dir="ltr">{selected.remainingPrincipal}</span>
          </p>
          {selected.status === 'draft' || selected.status === 'DRAFT' ? (
            <Button
              type="button"
              disabled={activateState.isLoading}
              onClick={() => void activateAgreement(selected.id).unwrap().catch((err) => setError(normalizeApiError(err).message))}
            >
              {t('accounting.financing.activate')}
            </Button>
          ) : null}
          {reports ? (
            <p className="text-muted text-sm" dir="ltr">
              {t('accounting.financing.totalFinanced')} {String(reports.totalFinancedAmount)} ·{' '}
              {t('accounting.financing.remaining')} {String(reports.principalOutstanding)} ·{' '}
              {t('accounting.financing.interestPaid')} {String(reports.interestPaid)} ·{' '}
              {t('accounting.financing.futureInstallments')} {String(reports.futureInstallments)} ·{' '}
              {t('accounting.financing.overdueInstallments')} {String(reports.overdueInstallments)} ·{' '}
              {t('accounting.financing.earlySettlement')} {String(reports.earlySettlementAmount)} ·{' '}
              {t('accounting.financing.vehicleFinancingCost')} {String(reports.vehicleFinancingCost)}
            </p>
          ) : null}
          <div className="grid gap-3 md:grid-cols-4">
            <Input
              label={t('accounting.financing.paymentAmount')}
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              dir="ltr"
            />
            <Input
              label={t('accounting.financing.paymentDate')}
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
            />
            <Select
              label={t('accounting.financing.paymentKind')}
              value={paymentKind}
              onChange={(event) => setPaymentKind(event.target.value)}
              options={[
                { value: 'INSTALLMENT', label: t('accounting.financing.kinds.installment') },
                { value: 'PARTIAL', label: t('accounting.financing.kinds.partial') },
                { value: 'EXTRA_PRINCIPAL', label: t('accounting.financing.kinds.extra') },
                { value: 'EARLY_SETTLEMENT', label: t('accounting.financing.kinds.early') },
              ]}
            />
            <Button type="button" variant="secondary" onClick={() => void runPreview()}>
              {t('accounting.financing.preview')}
            </Button>
            <Button type="button" disabled={paymentState.isLoading} onClick={() => void runPayment()}>
              {t('accounting.financing.recordPayment')}
            </Button>
          </div>
          {preview ? (
            <Alert tone="info" title={t('accounting.financing.previewResult')}>
              <span dir="ltr">
                principal {String(preview.principalPortion)} · interest {String(preview.interestPortion)} · fees{' '}
                {String(preview.feePortion ?? '0.00')} · remaining {String(preview.remainingPrincipalAfter)}
              </span>
            </Alert>
          ) : null}
          {schedule.length > 0 ? (
            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium">{t('accounting.financing.schedule')}</p>
              <DataTable
                columns={[
                  { id: 'n', header: '#', cell: (row) => String(row.installmentNumber) },
                  { id: 'due', header: t('accounting.financing.dueDate'), cell: (row) => row.dueDate.slice(0, 10) },
                  { id: 'open', header: t('accounting.financing.openingPrincipal'), cell: (row) => row.openingPrincipal },
                  { id: 'int', header: t('accounting.financing.interestAmount'), cell: (row) => row.interestAmount },
                  { id: 'prin', header: t('accounting.financing.principalRepayment'), cell: (row) => row.principalRepayment },
                  { id: 'tot', header: t('accounting.financing.installmentAmount'), cell: (row) => row.totalInstallment },
                  { id: 'close', header: t('accounting.financing.closingPrincipal'), cell: (row) => row.closingPrincipal },
                  { id: 'st', header: t('common.status'), cell: (row) => row.status },
                ]}
                rows={schedule}
                rowKey={(row) => String(row.installmentNumber)}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      <h2 className="text-lg font-semibold">{t('accounting.financing.investors')}</h2>
      <QueryState
        data={investorsQuery.data}
        isLoading={investorsQuery.isLoading}
        error={investorsQuery.error}
        onRetry={investorsQuery.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('accounting.financing.emptyInvestors')}
      >
        {(data) => (
          <div className="border-line bg-surface overflow-x-auto rounded-lg border">
            <DataTable columns={investorColumns} rows={data.items as InvestorRow[]} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </>
  )
}
