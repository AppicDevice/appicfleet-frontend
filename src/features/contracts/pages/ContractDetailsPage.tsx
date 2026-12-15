import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PERMISSIONS, contractDirectoryRoles, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Menu, MenuItem } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { appConfig } from '@/config/app.config'
import { hasAnyRole } from '@/features/auth/access'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useContractActionMutation,
  useGetContractQuery,
  useIssueFinalStatementMutation,
  useLazyGetAgreementHistoryContentQuery,
  useLazyGetContractDocumentContentQuery,
  useUpdateContractMutation,
  useUploadContractDocumentMutation,
} from '@/features/contracts/api/contractsApi'
import { SignaturePadDialog } from '@/features/contracts/components/SignaturePadDialog'
import { useGetInvoicesQuery } from '@/features/finance/api/financeApi'
import { ContractB2bFormDialog } from '@/features/contracts/components/ContractB2bFormDialog'
import { ContractDamageCard } from '@/features/contracts/components/ContractDamageCard'
import { ContractDocumentCard } from '@/features/contracts/components/ContractDocumentCard'
import { ContractFormDialog } from '@/features/contracts/components/ContractFormDialog'
import { ContractLpoFormDialog } from '@/features/contracts/components/ContractLpoFormDialog'
import { ContractLpoSummary } from '@/features/contracts/components/ContractLpoSummary'
import { ContractNrcFormDialog } from '@/features/contracts/components/ContractNrcFormDialog'
import { ContractNrcSummary } from '@/features/contracts/components/ContractNrcSummary'
import { Check } from '@/features/contracts/components/ContractFormFields'
import { ContractHistoryPanels } from '@/features/contracts/components/ContractHistoryPanels'
import { ContractUpdateDialog } from '@/features/contracts/components/ContractUpdateDialog'
import { useContractOptions } from '@/features/contracts/hooks/useContractOptions'
import { periodUnits, toNumber, type RentalPeriod } from '@/features/contracts/utils/contractPricing'
import type { ContractWriteBody } from '@/features/contracts/schemas/contract.schema'
import {
  isB2bFormContractType,
  isB2cFormContractType,
  isLeaseFormContractType,
  isLpoFormContractType,
  isNrcFormContractType,
} from '@/features/contracts/utils/contractTypeGuards'
import { formatInZone } from '@/features/bookings/utils/zonedTime'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useGetVehiclesQuery } from '@/features/vehicles/api/vehiclesApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { fileToBase64 } from '@/utils/file'

