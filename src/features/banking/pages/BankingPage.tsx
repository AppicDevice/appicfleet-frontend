import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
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
  useAutoMatchBankStatementMutation,
  useBankChequeActionMutation,
  useCreateBankAccountMutation,
  useCreateBankChargeMutation,
  useCreateBankChequeMutation,
  useCreateBankTransferMutation,
  useGetBankAccountsQuery,
  useGetBankChequesQuery,
  useGetBankStatementQuery,
  useGetBankStatementsQuery,
  useGetBankTransactionsQuery,
  useGetBankTransfersQuery,
  useIgnoreStatementLineMutation,
  useImportBankStatementMutation,
  useMatchStatementLineMutation,
  useReconcileBankStatementMutation,
} from '@/features/banking/api/bankingApi'
import type {
  BankAccount,
  BankCheque,
  BankStatement,
  BankStatementDetail,
  BankTransaction,
  BankTransfer,
} from '@/features/banking/schemas/banking.schema'
import { parseBankStatementCsv } from '@/features/banking/utils/bankStatementCsv'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useGetAccountsQuery } from '@/features/accounting/api/accountingApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { todayDateInput } from '@/utils/dates'

type BankingTab = 'accounts' | 'transactions' | 'statements' | 'transfers' | 'cheques'

const TABS: BankingTab[] = ['accounts', 'transactions', 'statements', 'transfers', 'cheques']

function displayStatus(status: string) {
  return status.replace(/_/g, ' ').toUpperCase()
}

function accountLabel(account: BankAccount) {
  return `${account.name} · ${account.bankName} · ${account.currency}`
}

export function BankingPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('banking.title'))
  const { can } = usePermissions()
  const organizationScope = useOrganizationScope()
  const [tab, setTab] = useState<BankingTab>('accounts')

  return (
    <>
      <PageHeader
        title={t('banking.title')}
        description={t('banking.description')}
        action={
          can(PERMISSIONS.accountingView) ? (
            <Link
              className={buttonClassName({ variant: 'secondary' })}
              to={appConfig.routes.accountingAccounts}
            >
              {t('navigation.chartOfAccounts')}
            </Link>
          ) : undefined
        }
      />
      <div className="border-line flex flex-wrap gap-2 border-b pb-3" role="tablist">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={
              tab === item
                ? 'bg-brand text-brand-contrast rounded-lg px-4 py-2 text-sm font-medium'
                : 'text-muted hover:bg-control rounded-lg px-4 py-2 text-sm font-medium'
            }
            onClick={() => setTab(item)}
          >
            {t(`banking.tabs.${item}` as never)}
          </button>
        ))}
      </div>
      {tab === 'accounts' ? (
        <AccountsTab organizationId={organizationScope.organizationId} skip={organizationScope.needsOrganization} />
      ) : null}
      {tab === 'transactions' ? (
        <TransactionsTab organizationId={organizationScope.organizationId} skip={organizationScope.needsOrganization} />
      ) : null}
      {tab === 'statements' ? (
        <StatementsTab organizationId={organizationScope.organizationId} skip={organizationScope.needsOrganization} />
      ) : null}
      {tab === 'transfers' ? (
        <TransfersTab organizationId={organizationScope.organizationId} skip={organizationScope.needsOrganization} />
      ) : null}
      {tab === 'cheques' ? (
        <ChequesTab organizationId={organizationScope.organizationId} skip={organizationScope.needsOrganization} />
      ) : null}
    </>
  )
}