export function ContractDetailsPage() {
  const { contractId = '' } = useParams()
  const navigate = useNavigate()
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useContractOptions()
  const branches = useBranchOptions()
  const query = useGetContractQuery(contractId, { skip: !contractId })
  const canViewInvoice =
    can(PERMISSIONS.invoiceView) || hasAnyRole(roles, financeDirectoryRoles) || hasAnyRole(roles, contractDirectoryRoles)
  const invoicesQuery = useGetInvoicesQuery(
    { contractId, page: 1, pageSize: 1, sort: 'createdAt', order: 'asc' },
    { skip: !contractId || !canViewInvoice },
  )
  const linkedInvoice = invoicesQuery.data?.items[0]
  const [act, state] = useContractActionMutation()
  const [updateContract] = useUpdateContractMutation()
  const [issueStatement, statementState] = useIssueFinalStatementMutation()
  const [error, setError] = useState<string>()
  const [documentError, setDocumentError] = useState<string>()
  const [editing, setEditing] = useState(false)
  const [updatingContract, setUpdatingContract] = useState(false)
  const [dialog, setDialog] = useState<'cancel' | 'extend' | 'replace' | 'handover' | 'return' | 'amend' | 'terms' | null>(null)
  const [signaturePadOpen, setSignaturePadOpen] = useState(false)
  const [signatureBusy, setSignatureBusy] = useState(false)
  const [generatingDocs, setGeneratingDocs] = useState(false)
  const [uploadContractDocument] = useUploadContractDocumentMutation()
  const [reason, setReason] = useState('')
  const [extra, setExtra] = useState('')
  const [mileage, setMileage] = useState('0')
  const [fuel, setFuel] = useState('50')
  const [replaceKind, setReplaceKind] = useState<'temporary' | 'permanent'>('permanent')
  const [replaceAdjustKind, setReplaceAdjustKind] = useState<'additional' | 'discount' | null>(null)
  const [replaceCharge, setReplaceCharge] = useState('')
  const [downloadDocument, downloadState] = useLazyGetContractDocumentContentQuery()
  const [downloadAgreementPdf, agreementPdfState] = useLazyGetAgreementHistoryContentQuery()
  const [historyError, setHistoryError] = useState<string>()
  const [openingHistoryId, setOpeningHistoryId] = useState<string>()
  const [openingDocumentId, setOpeningDocumentId] = useState<string>()
  const row = query.data
  const replacementVehiclesQuery = useGetVehiclesQuery(
    {
      page: 1,
      pageSize: API_MAX_PAGE_SIZE,
      organizationId: row?.organizationId || undefined,
      status: 'available',
      sort: 'plateNumber',
      order: 'asc',
    },
    { skip: dialog !== 'replace' || !row?.organizationId },
  )
  const replacementVehicleOptions = useMemo(() => {
    const currentId = row?.currentVehicleId
    const items = (replacementVehiclesQuery.data?.items ?? []).filter(
      (vehicle) => vehicle.id !== currentId,
    )
    return [
      { value: '', label: t('contracts.form.vehiclePlaceholder') },
      ...items.map((vehicle) => ({
        value: vehicle.id,
        label: `${vehicle.plateNumber} · ${vehicle.make} ${vehicle.model}`.trim(),
      })),
    ]
  }, [replacementVehiclesQuery.data?.items, row?.currentVehicleId, t])
  useDocumentTitle(row?.contractNumber ?? t('contracts.title'))
  const zone = branches.items.find((branch) => branch.id === row?.branchId)?.timezone || 'UTC'
  const staff = hasAnyRole(roles, contractDirectoryRoles)
  const canUpdate = can(PERMISSIONS.contractUpdate) || staff

  async function run(action: string, body?: unknown) {
    setError(undefined)
    try {
      await act({ id: contractId, action, body }).unwrap()
      setDialog(null)
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function runFinalStatement() {
    setError(undefined)
    try {
      await issueStatement(contractId).unwrap()
    } catch (caught) {
      setError(normalizeApiError(caught).message)
    }
  }

  async function downloadAttachment(attachment: NonNullable<typeof row>['documents'][number]) {
    setDocumentError(undefined)
    try {
      const blob = await downloadDocument({ id: contractId, documentId: attachment.id }).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      const link = window.document.createElement('a')
      link.href = objectUrl
      link.download = attachment.originalFilename
      window.document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (caught) {
      setDocumentError(normalizeApiError(caught).message)
    }
  }

  async function openDocumentPdf(attachment: NonNullable<typeof row>['documents'][number]) {
    setDocumentError(undefined)
    setOpeningDocumentId(attachment.id)
    try {
      const blob = await downloadDocument({ id: contractId, documentId: attachment.id }).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setDocumentError(normalizeApiError(caught).message)
    } finally {
      setOpeningDocumentId(undefined)
    }
  }

  async function openAgreementPdf(historyId: string) {
    setHistoryError(undefined)
    setOpeningHistoryId(historyId)
    try {
      const blob = await downloadAgreementPdf({ id: contractId, historyId }).unwrap()
      const objectUrl = URL.createObjectURL(blob)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    } catch (caught) {
      setHistoryError(normalizeApiError(caught).message)
    } finally {
      setOpeningHistoryId(undefined)
    }
  }

  return (
    <QueryState
      data={query.data}
      isLoading={query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('contracts.emptyTitle')}
      emptyDescription={t('contracts.emptyDescription')}
    >
      {(contract) => (
        <section className="grid gap-6">
          <PageHeader
            title={contract.contractNumber}
            description={contract.customerName}
            back={{
              to: appConfig.routes.contracts,
              label: t('common.backTo', { name: t('navigation.contracts') }),
            }}
            action={
              <div className="flex flex-wrap gap-2">
                {canUpdate && contract.status !== 'cancelled' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    loading={generatingDocs}
                    onClick={() => {
                      void (async () => {
                        setGeneratingDocs(true)
                        setError(undefined)
                        setDocumentError(undefined)
                        try {
                          const updated = await act({
                            id: contract.id,
                            action: '/generate-documents',
                          }).unwrap()
                          const pdf = [...(updated.documents ?? [])]
                            .filter((doc) => doc.documentType === 'generated_contract')
                            .sort(
                              (left, right) =>
                                Date.parse(right.createdAt) - Date.parse(left.createdAt),
                            )[0]
                          if (pdf) {
                            await openDocumentPdf(pdf)
                          }
                        } catch (caught) {
                          setError(normalizeApiError(caught).message)
                        } finally {
                          setGeneratingDocs(false)
                        }
                      })()
                    }}
                  >
                    {t('contracts.actions.generatePdf')}
                  </Button>
                ) : null}
                {contract.status === 'approved' && staff ? (
                  <Button type="button" loading={state.isLoading} onClick={() => void run('/activate')}>
                    {t('contracts.actions.activate')}
                  </Button>
                ) : null}
                {contract.status === 'suspended' && staff ? <Button type="button" onClick={() => void run('/resume')}>{t('contracts.actions.resume')}</Button> : null}
                {contract.status === 'active' && staff ? <Button type="button" variant="secondary" onClick={() => setDialog('extend')}>{t('contracts.actions.extend')}</Button> : null}
                {contract.status === 'active' && can(PERMISSIONS.contractAmendPricing) ? <Button type="button" variant="secondary" onClick={() => setDialog('amend')}>{t('contracts.actions.amend')}</Button> : null}
                {contract.status === 'active' && staff ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setExtra('')
                      setReason('')
                      setMileage('0')
                      setReplaceAdjustKind(null)
                      setReplaceCharge('')
                      setReplaceKind('permanent')
                      setDialog('replace')
                    }}
                  >
                    {t('contracts.actions.replace')}
                  </Button>
                ) : null}
                {((contract.status === 'approved' && !contract.handover) ||
                  ((contract.status === 'active' || contract.status === 'suspended') && !contract.handover)) &&
                staff ? (
                  <Button type="button" onClick={() => setDialog('handover')}>
                    {t('contracts.actions.handover')}
                  </Button>
                ) : null}
                {(contract.status === 'active' || contract.status === 'suspended') &&
                contract.handover &&
                !contract.vehicleReturn &&
                staff ? (
                  <Button type="button" variant="secondary" onClick={() => setDialog('return')}>
                    {t('contracts.actions.return')}
                  </Button>
                ) : null}
                {contract.status === 'active' && contract.vehicleReturn && staff ? <Button type="button" onClick={() => void run('/complete')}>{t('contracts.actions.complete')}</Button> : null}
                {(contract.status === 'completed' || contract.vehicleReturn) &&
                staff &&
                !(contract.settlements ?? []).some((row) => row.kind === 'final_statement' && row.status === 'issued') ? (
                  <Button
                    type="button"
                    variant="secondary"
                    loading={statementState.isLoading}
                    onClick={() => void runFinalStatement()}
                  >
                    {t('contracts.actions.finalStatement')}
                  </Button>
                ) : null}
                {['draft', 'pending_approval', 'approved'].includes(contract.status) && staff ? <Button type="button" variant="danger" onClick={() => setDialog('cancel')}>{t('contracts.actions.cancel')}</Button> : null}
                {(linkedInvoice ||
                  (staff && canUpdate) ||
                  ((isLeaseFormContractType(contract.type) ||
                    isLpoFormContractType(contract.type) ||
                    isNrcFormContractType(contract.type)) &&
                    ((contract.status === 'draft' && canUpdate && can(PERMISSIONS.contractActivate)) ||
                      (contract.status === 'active' && canUpdate)))) ? (
                  <Menu label={t('common.actions')} variant="secondary">
                    {(isLeaseFormContractType(contract.type) ||
                      isLpoFormContractType(contract.type) ||
                      isNrcFormContractType(contract.type)) &&
                    ((contract.status === 'draft' && canUpdate && can(PERMISSIONS.contractActivate)) ||
                      (contract.status === 'active' && canUpdate)) ? (
                      <MenuItem onSelect={() => setEditing(true)}>
                        {t('common.edit')}
                      </MenuItem>
                    ) : null}
                    {linkedInvoice ? (
                      <MenuItem
                        onSelect={() =>
                          navigate(
                            `${appConfig.routes.invoices}/${encodeURIComponent(linkedInvoice.id)}`,
                          )
                        }
                      >
                        {t('contracts.actions.viewInvoice')}
                      </MenuItem>
                    ) : null}
                    {staff && canUpdate ? (
                      <MenuItem onSelect={() => setUpdatingContract(true)}>
                        {t('contracts.actions.updateContract')}
                      </MenuItem>
                    ) : null}
                    {staff && canUpdate ? (
                      <MenuItem
                        onSelect={() =>
                          navigate(
                            `${appConfig.routes.contracts}/${encodeURIComponent(contract.id)}/damages`,
                          )
                        }
                      >
                        {t('contracts.actions.addDamage')}
                      </MenuItem>
                    ) : null}
                  </Menu>
                ) : null}
              </div>
            }
          />
          {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
          {isLpoFormContractType(contract.type) ? <ContractLpoSummary details={contract.details} /> : null}
          {isNrcFormContractType(contract.type) ? <ContractNrcSummary details={contract.details} /> : null}
          <section className="border-line bg-surface shadow-card grid gap-5 rounded-2xl border p-5 sm:p-6">
            <p className="text-muted text-sm">{t('contracts.assignmentNote')}</p>
            {contract.status === 'approved' && !contract.handover ? (
              <Alert tone="info">{t('contracts.handoverActivatesHint')}</Alert>
            ) : null}
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Item label={t('common.status')}><StatusBadge value={contract.status} options={options.statusOptions} /></Item>
              <Item label={t('contracts.columns.type')}>{options.labelOf(options.typeOptions, contract.type)}</Item>
              <Item label={t('contracts.columns.customer')}>
                <Link className="text-brand font-medium hover:underline" to={`${appConfig.routes.customers}/${encodeURIComponent(contract.customerId)}`}>{contract.customerName}</Link>
              </Item>
              <Item label={t('contracts.columns.vehicle')}>
                {contract.currentVehicleId ? (
                  <Link className="text-brand font-medium hover:underline" to={`${appConfig.routes.vehicles}/${encodeURIComponent(contract.currentVehicleId)}`}>
                    {[contract.currentPlate, contract.vehicleName].filter(Boolean).join(' · ') ||
                      contract.currentVehicleId}
                  </Link>
                ) : (
                  t('common.notSet')
                )}
              </Item>
              <Item label={t('contracts.columns.start')}><span dir="ltr">{formatInZone(contract.startsAt, zone, locale)}</span></Item>
              <Item label={t('contracts.columns.end')}><span dir="ltr">{formatInZone(contract.endsAt, zone, locale)}</span></Item>
              {contract.driverName ? <Item label={t('contracts.form.driver')}>{contract.driverName}</Item> : null}
              {contract.additionalDriverCustomerId || contract.details?.addDriverName ? (
                <Item label={t('contracts.form.additionalDriver')}>
                  {contract.additionalDriverCustomerId ? (
                    <Link
                      className="text-brand font-medium hover:underline"
                      to={`${appConfig.routes.customers}/${encodeURIComponent(contract.additionalDriverCustomerId)}`}
                    >
                      {displayDetail(contract.details?.addDriverName) || t('customers.types.driver')}
                    </Link>
                  ) : (
                    displayDetail(contract.details?.addDriverName)
                  )}
                </Item>
              ) : null}
              {contract.staffDriverEmployeeId || contract.details?.staffDriverName ? (
                <Item label={t('contracts.form.staffDriver')}>
                  {displayDetail(contract.details?.staffDriverName) ||
                    contract.staffDriverEmployeeId ||
                    displayDetail(contract.details?.staffDriver)}
                </Item>
              ) : null}
              {contract.details?.grandTotal ? (
                <Item label={t('contracts.form.total')}>
                  <span dir="ltr">
                    {displayDetail(contract.details.grandTotal)}
                    {contract.details.currency ? ` ${displayDetail(contract.details.currency)}` : ''}
                  </span>
                </Item>
              ) : null}
              {contract.details?.replacementChargeAmount &&
              String(contract.details.replacementChargeAmount) !== '0.00' ? (
                <Item label={t('contracts.form.replacementCharge')}>
                  <span dir="ltr">
                    {displayDetail(contract.details.replacementChargeAmount)}
                    {contract.details.currency ? ` ${displayDetail(contract.details.currency)}` : ''}
                  </span>
                </Item>
              ) : null}
              {contract.lenderName ? <Item label={t('contracts.form.lender')}>{contract.lenderName}</Item> : null}
              {contract.companyName ? <Item label={t('contracts.form.company')}>{contract.companyName}</Item> : null}
              {contract.notes ? <Item label={t('contracts.form.notes')}>{contract.notes}</Item> : null}
            </dl>
          </section>

          <Section title={t('contracts.sections.assignments')}>
            <ul className="grid gap-2">
              {contract.assignments.map((assignment) => {
                const isActiveVehicle =
                  assignment.status === 'active' ||
                  assignment.vehicleId === contract.currentVehicleId
                return (
                  <li
                    key={assignment.id}
                    className={`rounded-md border px-3 py-2 text-sm ${
                      isActiveVehicle && assignment.status === 'active'
                        ? 'border-brand/40 bg-brand/5'
                        : 'border-line'
                    }`}
                  >
                    <Link
                      className="text-brand font-medium hover:underline"
                      dir="ltr"
                      to={`${appConfig.routes.vehicles}/${encodeURIComponent(assignment.vehicleId)}`}
                    >
                      {assignment.vehiclePlate ?? assignment.vehicleId}
                    </Link>
                    {assignment.vehicleId === contract.currentVehicleId ? (
                      <span className="text-brand ms-2 text-xs font-medium">
                        {t('contracts.columns.vehicle')}
                      </span>
                    ) : null}
                    <span className="text-muted ms-2" dir="ltr">
                      {formatInZone(assignment.startsAt, zone, locale)} –{' '}
                      {formatInZone(assignment.endsAt, zone, locale)}
                    </span>
                    <span className="ms-2">{assignment.status}</span>
                  </li>
                )
              })}
            </ul>
          </Section>
          <Section title={t('contracts.sections.pricing')}>
            <ul className="grid gap-2 text-sm">
              {contract.charges.map((charge) => (
                <li key={charge.id} dir="ltr">
                  {charge.kind} {charge.totalAmount} {charge.currency}
                  {charge.supersededBy ? ` (${t('contracts.superseded')})` : ''}
                </li>
              ))}
            </ul>
          </Section>
          <Section title={t('contracts.sections.documents')}>
            {documentError ? <Alert tone="danger">{tm(documentError)}</Alert> : null}
            {(() => {
              const documentRows = [...contract.documents]
                .filter((doc) => doc.documentType !== 'customer_signature')
                .sort((left, right) => {
                  const rank = (type: string) =>
                    type === 'generated_contract'
                      ? 0
                      : type === 'generated_invoice'
                        ? 1
                        : type === 'generated_replacement'
                          ? 2
                          : 3
                  const byType = rank(left.documentType) - rank(right.documentType)
                  if (byType !== 0) return byType
                  return Date.parse(right.createdAt) - Date.parse(left.createdAt)
                })
              if (!documentRows.length) {
                return <p className="text-muted text-sm">{t('contracts.documents.empty')}</p>
              }
              return (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {documentRows.map((attachment) => {
                    const isGeneratedPdf =
                      attachment.documentType === 'generated_contract' ||
                      attachment.documentType === 'generated_invoice' ||
                      attachment.documentType === 'generated_replacement'
                    const isPdf = attachment.mimeType === 'application/pdf' || isGeneratedPdf
                    const canViewDocument =
                      isGeneratedPdf || can(PERMISSIONS.contractViewSensitive)
                    return (
                      <li key={attachment.id} className="min-w-0">
                        <ContractDocumentCard
                          contractId={contract.id}
                          document={attachment}
                          canView={canViewDocument}
                          size="lg"
                          typeLabel={t(
                            `contracts.documents.types.${attachment.documentType}` as MessageKey,
                          )}
                          meta={`${(attachment.byteSize / 1024).toFixed(0)} KB · ${formatInZone(attachment.createdAt, zone, locale)}`}
                          onOpen={
                            isPdf && canViewDocument
                              ? () => void openDocumentPdf(attachment)
                              : undefined
                          }
                          openLabel={t('contracts.agreementHistory.openPdf')}
                          openLoading={
                            downloadState.isLoading && openingDocumentId === attachment.id
                          }
                          onDownload={() => void downloadAttachment(attachment)}
                          downloadLoading={
                            downloadState.isLoading && openingDocumentId !== attachment.id
                          }
                        />
                      </li>
                    )
                  })}
              </ul>
              )
            })()}
          </Section>
          <Section title={t('contracts.sections.damages')}>
            {contract.damages?.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {contract.damages.map((damage) => (
                  <li key={damage.id} className="min-w-0">
                    <ContractDamageCard
                      contractId={contract.id}
                      damage={damage}
                      meta={formatInZone(damage.createdAt, zone, locale)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted text-sm">{t('contracts.damages.empty')}</p>
            )}
          </Section>
          <Section title={t('contracts.sections.terms')}>
            {contract.terms.map((version) => (
              <article key={version.id} className="border-line rounded-md border px-3 py-2 text-sm">
                <p className="font-medium">{t('contracts.version', { version: version.version })} · {version.status}</p>
                <p className="mt-1 whitespace-pre-wrap">{version.content}</p>
              </article>
            ))}
            {staff ? <Button type="button" variant="secondary" onClick={() => setDialog('terms')}>{t('contracts.actions.newTerms')}</Button> : null}
          </Section>
          <Section title={t('contracts.sections.signatures')}>
            <div className="grid gap-3">
              {contract.signatures.map((signature) => (
                <p key={signature.id} className="text-sm">
                  {signature.signerName} · {signature.status} · {signature.provider}
                </p>
              ))}
              {(() => {
                const signatureDocs = [...contract.documents]
                  .filter((doc) => doc.documentType === 'customer_signature')
                  .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
                if (!signatureDocs.length) {
                  return contract.signatures.length ? null : (
                    <p className="text-muted text-sm">{t('common.notSet')}</p>
                  )
                }
                const canViewSignature = can(PERMISSIONS.contractViewSensitive) || staff
                return (
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {signatureDocs.map((signatureDoc) => (
                      <li key={signatureDoc.id} className="min-w-0">
                        <ContractDocumentCard
                          contractId={contract.id}
                          document={signatureDoc}
                          canView={canViewSignature}
                          size="lg"
                          typeLabel={t('contracts.form.signatureImage')}
                          meta={`${(signatureDoc.byteSize / 1024).toFixed(0)} KB · ${formatInZone(signatureDoc.createdAt, zone, locale)}`}
                          onDownload={
                            canViewSignature
                              ? () => void downloadAttachment(signatureDoc)
                              : undefined
                          }
                          downloadLoading={downloadState.isLoading}
                        />
                      </li>
                    ))}
                  </ul>
                )
              })()}
              {staff ? (
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={signatureBusy}
                    onClick={() => setSignaturePadOpen(true)}
                  >
                    {t('contracts.actions.sign')}
                  </Button>
                </div>
              ) : null}
            </div>
          </Section>
          <Section title={t('contracts.sections.handover')}>
            {contract.handover ? <p className="text-sm" dir="ltr">{contract.handover.mileageKm} km · {contract.handover.fuelPercent}% · {contract.handover.condition}</p> : <p className="text-muted text-sm">{t('common.notSet')}</p>}
            {contract.vehicleReturn ? <p className="text-sm" dir="ltr">{t('contracts.sections.return')}: {contract.vehicleReturn.mileageKm} km · {contract.vehicleReturn.condition}</p> : null}
          </Section>
          <Section title={t('contracts.sections.closure')}>
            <p className="text-muted text-sm">{t('contracts.closure.hint')}</p>
            {contract.closure ? (
              <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Item label={t('contracts.closure.operational')}>
                  {t(`contracts.closure.operationalStatuses.${contract.closure.operationalStatus}` as MessageKey)}
                </Item>
                <Item label={t('contracts.closure.financial')}>
                  {t(`contracts.closure.financialStatuses.${contract.closure.financialStatus}` as MessageKey)}
                </Item>
                <Item label={t('contracts.closure.deposit')}>
                  {t(`contracts.closure.depositStatuses.${contract.closure.depositStatus}` as MessageKey)}
                </Item>
                <Item label={t('contracts.closure.readiness')}>
                  {t(`contracts.closure.readinessStatuses.${contract.closure.readinessStatus}` as MessageKey)}
                </Item>
              </dl>
            ) : (
              <p className="text-muted text-sm">{t('common.notSet')}</p>
            )}
            {(contract.settlements ?? []).length > 0 ? (
              <ul className="mt-4 grid gap-2">
                {(contract.settlements ?? []).map((statement) => (
                  <li key={statement.id} className="border-line rounded-md border px-3 py-2 text-sm">
                    <p className="font-medium" dir="ltr">
                      {statement.statementNumber} · {statement.totalAmount} {statement.currency}
                    </p>
                    <p className="text-muted mt-1">{statement.disclaimer}</p>
                    {statement.isTaxInvoice ? null : (
                      <p className="text-muted mt-1">{t('contracts.closure.notTaxInvoice')}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
          <Section title={t('contracts.sections.extensions')}>
            {contract.extensions.map((extension) => (
              <p key={extension.id} className="text-sm" dir="ltr">{extension.totalAmount} {extension.currency} · {extension.quantityDays}</p>
            ))}
          </Section>
          <Section title={t('contracts.sections.replacements')}>
            {contract.replacements.map((event) => (
              <p key={event.id} className="text-sm" dir="ltr">{event.previousPlate} → {event.replacementPlate} · {event.reason}</p>
            ))}
          </Section>
          <Section title={t('contracts.sections.timeline')}>
            <ol className="grid gap-2">
              {contract.history.map((event) => (
                <li key={event.id} className="text-sm">
                  <StatusBadge value={event.toStatus} options={options.statusOptions} />
                  {event.createdAt ? <span className="text-muted ms-2" dir="ltr">{formatInZone(event.createdAt, zone, locale)}</span> : null}
                  {event.reason ? <span className="ms-2">{event.reason}</span> : null}
                </li>
              ))}
            </ol>
          </Section>

          <ContractHistoryPanels
            agreementHistory={contract.agreementHistory ?? []}
            replacements={contract.replacements}
            formatDateTime={(iso) => formatInZone(iso, zone, locale)}
            historyError={historyError}
            openingHistoryId={openingHistoryId}
            isLoading={agreementPdfState.isLoading}
            onOpenPdf={(historyId) => void openAgreementPdf(historyId)}
          />

          {updatingContract ? (
            <ContractUpdateDialog
              open
              contract={contract}
              onClose={() => setUpdatingContract(false)}
            />
          ) : null}
          {editing && isB2cFormContractType(contract.type) ? (
            <ContractFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={async (body: ContractWriteBody) => {
                return updateContract({ id: contract.id, body }).unwrap()
              }}
            />
          ) : null}
          {editing && isB2bFormContractType(contract.type) ? (
            <ContractB2bFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={async (body: ContractWriteBody) => {
                return updateContract({ id: contract.id, body }).unwrap()
              }}
            />
          ) : null}
          {editing && isLpoFormContractType(contract.type) ? (
            <ContractLpoFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={async (body: ContractWriteBody) => {
                return updateContract({ id: contract.id, body }).unwrap()
              }}
            />
          ) : null}
          {editing && isNrcFormContractType(contract.type) ? (
            <ContractNrcFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={async (body: ContractWriteBody) => {
                return updateContract({ id: contract.id, body }).unwrap()
              }}
            />
          ) : null}
          <Modal
            open={dialog !== null}
            title={t('contracts.actions.more')}
            onClose={() => setDialog(null)}
          >
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (dialog === 'cancel') {
                  void run(contract.status === 'pending_approval' ? '/reject' : '/cancel', { reason })
                }
                if (dialog === 'extend') {
                  void run('/extend', {
                    startsAt: contract.endsAt,
                    endsAt: new Date(extra).toISOString(),
                    renewalConsent: true,
                  })
                }
                if (dialog === 'replace') {
                  const open = contract.assignments.find((assignment) => assignment.status === 'active')
                  const start = open ? new Date(open.startsAt).getTime() : Date.now()
                  const end = open ? new Date(open.endsAt).getTime() : Date.now() + 3_600_000
                  const occurredAt = new Date(
                    Math.min(end - 60_000, Math.max(start + 60_000, Date.now())),
                  ).toISOString()
                  const chargeRaw = replaceCharge.trim()
                  const rateAdjustmentAmount =
                    chargeRaw && /^\d+(\.\d{1,2})?$/.test(chargeRaw) && Number(chargeRaw) > 0
                      ? chargeRaw
                      : undefined
                  if (replaceAdjustKind && !rateAdjustmentAmount) {
                    setError(t('contracts.form.replacementChargeRequired'))
                    return
                  }
                  void run('/replace-vehicle', {
                    vehicleId: extra,
                    occurredAt,
                    reason,
                    replacementKind: replaceKind,
                    ...(mileage.trim() ? { mileageKm: Number(mileage) } : {}),
                    ...(replaceAdjustKind && rateAdjustmentAmount
                      ? {
                          rateAdjustmentKind: replaceAdjustKind,
                          rateAdjustmentAmount,
                        }
                      : {}),
                  })
                }
                if (dialog === 'amend') {
                  void run('/amend-pricing', {
                    unitAmount: extra,
                    reason,
                    effectiveAt: new Date().toISOString(),
                  })
                }
                if (dialog === 'terms') void run('/terms', { content: extra })
                if (dialog === 'handover' || dialog === 'return') {
                  void run(dialog === 'handover' ? '/handover' : '/return', {
                    occurredAt: new Date().toISOString(),
                    mileageKm: Number(mileage),
                    fuelPercent: Number(fuel),
                    condition: reason || 'Recorded',
                    acknowledged: true,
                  })
                }
              }}
            >
              {dialog === 'extend' ? (
                <>
                  <Alert tone="info">{t('contracts.extendConsentHint')}</Alert>
                  <Input
                    label={t('contracts.form.returnDate')}
                    type="datetime-local"
                    value={extra}
                    onChange={(event) => setExtra(event.target.value)}
                    required
                  />
                </>
              ) : null}
              {dialog === 'replace' ? (
                <>
                  <Select
                    label={t('contracts.form.vehicleId')}
                    value={extra}
                    onChange={(event) => setExtra(event.target.value)}
                    options={replacementVehicleOptions}
                    required
                  />
                  {replacementVehiclesQuery.isLoading ? (
                    <p className="text-muted text-sm">{t('common.loading')}</p>
                  ) : null}
                  <label className="text-ink grid gap-1.5 text-sm font-medium">
                    {t('contracts.form.replacementKind')}
                    <select
                      className="border-line bg-surface h-10 rounded-xl border px-3 text-sm"
                      value={replaceKind}
                      onChange={(event) =>
                        setReplaceKind(event.target.value === 'temporary' ? 'temporary' : 'permanent')
                      }
                    >
                      <option value="permanent">{t('contracts.form.replacementPermanent')}</option>
                      <option value="temporary">{t('contracts.form.replacementTemporary')}</option>
                    </select>
                  </label>
                  <Input
                    label={t('contracts.form.mileage')}
                    value={mileage}
                    onChange={(event) => setMileage(event.target.value)}
                    numeric="integer"
                  />
                  {(() => {
                    const periodRaw = String(contract.details?.rentalPeriod ?? 'daily').toLowerCase()
                    const period: RentalPeriod =
                      periodRaw === 'weekly' || periodRaw === 'monthly' ? periodRaw : 'daily'
                    const currentRate = displayDetail(contract.details?.dailyRate) || '0.00'
                    const openAssignment = contract.assignments.find(
                      (assignment) => assignment.status === 'active',
                    )
                    const remainingEnd = openAssignment
                      ? Date.parse(openAssignment.endsAt)
                      : Date.parse(contract.endsAt)
                    const remainingStart = openAssignment
                      ? Math.min(
                          remainingEnd - 60_000,
                          Math.max(Date.parse(openAssignment.startsAt) + 60_000, Date.now()),
                        )
                      : Date.now()
                    const remainingDays = Math.max(
                      1,
                      Math.ceil(Math.max(0, remainingEnd - remainingStart) / (24 * 60 * 60 * 1000)),
                    )
                    const units = Math.max(1, periodUnits(remainingDays, period))
                    const periodLabel =
                      period === 'weekly'
                        ? t('contracts.form.periodWeekly')
                        : period === 'monthly'
                          ? t('contracts.form.periodMonthly')
                          : t('contracts.form.periodDaily')
                    const unitLabel =
                      period === 'weekly'
                        ? t('contracts.form.weeks')
                        : period === 'monthly'
                          ? t('contracts.form.months')
                          : t('contracts.form.daysUnit')
                    const adj = toNumber(replaceCharge)
                    const previewDelta =
                      replaceAdjustKind && adj > 0
                        ? (replaceAdjustKind === 'additional' ? adj : -adj) * units
                        : null
                    return (
                      <div className="grid gap-3">
                        <p className="text-muted text-xs" dir="ltr">
                          {t('contracts.form.replacementRateContext', {
                            rate: currentRate,
                            period: periodLabel,
                            units: String(units),
                            unitLabel,
                          })}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Check
                            label={t('contracts.form.replacementAdditional')}
                            hint={t('contracts.form.replacementAdditionalHint')}
                            checked={replaceAdjustKind === 'additional'}
                            onChange={(checked) => {
                              setReplaceAdjustKind(checked ? 'additional' : null)
                              if (!checked) setReplaceCharge('')
                            }}
                          />
                          <Check
                            label={t('contracts.form.replacementDiscount')}
                            hint={t('contracts.form.replacementDiscountHint')}
                            checked={replaceAdjustKind === 'discount'}
                            onChange={(checked) => {
                              setReplaceAdjustKind(checked ? 'discount' : null)
                              if (!checked) setReplaceCharge('')
                            }}
                          />
                        </div>
                        {replaceAdjustKind ? (
                          <Input
                            label={t('contracts.form.replacementCharge')}
                            value={replaceCharge}
                            onChange={(event) => setReplaceCharge(event.target.value)}
                            numeric="decimal"
                            hint={t('contracts.form.replacementChargeHint', { period: periodLabel })}
                            placeholder="0.00"
                            dir="ltr"
                            required
                          />
                        ) : null}
                        {previewDelta != null ? (
                          <p className="text-muted text-xs" dir="ltr">
                            {t('contracts.form.replacementChargePreview', {
                              amount: previewDelta.toFixed(2),
                            })}
                          </p>
                        ) : null}
                      </div>
                    )
                  })()}
                </>
              ) : null}
              {dialog === 'amend' || dialog === 'terms' ? (
                <Input
                  label={
                    dialog === 'amend' ? t('contracts.form.unitAmount') : t('contracts.form.terms')
                  }
                  value={extra}
                  onChange={(event) => setExtra(event.target.value)}
                  numeric={dialog === 'amend' ? 'decimal' : undefined}
                  required
                />
              ) : null}
              {dialog === 'cancel' ||
              dialog === 'replace' ||
              dialog === 'amend' ||
              dialog === 'handover' ||
              dialog === 'return' ? (
                <Input
                  label={t('contracts.form.reason')}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  required={dialog !== 'handover' && dialog !== 'return'}
                />
              ) : null}
              {dialog === 'handover' || dialog === 'return' ? (
                <>
                  <Input
                    label={t('contracts.form.mileage')}
                    value={mileage}
                    onChange={(event) => setMileage(event.target.value)}
                    numeric="integer"
                  />
                  <Input
                    label={t('contracts.form.fuel')}
                    value={fuel}
                    onChange={(event) => setFuel(event.target.value)}
                    numeric="integer"
                  />
                </>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                  {t('common.close')}
                </Button>
                <Button type="submit" loading={state.isLoading}>
                  {t('common.save')}
                </Button>
              </div>
            </form>
          </Modal>

          <SignaturePadDialog
            open={signaturePadOpen}
            onClose={() => setSignaturePadOpen(false)}
            onSave={(signatureFile) => {
              void (async () => {
                setSignatureBusy(true)
                setError(undefined)
                try {
                  await uploadContractDocument({
                    id: contract.id,
                    body: {
                      documentType: 'CUSTOMER_SIGNATURE',
                      filename: signatureFile.name,
                      mimeType: signatureFile.type || 'image/png',
                      contentBase64: await fileToBase64(signatureFile),
                    },
                  }).unwrap()
                  await act({
                    id: contract.id,
                    action: '/sign',
                    body: {
                      signerName: contract.customerName || contract.driverName || 'Hirer',
                      provider: 'internal',
                    },
                  }).unwrap()
                  await act({
                    id: contract.id,
                    action: '/generate-documents',
                  }).unwrap()
                  setSignaturePadOpen(false)
                } catch (caught) {
                  setError(normalizeApiError(caught).message)
                } finally {
                  setSignatureBusy(false)
                }
              })()
            }}
          />
        </section>
      )}
    </QueryState>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid min-w-0 content-start gap-1"><dt className="text-muted text-xs font-medium">{label}</dt><dd className="min-w-0 break-words text-sm font-medium">{children}</dd></div>
}

function displayDetail(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-line bg-surface shadow-card grid gap-3 rounded-2xl border p-5"><h2 className="text-base font-semibold">{title}</h2>{children}</section>
}