function AccountsTab({ organizationId, skip }: { organizationId?: string; skip: boolean }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const legalEntities = useLegalEntityOptions({ organizationId, enabled: !skip })
  const [legalEntityId, setLegalEntityId] = useState('')
  const [branchId, setBranchId] = useState('')
  const branches = useBranchOptions({ organizationId, enabled: !skip && Boolean(legalEntityId) })
  const branchOptions = useMemo(
    () =>
      branches.items
        .filter((branch) => branch.legalEntityId === legalEntityId)
        .map((branch) => ({ value: branch.id, label: branch.name })),
    [branches.items, legalEntityId],
  )
  useEffect(() => {
    if (!legalEntityId && legalEntities.options[0]) setLegalEntityId(legalEntities.options[0].value)
  }, [legalEntities.options, legalEntityId])
  useEffect(() => {
    if (!branchId && branchOptions[0]) setBranchId(branchOptions[0].value)
  }, [branchOptions, branchId])
  const accounts = useGetBankAccountsQuery(
    { page: 1, pageSize: 100, organizationId },
    { skip },
  )
  const glAccounts = useGetAccountsQuery(
    { page: 1, pageSize: 100, organizationId, legalEntityId: legalEntityId || undefined, accountType: 'asset' },
    { skip: skip || !legalEntityId },
  )
  const [createAccount, createState] = useCreateBankAccountMutation()
  const canManage = can(PERMISSIONS.bankingManage)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [form, setForm] = useState({
    name: '',
    bankName: '',
    accountNumber: '',
    currency: 'AED',
    glAccountId: '',
    iban: '',
    swiftCode: '',
    openingBalance: '0.00',
  })

  const postableAssets = useMemo(
    () =>
      (glAccounts.data?.items ?? []).filter(
        (account) =>
          account.accountType.toLowerCase() === 'asset' &&
          account.isActive &&
          account.isPostable !== false &&
          account.canPost !== false,
      ),
    [glAccounts.data],
  )
  useEffect(() => {
    if (form.glAccountId || !postableAssets.length) return
    const bank = postableAssets.find((account) => account.code === '1110') ?? postableAssets[0]
    setForm((current) => ({ ...current, glAccountId: bank.id }))
  }, [form.glAccountId, postableAssets])
  const accountColumns: DataTableColumn<BankAccount>[] = [
    { id: 'name', header: t('banking.fields.name'), cell: (row) => row.name },
    { id: 'bank', header: t('banking.fields.bankName'), cell: (row) => row.bankName },
    {
      id: 'number',
      header: t('banking.fields.accountNumber'),
      cell: (row) => <span dir="ltr">{row.accountNumber}</span>,
    },
    { id: 'currency', header: t('banking.fields.currency'), cell: (row) => row.currency },
    {
      id: 'balance',
      header: t('banking.fields.openingBalance'),
      cell: (row) => <span dir="ltr">{row.openingBalance}</span>,
    },
    {
      id: 'book',
      header: t('banking.fields.bookBalance'),
      cell: (row) => <span dir="ltr">{row.bookBalance ?? row.openingBalance}</span>,
    },
    {
      id: 'gl',
      header: t('banking.fields.glBalance'),
      cell: (row) => (
        <span dir="ltr">
          {row.glAccountCode ? `${row.glAccountCode} · ` : ''}
          {row.glBalance ?? '—'}
          {row.glAgrees === false ? ` · ${t('banking.fields.glMismatch')}` : ''}
        </span>
      ),
    },
    { id: 'status', header: t('common.status'), cell: (row) => displayStatus(row.status) },
  ]

  async function submitAccount() {
    if (!organizationId || !legalEntityId || !branchId || !form.name.trim() || !form.bankName.trim() ||
      (!form.accountNumber.trim() && !form.iban.trim()) || !form.glAccountId || !/^[A-Z]{3}$/.test(form.currency)) {
      setError(t('banking.errors.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await createAccount({
        organizationId,
        legalEntityId,
        branchId,
        ...form,
        name: form.name.trim(),
        bankName: form.bankName.trim(),
        accountNumber: form.accountNumber.trim() || undefined,
        currency: form.currency.toUpperCase(),
        openingBalance: form.openingBalance.replace(/,/g, ''),
        iban: form.iban.trim() || undefined,
        swiftCode: form.swiftCode.trim() || undefined,
      }).unwrap()
      setSuccess(t('banking.result.accountCreated'))
      setForm({
        name: '',
        bankName: '',
        accountNumber: '',
        currency: 'AED',
        glAccountId: '',
        iban: '',
        swiftCode: '',
        openingBalance: '0.00',
      })
      setLegalEntityId('')
      setBranchId('')
      setShowForm(false)
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted text-sm">{t('banking.hints.maskedAccount')}</p>
        {canManage ? (
          <Button type="button" onClick={() => setShowForm((current) => !current)}>
            {showForm ? t('banking.actions.cancel') : t('banking.actions.addAccount')}
          </Button>
        ) : null}
      </div>
      {success ? <Alert tone="success">{success}</Alert> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {showForm && canManage ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-3">
          <Select
            label={t('banking.fields.legalEntity')}
            value={legalEntityId}
            onChange={(event) => {
              setLegalEntityId(event.target.value)
              setBranchId('')
              setForm((current) => ({ ...current, glAccountId: '' }))
            }}
            options={[
              { value: '', label: t('common.none') },
              ...legalEntities.options,
            ]}
            required
          />
          <Select
            label={t('banking.fields.branch')}
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            options={[{ value: '', label: t('common.none') }, ...branchOptions]}
            disabled={!legalEntityId}
            required
          />
          <Input
            label={t('banking.fields.name')}
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.bankName')}
            value={form.bankName}
            onChange={(event) => setForm((current) => ({ ...current, bankName: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.accountNumber')}
            value={form.accountNumber}
            onChange={(event) => setForm((current) => ({ ...current, accountNumber: event.target.value }))}
            autoComplete="off"
            dir="ltr"
          />
          <Input
            label={t('banking.fields.currency')}
            value={form.currency}
            onChange={(event) =>
              setForm((current) => ({ ...current, currency: event.target.value.toUpperCase().slice(0, 3) }))
            }
            maxLength={3}
            dir="ltr"
            required
          />
          <Select
            label={t('banking.fields.glAccount')}
            value={form.glAccountId}
            onChange={(event) => setForm((current) => ({ ...current, glAccountId: event.target.value }))}
            options={[
              { value: '', label: t('common.none') },
              ...postableAssets.map((account) => ({
                value: account.id,
                label: `${account.code} · ${account.name}`,
              })),
            ]}
            required
          />
          <Input
            label={t('banking.fields.openingBalance')}
            value={form.openingBalance}
            onChange={(event) => setForm((current) => ({ ...current, openingBalance: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.iban')}
            value={form.iban}
            onChange={(event) => setForm((current) => ({ ...current, iban: event.target.value }))}
            dir="ltr"
          />
          <Input
            label={t('banking.fields.swiftCode')}
            value={form.swiftCode}
            onChange={(event) => setForm((current) => ({ ...current, swiftCode: event.target.value }))}
            dir="ltr"
          />
          {!postableAssets.length ? (
            <Alert tone="warning">{t('banking.hints.noGlAccounts')}</Alert>
          ) : null}
          <div className="md:col-span-2 xl:col-span-3">
            <Button
              type="button"
              disabled={createState.isLoading || !postableAssets.length}
              onClick={() => void submitAccount()}
            >
              {t('banking.actions.save')}
            </Button>
          </div>
        </section>
      ) : null}
      <QueryState
        data={accounts.data}
        isLoading={accounts.isLoading}
        error={accounts.error}
        onRetry={accounts.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('banking.empty.accounts')}
      >
        {(data) => (
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable columns={accountColumns} rows={data.items} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </section>
  )
}

function TransactionsTab({ organizationId, skip }: { organizationId?: string; skip: boolean }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const accounts = useGetBankAccountsQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const [bankAccountId, setBankAccountId] = useState('')
  const transactions = useGetBankTransactionsQuery(
    { page: 1, pageSize: 100, organizationId, bankAccountId },
    { skip: skip || !bankAccountId },
  )
  const [createCharge, chargeState] = useCreateBankChargeMutation()
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [form, setForm] = useState({
    amount: '',
    chargeDate: todayDateInput(),
    description: '',
    reference: '',
  })
  const columns: DataTableColumn<BankTransaction>[] = [
    { id: 'date', header: t('banking.fields.lineDate'), cell: (row) => <span dir="ltr">{row.date}</span> },
    { id: 'kind', header: t('banking.fields.kind'), cell: (row) => displayStatus(row.kind) },
    { id: 'description', header: t('banking.fields.description'), cell: (row) => row.description },
    { id: 'party', header: t('banking.fields.counterparty'), cell: (row) => row.counterparty ?? '—' },
    { id: 'reference', header: t('banking.fields.reference'), cell: (row) => row.reference ?? row.bankTransactionId ?? '—' },
    { id: 'amount', header: t('banking.fields.amount'), cell: (row) => <span dir="ltr">{row.signedAmount}</span> },
  ]

  async function submitCharge() {
    if (!organizationId || !bankAccountId || !form.amount || !form.description.trim() || !form.chargeDate) {
      setError(t('banking.errors.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await createCharge({
        organizationId,
        bankAccountId,
        amount: form.amount.replace(/,/g, ''),
        chargeDate: form.chargeDate,
        description: form.description.trim(),
        reference: form.reference.trim() || undefined,
      }).unwrap()
      setSuccess(t('banking.result.chargePosted'))
      setForm((current) => ({ ...current, amount: '', description: '', reference: '' }))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  return (
    <section className="grid gap-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      <Select
        label={t('banking.fields.bankAccount')}
        value={bankAccountId}
        onChange={(event) => setBankAccountId(event.target.value)}
        options={[
          { value: '', label: t('common.none') },
          ...(accounts.data?.items ?? []).map((account) => ({ value: account.id, label: accountLabel(account) })),
        ]}
      />
      {can(PERMISSIONS.bankingManage) && bankAccountId ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-4">
          <Input
            label={t('banking.fields.amount')}
            value={form.amount}
            onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.lineDate')}
            type="date"
            value={form.chargeDate}
            onChange={(event) => setForm((current) => ({ ...current, chargeDate: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.description')}
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.reference')}
            value={form.reference}
            onChange={(event) => setForm((current) => ({ ...current, reference: event.target.value }))}
          />
          <div className="flex items-end">
            <Button type="button" disabled={chargeState.isLoading} onClick={() => void submitCharge()}>
              {t('banking.actions.postCharge')}
            </Button>
          </div>
        </section>
      ) : null}
      {bankAccountId ? (
        <QueryState
          data={transactions.data}
          isLoading={transactions.isLoading}
          error={transactions.error}
          onRetry={transactions.refetch}
          isEmpty={(data) => data.items.length === 0}
          emptyTitle={t('banking.empty.transactions')}
        >
          {(data) => (
            <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
              <DataTable columns={columns} rows={data.items} rowKey={(row) => `${row.kind}-${row.id}`} />
            </div>
          )}
        </QueryState>
      ) : (
        <p className="text-muted text-sm">{t('banking.hints.selectAccount')}</p>
      )}
    </section>
  )
}

function StatementsTab({ organizationId, skip }: { organizationId?: string; skip: boolean }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const accounts = useGetBankAccountsQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const statements = useGetBankStatementsQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const [importStatement, importState] = useImportBankStatementMutation()
  const [matchLine, matchState] = useMatchStatementLineMutation()
  const [autoMatch, autoMatchState] = useAutoMatchBankStatementMutation()
  const [ignoreLine, ignoreState] = useIgnoreStatementLineMutation()
  const [reconcileStatement, reconcileState] = useReconcileBankStatementMutation()
  const [ignoreReason, setIgnoreReason] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [selectedLineId, setSelectedLineId] = useState('')
  const [targetType, setTargetType] = useState('PAYMENT')
  const [targetId, setTargetId] = useState('')
  const [matchNotes, setMatchNotes] = useState('')
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [csvLines, setCsvLines] = useState<
    Array<{
      lineDate: string
      description: string
      amount: string
      reference?: string
      counterparty?: string
      bankTransactionId?: string
    }>
  >([])
  const [form, setForm] = useState({
    bankAccountId: '',
    statementDate: todayDateInput(),
    periodStart: '',
    periodEnd: '',
    openingBalance: '0.00',
    closingBalance: '0.00',
    externalReference: '',
  })
  const detail = useGetBankStatementQuery(selectedId, { skip: !selectedId })
  const accountNames = useMemo(
    () => new Map((accounts.data?.items ?? []).map((account) => [account.id, accountLabel(account)])),
    [accounts.data],
  )
  const columns: DataTableColumn<BankStatement>[] = [
    { id: 'date', header: t('banking.fields.statementDate'), cell: (row) => <span dir="ltr">{row.statementDate}</span> },
    {
      id: 'account',
      header: t('banking.fields.bankAccount'),
      cell: (row) => accountNames.get(row.bankAccountId) ?? row.bankAccountId,
    },
    { id: 'period', header: t('banking.fields.periodStart'), cell: (row) => <span dir="ltr">{row.periodStart} – {row.periodEnd}</span> },
    { id: 'lines', header: t('banking.fields.linesMatched'), cell: (row) => `${row.matchedCount}/${row.lineCount}` },
    { id: 'status', header: t('common.status'), cell: (row) => displayStatus(row.status) },
    {
      id: 'open',
      header: t('common.actions'),
      cell: (row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
          {t('banking.actions.open')}
        </Button>
      ),
    },
  ]
  const lineColumns: DataTableColumn<BankStatementDetail['lines'][number]>[] = [
    { id: 'date', header: t('banking.fields.lineDate'), cell: (row) => <span dir="ltr">{row.lineDate}</span> },
    { id: 'description', header: t('banking.fields.description'), cell: (row) => row.description },
    {
      id: 'amount',
      header: t('banking.fields.amount'),
      cell: (row) => <span dir="ltr">{row.amount}</span>,
    },
    { id: 'reference', header: t('banking.fields.reference'), cell: (row) => row.reference ?? '—' },
    { id: 'party', header: t('banking.fields.counterparty'), cell: (row) => row.counterparty ?? '—' },
    { id: 'bankTxn', header: t('banking.fields.bankTransactionId'), cell: (row) => row.bankTransactionId ?? '—' },
    { id: 'status', header: t('common.status'), cell: (row) => displayStatus(row.matchStatus) },
    { id: 'bucket', header: t('banking.fields.unmatchedBucket'), cell: (row) => row.unmatchedBucket ? displayStatus(row.unmatchedBucket) : '—' },
    {
      id: 'select',
      header: t('common.actions'),
      cell: (row) =>
        row.matchStatus.toLowerCase() === 'unmatched' ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedLineId(row.id)}>
            {t('banking.actions.match')}
          </Button>
        ) : null,
    },
  ]

  async function loadCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setError(undefined)
    try {
      const parsed = parseBankStatementCsv(await file.text())
      setCsvLines(parsed)
      setSuccess(t('banking.result.csvLoaded'))
    } catch {
      setCsvLines([])
      setError(t('banking.errors.csvInvalid'))
    }
  }

  async function submitStatement() {
    if (!organizationId || !form.bankAccountId || !form.periodStart || !form.periodEnd || !csvLines.length) {
      setError(t('banking.errors.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      const created = await importStatement({
        organizationId,
        ...form,
        externalReference: form.externalReference.trim() || undefined,
        lines: csvLines,
      }).unwrap()
      setSelectedId(created.id)
      setForm((current) => ({ ...current, externalReference: '' }))
      setCsvLines([])
      setSuccess(t('banking.result.statementImported'))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  async function submitMatch() {
    if (!selectedId) {
      setError(t('banking.errors.selectStatement'))
      return
    }
    if (!selectedLineId || !targetId.trim()) {
      setError(t('banking.errors.selectLine'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await matchLine({
        id: selectedId,
        lineId: selectedLineId,
        targetType,
        targetId: targetId.trim(),
        notes: matchNotes.trim() || undefined,
      }).unwrap()
      setSelectedLineId('')
      setTargetId('')
      setMatchNotes('')
      setSuccess(t('banking.result.lineMatched'))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  async function submitReconciliation() {
    if (!selectedId) return
    setError(undefined)
    setSuccess(undefined)
    try {
      await reconcileStatement(selectedId).unwrap()
      setSuccess(t('banking.result.statementReconciled'))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  const unmatchedCount = (detail.data?.lines ?? []).filter(
    (line) => line.matchStatus.toLowerCase() === 'unmatched',
  ).length

  return (
    <section className="grid gap-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {can(PERMISSIONS.bankingReconcile) ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-3">
          <h2 className="text-ink text-lg font-semibold md:col-span-2 xl:col-span-3">
            {t('banking.actions.importStatement')}
          </h2>
          <Select
            label={t('banking.fields.bankAccount')}
            value={form.bankAccountId}
            onChange={(event) => setForm((current) => ({ ...current, bankAccountId: event.target.value }))}
            options={[
              { value: '', label: t('common.none') },
              ...(accounts.data?.items ?? [])
                .filter((account) => account.status.toLowerCase() === 'active')
                .map((account) => ({ value: account.id, label: accountLabel(account) })),
            ]}
            required
          />
          <Input
            label={t('banking.fields.statementDate')}
            type="date"
            value={form.statementDate}
            onChange={(event) => setForm((current) => ({ ...current, statementDate: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.periodStart')}
            type="date"
            value={form.periodStart}
            onChange={(event) => setForm((current) => ({ ...current, periodStart: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.periodEnd')}
            type="date"
            value={form.periodEnd}
            onChange={(event) => setForm((current) => ({ ...current, periodEnd: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.openingBalance')}
            value={form.openingBalance}
            onChange={(event) => setForm((current) => ({ ...current, openingBalance: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.closingBalance')}
            value={form.closingBalance}
            onChange={(event) => setForm((current) => ({ ...current, closingBalance: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.externalReference')}
            value={form.externalReference}
            onChange={(event) => setForm((current) => ({ ...current, externalReference: event.target.value }))}
          />
          <Input
            label={t('banking.fields.csvFile')}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => void loadCsv(event)}
            hint={t('banking.hints.csvFormat')}
          />
          <div className="flex items-center text-muted text-sm">
            {csvLines.length ? `${csvLines.length} ${t('banking.fields.linesLoaded')}` : ''}
          </div>
          <div className="md:col-span-2 xl:col-span-3">
            <Button type="button" disabled={importState.isLoading} onClick={() => void submitStatement()}>
              {t('banking.actions.importStatement')}
            </Button>
          </div>
        </section>
      ) : null}
      <QueryState
        data={statements.data}
        isLoading={statements.isLoading}
        error={statements.error}
        onRetry={statements.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('banking.empty.statements')}
      >
        {(data) => (
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
      {selectedId ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-ink font-semibold">{t('banking.fields.selectedStatement')}</h2>
              {detail.data ? (
                <p className="text-muted text-sm">
                  {accountNames.get(detail.data.bankAccountId) ?? detail.data.bankAccountId} ·{' '}
                  <span dir="ltr">{detail.data.periodStart} – {detail.data.periodEnd}</span>
                </p>
              ) : null}
              {detail.data?.unmatched ? (
                <p className="text-muted text-sm">
                  {t('banking.unmatched.deposits')}: {detail.data.unmatched.deposits} ·{' '}
                  {t('banking.unmatched.withdrawals')}: {detail.data.unmatched.withdrawals} ·{' '}
                  {t('banking.unmatched.duplicates')}: {detail.data.unmatched.duplicates} ·{' '}
                  {t('banking.unmatched.bankCharges')}: {detail.data.unmatched.bankCharges} ·{' '}
                  {t('banking.unmatched.timing')}: {detail.data.unmatched.timingDifferences}
                </p>
              ) : null}
              <p className="text-muted text-sm">{t('banking.hints.noForceRecon')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={!can(PERMISSIONS.bankingReconcile) || autoMatchState.isLoading}
                onClick={() => void autoMatch(selectedId).unwrap().then(() => setSuccess(t('banking.result.autoMatched'))).catch((reason) => setError(normalizeApiError(reason).message))}
              >
                {t('banking.actions.autoMatch')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={!can(PERMISSIONS.bankingReconcile) || unmatchedCount > 0 || reconcileState.isLoading}
                onClick={() => void submitReconciliation()}
              >
                {t('banking.actions.reconcile')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setSelectedId('')}>
                {t('banking.actions.cancel')}
              </Button>
            </div>
          </div>
          <QueryState
            data={detail.data}
            isLoading={detail.isLoading}
            error={detail.error}
            onRetry={detail.refetch}
            isEmpty={(data) => data.lines.length === 0}
            emptyTitle={t('banking.empty.lines')}
          >
            {(data) => (
              <div className="border-line min-w-0 overflow-x-auto rounded-lg border">
                <DataTable columns={lineColumns} rows={data.lines} rowKey={(row) => row.id} />
              </div>
            )}
          </QueryState>
          {selectedLineId && can(PERMISSIONS.bankingReconcile) ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Select
                label={t('banking.fields.targetType')}
                value={targetType}
                onChange={(event) => setTargetType(event.target.value)}
                options={[
                  { value: 'PAYMENT', label: t('banking.targetTypes.payment') },
                  { value: 'AP_PAYMENT', label: t('banking.targetTypes.apPayment') },
                  { value: 'PAYROLL', label: t('banking.targetTypes.payroll') },
                  { value: 'REFUND', label: t('banking.targetTypes.refund') },
                  { value: 'TRANSFER', label: t('banking.targetTypes.transfer') },
                  { value: 'CHEQUE', label: t('banking.targetTypes.cheque') },
                  { value: 'CHARGE', label: t('banking.targetTypes.charge') },
                  { value: 'MANUAL', label: t('banking.targetTypes.manual') },
                ]}
              />
              <Input
                label={t('banking.fields.targetId')}
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                maxLength={64}
                hint={targetType === 'MANUAL' ? t('banking.hints.manualMatch') : undefined}
                required
              />
              <Input
                label={t('banking.fields.notes')}
                value={matchNotes}
                onChange={(event) => setMatchNotes(event.target.value)}
              />
              <div className="flex items-end gap-2">
                <Button type="button" disabled={matchState.isLoading} onClick={() => void submitMatch()}>
                  {t('banking.actions.match')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSelectedLineId('')}>
                  {t('banking.actions.cancel')}
                </Button>
              </div>
              <Input
                label={t('banking.fields.ignoreReason')}
                value={ignoreReason}
                onChange={(event) => setIgnoreReason(event.target.value)}
              />
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={ignoreState.isLoading || !ignoreReason.trim()}
                  onClick={() => {
                    void ignoreLine({ id: selectedId, lineId: selectedLineId, reason: ignoreReason.trim() })
                      .unwrap()
                      .then(() => {
                        setSelectedLineId('')
                        setIgnoreReason('')
                        setSuccess(t('banking.result.lineIgnored'))
                      })
                      .catch((reason) => setError(normalizeApiError(reason).message))
                  }}
                >
                  {t('banking.actions.ignore')}
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </section>
  )
}

function TransfersTab({ organizationId, skip }: { organizationId?: string; skip: boolean }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const accounts = useGetBankAccountsQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const transfers = useGetBankTransfersQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const [createTransfer, createState] = useCreateBankTransferMutation()
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [form, setForm] = useState({
    fromBankAccountId: '',
    toBankAccountId: '',
    amount: '',
    transferDate: todayDateInput(),
    description: '',
  })
  const selectedSource = accounts.data?.items.find((account) => account.id === form.fromBankAccountId)
  const destinationOptions = (accounts.data?.items ?? [])
    .filter(
      (account) =>
        account.id !== form.fromBankAccountId &&
        account.status.toLowerCase() === 'active' &&
        account.legalEntityId === selectedSource?.legalEntityId &&
        account.currency === selectedSource?.currency,
    )
    .map((account) => ({ value: account.id, label: accountLabel(account) }))
  const names = new Map((accounts.data?.items ?? []).map((account) => [account.id, account.name]))
  const columns: DataTableColumn<BankTransfer>[] = [
    { id: 'number', header: t('banking.fields.reference'), cell: (row) => row.transferNumber },
    { id: 'from', header: t('banking.fields.fromAccount'), cell: (row) => names.get(row.fromBankAccountId) ?? row.fromBankAccountId },
    { id: 'to', header: t('banking.fields.toAccount'), cell: (row) => names.get(row.toBankAccountId) ?? row.toBankAccountId },
    { id: 'date', header: t('banking.fields.transferDate'), cell: (row) => <span dir="ltr">{row.transferDate}</span> },
    { id: 'amount', header: t('banking.fields.amount'), cell: (row) => <span dir="ltr">{row.currency} {row.amount}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => displayStatus(row.status) },
    {
      id: 'revenue',
      header: t('banking.fields.createsRevenue'),
      cell: (row) => (row.createsRevenue ? t('common.yes') : t('banking.notRevenueGenerating')),
    },
  ]

  async function submitTransfer() {
    if (!organizationId || !form.fromBankAccountId || !form.toBankAccountId ||
      form.fromBankAccountId === form.toBankAccountId || !form.amount || !form.transferDate) {
      setError(t('banking.errors.selectDifferentAccounts'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await createTransfer({
        organizationId,
        ...form,
        description: form.description.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
      }).unwrap()
      setSuccess(t('banking.result.transferCreated'))
      setForm((current) => ({
        ...current,
        toBankAccountId: '',
        amount: '',
        description: '',
      }))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  return (
    <section className="grid gap-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {can(PERMISSIONS.bankingTransfer) ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-4">
          <p className="text-muted text-sm md:col-span-2 xl:col-span-4">{t('banking.hints.transfer')}</p>
          <Select
            label={t('banking.fields.fromAccount')}
            value={form.fromBankAccountId}
            onChange={(event) =>
              setForm((current) => ({ ...current, fromBankAccountId: event.target.value, toBankAccountId: '' }))
            }
            options={[
              { value: '', label: t('common.none') },
              ...(accounts.data?.items ?? [])
                .filter((account) => account.status.toLowerCase() === 'active')
                .map((account) => ({ value: account.id, label: accountLabel(account) })),
            ]}
            required
          />
          <Select
            label={t('banking.fields.toAccount')}
            value={form.toBankAccountId}
            onChange={(event) => setForm((current) => ({ ...current, toBankAccountId: event.target.value }))}
            options={[{ value: '', label: t('common.none') }, ...destinationOptions]}
            disabled={!selectedSource}
            required
          />
          <Input
            label={t('banking.fields.amount')}
            value={form.amount}
            onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.transferDate')}
            type="date"
            value={form.transferDate}
            onChange={(event) => setForm((current) => ({ ...current, transferDate: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.description')}
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          />
          <div className="flex items-end">
            <Button type="button" disabled={createState.isLoading} onClick={() => void submitTransfer()}>
              {t('banking.actions.createTransfer')}
            </Button>
          </div>
        </section>
      ) : null}
      <QueryState
        data={transfers.data}
        isLoading={transfers.isLoading}
        error={transfers.error}
        onRetry={transfers.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('banking.empty.transfers')}
      >
        {(data) => (
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </section>
  )
}

function ChequesTab({ organizationId, skip }: { organizationId?: string; skip: boolean }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const accounts = useGetBankAccountsQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const cheques = useGetBankChequesQuery({ page: 1, pageSize: 100, organizationId }, { skip })
  const [createCheque, createState] = useCreateBankChequeMutation()
  const [chequeAction, actionState] = useBankChequeActionMutation()
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const [form, setForm] = useState({
    bankAccountId: '',
    chequeNumber: '',
    payee: '',
    amount: '',
    issueDate: todayDateInput(),
    memo: '',
  })
  const accountNames = new Map((accounts.data?.items ?? []).map((account) => [account.id, account.name]))
  const columns: DataTableColumn<BankCheque>[] = [
    { id: 'number', header: t('banking.fields.chequeNumber'), cell: (row) => row.chequeNumber },
    { id: 'payee', header: t('banking.fields.payee'), cell: (row) => row.payee },
    { id: 'account', header: t('banking.fields.bankAccount'), cell: (row) => accountNames.get(row.bankAccountId) ?? row.bankAccountId },
    { id: 'date', header: t('banking.fields.issueDate'), cell: (row) => <span dir="ltr">{row.issueDate}</span> },
    { id: 'amount', header: t('banking.fields.amount'), cell: (row) => <span dir="ltr">{row.currency} {row.amount}</span> },
    { id: 'status', header: t('common.status'), cell: (row) => displayStatus(row.status) },
    {
      id: 'actions',
      header: t('common.actions'),
      cell: (row) =>
        can(PERMISSIONS.bankingManage) && row.status.toLowerCase() === 'issued' ? (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={actionState.isLoading}
              onClick={() => void runChequeAction(row.id, 'clear')}
            >
              {t('banking.actions.clear')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={actionState.isLoading}
              onClick={() => void runChequeAction(row.id, 'void')}
            >
              {t('banking.actions.void')}
            </Button>
          </div>
        ) : null,
    },
  ]

  async function runChequeAction(id: string, action: 'clear' | 'void') {
    setError(undefined)
    setSuccess(undefined)
    try {
      await chequeAction({ id, action }).unwrap()
      setSuccess(t(action === 'clear' ? 'banking.result.chequeCleared' : 'banking.result.chequeVoided'))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  async function submitCheque() {
    if (!organizationId || !form.bankAccountId || !form.chequeNumber.trim() ||
      !form.payee.trim() || !form.amount || !form.issueDate) {
      setError(t('banking.errors.requiredFields'))
      return
    }
    setError(undefined)
    setSuccess(undefined)
    try {
      await createCheque({
        organizationId,
        ...form,
        chequeNumber: form.chequeNumber.trim(),
        payee: form.payee.trim(),
        memo: form.memo.trim() || undefined,
      }).unwrap()
      setSuccess(t('banking.result.chequeCreated'))
      setForm((current) => ({
        ...current,
        chequeNumber: '',
        payee: '',
        amount: '',
        memo: '',
      }))
    } catch (reason) {
      setError(normalizeApiError(reason).message)
    }
  }

  return (
    <section className="grid gap-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {can(PERMISSIONS.bankingManage) ? (
        <section className="border-line bg-surface grid gap-3 rounded-xl border p-4 md:grid-cols-2 xl:grid-cols-3">
          <Select
            label={t('banking.fields.bankAccount')}
            value={form.bankAccountId}
            onChange={(event) => setForm((current) => ({ ...current, bankAccountId: event.target.value }))}
            options={[
              { value: '', label: t('common.none') },
              ...(accounts.data?.items ?? [])
                .filter((account) => account.status.toLowerCase() === 'active')
                .map((account) => ({ value: account.id, label: accountLabel(account) })),
            ]}
            required
          />
          <Input
            label={t('banking.fields.chequeNumber')}
            value={form.chequeNumber}
            onChange={(event) => setForm((current) => ({ ...current, chequeNumber: event.target.value }))}
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.payee')}
            value={form.payee}
            onChange={(event) => setForm((current) => ({ ...current, payee: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.amount')}
            value={form.amount}
            onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            inputMode="decimal"
            dir="ltr"
            required
          />
          <Input
            label={t('banking.fields.issueDate')}
            type="date"
            value={form.issueDate}
            onChange={(event) => setForm((current) => ({ ...current, issueDate: event.target.value }))}
            required
          />
          <Input
            label={t('banking.fields.memo')}
            value={form.memo}
            onChange={(event) => setForm((current) => ({ ...current, memo: event.target.value }))}
          />
          <div className="md:col-span-2 xl:col-span-3">
            <Button type="button" disabled={createState.isLoading} onClick={() => void submitCheque()}>
              {t('banking.actions.issueCheque')}
            </Button>
          </div>
        </section>
      ) : null}
      <QueryState
        data={cheques.data}
        isLoading={cheques.isLoading}
        error={cheques.error}
        onRetry={cheques.refetch}
        isEmpty={(data) => data.items.length === 0}
        emptyTitle={t('banking.empty.cheques')}
      >
        {(data) => (
          <div className="border-line bg-surface min-w-0 overflow-x-auto rounded-lg border">
            <DataTable columns={columns} rows={data.items} rowKey={(row) => row.id} />
          </div>
        )}
      </QueryState>
    </section>
  )
}
