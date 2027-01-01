import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PERMISSIONS, contractDirectoryRoles, financeDirectoryRoles } from '@/app/router/access'
import { useAppSelector } from '@/app/hooks'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Menu, MenuItem } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { StatusBadge } from '@/components/ui/StatusBadge'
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
import { useGetVehicleInspectionsQuery, useGetVehicleQuery } from '@/features/vehicles/api/vehiclesApi'
import {
  lastRecordedMileage,
  latestInspectionReading,
  parseFuelPercent,
  parseMileageKm,
  resolveHandoverPrefill,
  resolveReturnPrefill,
} from '@/features/contracts/utils/custodyReadings'
import { DeleteContractDialog } from '@/features/contracts/components/DeleteContractDialog'
import { RestoreContractDialog } from '@/features/contracts/components/RestoreContractDialog'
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
import { ContractHistoryPanels } from '@/features/contracts/components/ContractHistoryPanels'
import { ContractExtendDialog } from '@/features/contracts/components/ContractExtendDialog'
import { ContractReplaceVehicleDialog } from '@/features/contracts/components/ContractReplaceVehicleDialog'
import { ContractRestoreOriginalDialog } from '@/features/contracts/components/ContractRestoreOriginalDialog'
import { ContractUpdateDialog } from '@/features/contracts/components/ContractUpdateDialog'
import { API_MAX_PAGE_SIZE } from '@/config/constants'
import { useContractOptions } from '@/features/contracts/hooks/useContractOptions'
import type { ContractWriteBody } from '@/features/contracts/schemas/contract.schema'
import {
  isB2bFormContractType,
  isB2cFormContractType,
  isLeaseFormContractType,
  isLpoFormContractType,
  isNrcFormContractType,
} from '@/features/contracts/utils/contractTypeGuards'
import { formatInZone } from '@/features/bookings/utils/zonedTime'
import { operationalTimeZone } from '@/features/bookings/utils/operationalTime'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation, type MessageKey } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { useLazyLookupFinancialOperationQuery } from '@/features/finance/api/financialOperationsApi'
import {
  isUnknownFinancialOutcome,
  reconcileFinancialOperation,
} from '@/features/finance/utils/reconcileFinancialAction'
import { fileToBase64 } from '@/utils/file'

export function ContractDetailsPage() {
  const { contractId = '' } = useParams()
  const navigate = useNavigate()
  const { t, locale, tm } = useTranslation()
  const { can } = usePermissions()
  const roles = useAppSelector((state) => state.auth.user?.roles)
  const options = useContractOptions()
  const query = useGetContractQuery(contractId, {
    skip: !contractId,
    refetchOnMountOrArgChange: true,
  })
  const currentVehicleQuery = useGetVehicleQuery(query.data?.currentVehicleId ?? '', {
    skip: !query.data?.currentVehicleId,
  })
  const currentInspectionsQuery = useGetVehicleInspectionsQuery(query.data?.currentVehicleId ?? '', {
    skip: !query.data?.currentVehicleId,
  })
  const [amendEffectiveAt, setAmendEffectiveAt] = useState(() => new Date().toISOString())
  const [amendIdempotencyKey, setAmendIdempotencyKey] = useState(() => crypto.randomUUID())
  const canViewInvoice =
    can(PERMISSIONS.invoiceView) || hasAnyRole(roles, financeDirectoryRoles) || hasAnyRole(roles, contractDirectoryRoles)
  const invoicesQuery = useGetInvoicesQuery(
    { contractId, page: 1, pageSize: API_MAX_PAGE_SIZE, sort: 'createdAt', order: 'desc' },
    { skip: !contractId || !canViewInvoice },
  )
  const contractInvoices = invoicesQuery.data?.items ?? []
  const linkedInvoice =
    contractInvoices.find((invoice) => invoice.source?.toUpperCase() === 'CONTRACT_HANDOVER') ??
    [...contractInvoices].reverse()[0]
  const [act, state] = useContractActionMutation()
  const [updateContract] = useUpdateContractMutation()
  const [issueStatement, statementState] = useIssueFinalStatementMutation()
  const [lookupFinancialOperation] = useLazyLookupFinancialOperationQuery()
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [documentError, setDocumentError] = useState<string>()
  const [editing, setEditing] = useState(false)
  const [updatingContract, setUpdatingContract] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [dialog, setDialog] = useState<'cancel' | 'extend' | 'replace' | 'restoreOriginal' | 'handover' | 'return' | 'amend' | null>(null)
  const [signaturePadOpen, setSignaturePadOpen] = useState(false)
  const [signatureBusy, setSignatureBusy] = useState(false)
  const [generatingDocs, setGeneratingDocs] = useState(false)
  const [uploadContractDocument] = useUploadContractDocumentMutation()
  const [reason, setReason] = useState('')
  const [extra, setExtra] = useState('')
  const [mileage, setMileage] = useState('')
  const [fuel, setFuel] = useState('')
  const [readingsEdited, setReadingsEdited] = useState(false)
  const [downloadDocument, downloadState] = useLazyGetContractDocumentContentQuery()
  const [downloadAgreementPdf, agreementPdfState] = useLazyGetAgreementHistoryContentQuery()
  const [historyError, setHistoryError] = useState<string>()
  const [openingHistoryId, setOpeningHistoryId] = useState<string>()
  const [openingDocumentId, setOpeningDocumentId] = useState<string>()
  const row = query.data
  const liveCustodyForReadings = row
    ? [...row.assignments]
        .reverse()
        .find((assignment) => assignment.status === 'active' && assignment.assignmentType !== 'hold')
    : undefined
  const originalAssignmentForReadings = row
    ? [...row.assignments]
        .filter((assignment) => assignment.assignmentType !== 'hold')
        .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))[0]
    : undefined
  const currentInspection = latestInspectionReading(currentInspectionsQuery.data?.items)
  const useOriginalHandover = Boolean(
    liveCustodyForReadings && liveCustodyForReadings.id === originalAssignmentForReadings?.id,
  )
  const currentVehicleMileageKm = currentVehicleQuery.data?.mileageKm ?? row?.currentMileageKm
  const handoverPrefill = resolveHandoverPrefill({
    vehicleMileageKm: currentVehicleMileageKm,
    assignmentKmOut: liveCustodyForReadings?.kmOut,
    assignmentFuelOut: liveCustodyForReadings?.fuelOut,
    inspectionMileageKm: currentInspection.mileageKm,
    inspectionFuelPercent: currentInspection.fuelPercent ?? row?.currentFuelPercent,
    originalHandoverMileageKm: row?.handover?.mileageKm ?? originalAssignmentForReadings?.kmOut,
    originalHandoverFuelPercent: row?.handover?.fuelPercent ?? originalAssignmentForReadings?.fuelOut,
    useOriginalHandover,
  })
  const returnPrefill = resolveReturnPrefill({
    vehicleMileageKm: currentVehicleMileageKm,
    assignmentKmOut: liveCustodyForReadings?.kmOut,
    assignmentFuelOut: liveCustodyForReadings?.fuelOut ?? row?.currentFuelPercent,
    inspectionMileageKm: currentInspection.mileageKm,
    inspectionFuelPercent: currentInspection.fuelPercent,
    originalHandoverMileageKm: row?.handover?.mileageKm ?? originalAssignmentForReadings?.kmOut,
    originalHandoverFuelPercent: row?.handover?.fuelPercent ?? originalAssignmentForReadings?.fuelOut,
    useOriginalHandover,
  })
  const lastHandoverMileage = handoverPrefill.mileageKm
  const lastReturnMileage = returnPrefill.mileageKm
  const lastHandoverFuel = handoverPrefill.fuelPercent
  const lastReturnFuel = returnPrefill.fuelPercent
  useEffect(() => {
    if (dialog !== 'handover' && dialog !== 'return') return
    if (readingsEdited) return
    const prefill = dialog === 'handover' ? handoverPrefill : returnPrefill
    setMileage(prefill.mileageKm != null ? String(prefill.mileageKm) : '')
    setFuel(prefill.fuelPercent != null ? String(prefill.fuelPercent) : '')
  }, [
    dialog,
    readingsEdited,
    handoverPrefill.fuelPercent,
    handoverPrefill.mileageKm,
    returnPrefill.fuelPercent,
    returnPrefill.mileageKm,
  ])
  useDocumentTitle(row?.contractNumber ?? t('contracts.title'))
  const branches = useBranchOptions({ organizationId: row?.organizationId })
  const zone = operationalTimeZone(row?.timezone, branches.timezoneById.get(row?.branchId ?? ''))
  const staff = hasAnyRole(roles, contractDirectoryRoles)
  const canUpdate = can(PERMISSIONS.contractUpdate) || staff
  // Staff fallback matches update — sessions may predate contract.delete.
  const canDelete = can(PERMISSIONS.contractDelete) || staff
  const isTrashed = Boolean(row?.deletedAt)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function saveContractEdit(body: ContractWriteBody) {
    const saved = await updateContract({ id: contractId, body }).unwrap()
    setNotice(t('contracts.form.updated'))
    setEditing(false)
    await query.refetch()
    return saved
  }

  async function run(action: string, body?: unknown) {
    setError(undefined)
    const longRunning =
      action === '/extend' || action === '/replace-vehicle' || action === '/amend-pricing'
    try {
      const result = await act({ id: contractId, action, body }).unwrap()
      if (action === '/complete' && result.status !== 'completed') {
        setError(t('contracts.updateContract.closeNotConfirmed'))
        return
      }
      setDialog(null)
      await query.refetch()
    } catch (caught) {
      const normalized = normalizeApiError(caught)
      if (longRunning && isUnknownFinancialOutcome(caught)) {
        setError('errors.outcomeUnknown')
        try {
          await act({ id: contractId, action, body }).unwrap()
          setError(undefined)
          setDialog(null)
          await query.refetch()
          return
        } catch (retryCaught) {
          await query.refetch()
          if (isUnknownFinancialOutcome(retryCaught)) {
            setError('errors.outcomeUnknown')
            return
          }
          setError(normalizeApiError(retryCaught).message)
          return
        }
      }
      setError(normalized.message)
    }
  }

  async function runFinalStatement() {
    setError(undefined)
    try {
      await issueStatement(contractId).unwrap()
    } catch (caught) {
      if (isUnknownFinancialOutcome(caught)) {
        setError('errors.outcomeUnknown')
        const outcome = await reconcileFinancialOperation({
          lookup: () =>
            lookupFinancialOperation({ operationType: 'contract.close', sourceId: contractId }).unwrap(),
          refetchDocument: async () => {
            const refreshed = await query.refetch()
            return refreshed.data
          },
          isComplete: (_document, operation) => operation.status === 'completed',
        })
        if (outcome.kind === 'completed') {
          setError(undefined)
          return
        }
        setError(outcome.kind === 'failed' ? outcome.message : 'errors.outcomeUnknown')
        return
      }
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
      isFetching={query.isFetching && !query.isLoading}
      error={query.error}
      onRetry={query.refetch}
      isEmpty={(data) => !data.id}
      emptyTitle={t('contracts.emptyTitle')}
      emptyDescription={t('contracts.emptyDescription')}
    >
      {(contract) => {
        const liveCustody = [...contract.assignments]
          .reverse()
          .find((assignment) => assignment.status === 'active' && assignment.assignmentType !== 'hold')
        const latestReplacement = [...contract.replacements].at(-1)
        const originalAssignment = [...contract.assignments]
          .filter((assignment) => assignment.assignmentType !== 'hold')
          .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))[0]
        const detailsRecord = (contract.details ?? {}) as Record<string, unknown>
        const parseReading = (value: unknown) => {
          if (typeof value === 'number' && Number.isFinite(value)) return value
          if (typeof value !== 'string' || !value.trim()) return Number.NaN
          const parsed = Number(value)
          return Number.isFinite(parsed) ? parsed : Number.NaN
        }
        const originalKmOut =
          originalAssignment?.kmOut ??
          contract.handover?.mileageKm ??
          parseReading(detailsRecord.mileage ?? detailsRecord.kmOut)
        const originalFuelOut =
          originalAssignment?.fuelOut ??
          contract.handover?.fuelPercent ??
          parseReading(detailsRecord.fuel ?? detailsRecord.fuelPercent)
        const originalCondition =
          originalAssignment?.condition ??
          contract.handover?.condition ??
          (typeof detailsRecord.vehicleCondition === 'string' ? detailsRecord.vehicleCondition : undefined)
        const originalHandoverNotes = originalAssignment?.inspectionNotes ?? contract.handover?.notes
        const openTemporary = [...contract.replacements]
          .reverse()
          .find((event) => event.replacementKind === 'temporary' && event.status !== 'restored')
        return (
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
                {isTrashed ? (
                  canDelete ? (
                    <Button type="button" onClick={() => setRestoreOpen(true)}>
                      {t('contracts.actions.restore')}
                    </Button>
                  ) : null
                ) : (
                  <>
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
                    {contract.status === 'draft' &&
                    staff &&
                    contract.type !== 'draft_b2c' &&
                    contract.type !== 'draft_b2b' ? (
                      <Button type="button" loading={state.isLoading} onClick={() => void run('/submit')}>
                        {t('contracts.actions.submit')}
                      </Button>
                    ) : null}
                    {contract.status === 'pending_approval' && can(PERMISSIONS.contractApprove) ? (
                      <Button type="button" loading={state.isLoading} onClick={() => void run('/approve')}>
                        {t('contracts.actions.approve')}
                      </Button>
                    ) : null}
                    {(contract.status === 'approved' || contract.status === 'reserved') && staff ? (
                      <Button type="button" loading={state.isLoading} onClick={() => void run('/activate')}>
                        {t('contracts.actions.activate')}
                      </Button>
                    ) : null}
                    {contract.status === 'suspended' && staff ? (
                      <Button type="button" onClick={() => void run('/resume')}>
                        {t('contracts.actions.resume')}
                      </Button>
                    ) : null}
                    {contract.status === 'active' && staff ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setExtra('')
                          setDialog('extend')
                        }}
                      >
                        {t('contracts.actions.extend')}
                      </Button>
                    ) : null}
                    {contract.status === 'active' && can(PERMISSIONS.contractAmendPricing) ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setAmendEffectiveAt(new Date().toISOString())
                          setAmendIdempotencyKey(crypto.randomUUID())
                          setDialog('amend')
                        }}
                      >
                        {t('contracts.actions.amend')}
                      </Button>
                    ) : null}
                    {contract.status === 'active' && staff ? (
                      <Button type="button" variant="secondary" onClick={() => setDialog('replace')}>
                        {t('contracts.actions.replace')}
                      </Button>
                    ) : null}
                    {contract.status === 'active' && staff && openTemporary ? (
                      <Button type="button" variant="secondary" onClick={() => setDialog('restoreOriginal')}>
                        {t('contracts.actions.restoreOriginal')}
                      </Button>
                    ) : null}
                    {(((contract.status === 'approved' || contract.status === 'reserved') && !contract.handover) ||
                      ((contract.status === 'active' || contract.status === 'suspended') &&
                        !contract.handover)) &&
                    staff ? (
                      <Button
                        type="button"
                        onClick={() => {
                          setReadingsEdited(false)
                          setMileage(lastHandoverMileage != null ? String(lastHandoverMileage) : '')
                          setFuel(lastHandoverFuel != null ? String(lastHandoverFuel) : '')
                          setDialog('handover')
                        }}
                      >
                        {t('contracts.actions.handover')}
                      </Button>
                    ) : null}
                    {(contract.status === 'active' || contract.status === 'suspended') &&
                    contract.handover &&
                    !contract.vehicleReturn &&
                    staff ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setReadingsEdited(false)
                          setMileage(lastReturnMileage != null ? String(lastReturnMileage) : '')
                          setFuel(lastReturnFuel != null ? String(lastReturnFuel) : '')
                          setDialog('return')
                        }}
                      >
                        {t('contracts.actions.return')}
                      </Button>
                    ) : null}
                    {(contract.status === 'active' || contract.status === 'suspended') &&
                    contract.vehicleReturn &&
                    staff ? (
                      <Button
                        type="button"
                        loading={state.isLoading}
                        onClick={() => void run('/complete')}
                      >
                        {t('contracts.actions.complete')}
                      </Button>
                    ) : null}
                    {(contract.status === 'completed' || contract.vehicleReturn) &&
                    staff &&
                    !(contract.settlements ?? []).some(
                      (row) => row.kind === 'final_statement' && row.status === 'issued',
                    ) ? (
                      <Button
                        type="button"
                        variant="secondary"
                        loading={statementState.isLoading}
                        onClick={() => void runFinalStatement()}
                      >
                        {t('contracts.actions.finalStatement')}
                      </Button>
                    ) : null}
                    {['draft', 'pending_approval', 'approved', 'reserved'].includes(contract.status) && staff ? (
                      <Button type="button" variant="danger" onClick={() => setDialog('cancel')}>
                        {t('contracts.actions.cancel')}
                      </Button>
                    ) : null}
                    {(linkedInvoice ||
                      (staff && canUpdate) ||
                      canDelete ||
                      ((isLeaseFormContractType(contract.type) ||
                        isLpoFormContractType(contract.type) ||
                        isNrcFormContractType(contract.type)) &&
                        ((contract.status === 'draft' && canUpdate) ||
                          (contract.status === 'active' && canUpdate)))) ? (
                      <Menu label={t('common.actions')} variant="secondary">
                        {(isLeaseFormContractType(contract.type) ||
                          isLpoFormContractType(contract.type) ||
                          isNrcFormContractType(contract.type)) &&
                        ((contract.status === 'draft' && canUpdate) ||
                          (contract.status === 'active' && canUpdate)) ? (
                          <MenuItem onSelect={() => setEditing(true)}>{t('common.edit')}</MenuItem>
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
                        {staff &&
                        canUpdate &&
                        (contract.status === 'active' || contract.status === 'suspended') ? (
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
                        {canDelete ? (
                          <MenuItem onSelect={() => setDeleteOpen(true)}>
                            {t('contracts.actions.delete')}
                          </MenuItem>
                        ) : null}
                      </Menu>
                    ) : null}
                  </>
                )}
              </div>
            }
          />
          {isTrashed ? <Alert tone="warning">{t('contracts.trash.banner')}</Alert> : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}
          {state.isLoading ? <Alert tone="info">{t('contracts.actions.processing')}</Alert> : null}
          {error ? (
            <Alert
              tone={
                error === 'errors.timeoutProcessing' || error === 'errors.outcomeUnknown'
                  ? 'warning'
                  : 'danger'
              }
            >
              {tm(error)}
            </Alert>
          ) : null}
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
                {contract.customerId ? (
                  <Link className="text-brand font-medium hover:underline" to={`${appConfig.routes.customers}/${encodeURIComponent(contract.customerId)}`}>{contract.customerName}</Link>
                ) : (
                  <span>{contract.customerName || t('common.notSet')}</span>
                )}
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
              {contract.details?.replacementChargeAmount &&
              String(contract.details.replacementChargeAmount) !== '0.00' ? (
                <Item label={t('contracts.form.replacementCharge')}>
                  <span dir="ltr">
                    {displayDetail(contract.details.replacementChargeAmount)}
                    {contract.details.currency ? ` ${displayDetail(contract.details.currency)}` : ''}
                  </span>
                </Item>
              ) : null}
              {contract.financials?.contractGrandTotal || contract.details?.grandTotal ? (
                <Item label={t('contracts.form.total')}>
                  <span dir="ltr">
                    {displayDetail(contract.financials?.contractGrandTotal ?? contract.details?.grandTotal)}
                    {contract.details?.currency ? ` ${displayDetail(contract.details.currency)}` : ''}
                  </span>
                </Item>
              ) : null}
              {contract.financials ? (
                <Item label={t('contracts.financials.outstanding')}>
                  <span dir="ltr">
                    {contract.financials.outstandingBalance}
                    {contract.details?.currency ? ` ${displayDetail(contract.details.currency)}` : ''}
                  </span>
                </Item>
              ) : null}
              {contract.lenderName ? <Item label={t('contracts.form.lender')}>{contract.lenderName}</Item> : null}
              {contract.companyName ? <Item label={t('contracts.form.company')}>{contract.companyName}</Item> : null}
              {contract.notes ? <Item label={t('contracts.form.notes')}>{contract.notes}</Item> : null}
            </dl>
          </section>

          {contract.financials ? (
            <Section title={t('contracts.sections.financials')}>
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Item label={t('contracts.financials.originalAmount')}>
                  <span dir="ltr">{contract.financials.originalContractAmount}</span>
                </Item>
                <Item label={t('contracts.financials.originalVat')}>
                  <span dir="ltr">{contract.financials.originalVatAmount}</span>
                </Item>
                <Item label={t('contracts.financials.additional')}>
                  <span dir="ltr">{contract.financials.additionalRentalCharges}</span>
                </Item>
                <Item label={t('contracts.financials.replacement')}>
                  <span dir="ltr">{contract.financials.replacementRentalAdjustments}</span>
                </Item>
                <Item label={t('contracts.financials.extension')}>
                  <span dir="ltr">{contract.financials.extensionRentalCharges}</span>
                </Item>
                <Item label={t('contracts.financials.creditNotes')}>
                  <span dir="ltr">{contract.financials.creditNotes}</span>
                </Item>
                <Item label={t('contracts.financials.debitNotes')}>
                  <span dir="ltr">{contract.financials.debitNotes}</span>
                </Item>
                <Item label={t('contracts.financials.postedInvoices')}>
                  <span dir="ltr">{contract.financials.postedInvoiceTotals}</span>
                </Item>
                <Item label={t('contracts.financials.pending')}>
                  <span dir="ltr">{contract.financials.pendingAdjustments}</span>
                </Item>
                <Item label={t('contracts.financials.vat')}>
                  <span dir="ltr">{contract.financials.contractVat}</span>
                </Item>
                <Item label={t('contracts.financials.contractTotal')}>
                  <span dir="ltr">{contract.financials.contractGrandTotal}</span>
                </Item>
                <Item label={t('contracts.financials.paid')}>
                  <span dir="ltr">{contract.financials.paidAmount}</span>
                </Item>
                <Item label={t('contracts.financials.outstanding')}>
                  <span dir="ltr">{contract.financials.outstandingBalance}</span>
                </Item>
              </dl>
              {contract.financials.reconciliation ? (
                <Alert
                  tone={
                    contract.financials.reconciliation.mismatches.length === 0 ? 'success' : 'warning'
                  }
                >
                  {contract.financials.reconciliation.mismatches.length === 0
                    ? t('contracts.financials.reconciled')
                    : t('contracts.financials.mismatch')}
                </Alert>
              ) : null}
            </Section>
          ) : null}

          <Section title={t('contracts.sections.documents')}>
            {documentError ? <Alert tone="danger">{tm(documentError)}</Alert> : null}
            {(() => {
              const generatedTypes = new Set([
                'generated_contract',
                'generated_invoice',
                'generated_extension_invoice',
                'generated_replacement',
              ])
              const nonSignature = [...contract.documents].filter(
                (doc) => doc.documentType !== 'customer_signature',
              )
              // Contract documents: only the latest PDF per generated type (+ all uploads).
              const latestGenerated = new Map<string, (typeof nonSignature)[number]>()
              for (const doc of nonSignature) {
                if (!generatedTypes.has(doc.documentType)) continue
                const current = latestGenerated.get(doc.documentType)
                if (!current || Date.parse(doc.createdAt) > Date.parse(current.createdAt)) {
                  latestGenerated.set(doc.documentType, doc)
                }
              }
              const documentRows = nonSignature
                .filter((doc) =>
                  generatedTypes.has(doc.documentType)
                    ? latestGenerated.get(doc.documentType)?.id === doc.id
                    : true,
                )
                .sort((left, right) => {
                  const rank = (type: string) =>
                    type === 'generated_contract'
                      ? 0
                      : type === 'generated_invoice'
                        ? 1
                        : type === 'generated_extension_invoice'
                          ? 2
                          : type === 'generated_replacement'
                            ? 3
                            : 4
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
                    const isGeneratedPdf = generatedTypes.has(attachment.documentType)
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

          <Section title={t('contracts.sections.assignments')}>
            <ul className="grid gap-2">
              {contract.assignments.map((assignment) => {
                const isLiveCustody =
                  assignment.status === 'active' && assignment.assignmentType !== 'hold'
                return (
                  <li
                    key={assignment.id}
                    className={`rounded-md border px-3 py-2 text-sm ${
                      isLiveCustody ? 'border-brand/40 bg-brand/5' : 'border-line'
                    }`}
                  >
                    <Link
                      className="text-brand font-medium hover:underline"
                      dir="ltr"
                      to={`${appConfig.routes.vehicles}/${encodeURIComponent(assignment.vehicleId)}`}
                    >
                      {assignment.vehiclePlate ?? assignment.vehicleId}
                    </Link>
                    {assignment.vehicleId === contract.currentVehicleId && isLiveCustody ? (
                      <span className="text-brand ms-2 text-xs font-medium">
                        {t('contracts.columns.vehicle')}
                      </span>
                    ) : null}
                    <span className="text-muted ms-2" dir="ltr">
                      {formatInZone(assignment.startsAt, zone, locale)} –{' '}
                      {formatInZone(assignment.endsAt, zone, locale)}
                    </span>
                    <span className="ms-2">{assignment.assignmentType ?? t('contracts.assignmentHistory.contract')}</span>
                    <span className="ms-2">{assignment.status}</span>
                    {assignment.kmOut != null || assignment.kmIn != null || assignment.id === originalAssignment?.id ? (
                      <span className="text-muted ms-2" dir="ltr">
                        {t('contracts.assignmentHistory.km')}:{' '}
                        {assignment.kmOut ?? (assignment.id === originalAssignment?.id && Number.isFinite(originalKmOut) ? originalKmOut : '—')} / {assignment.kmIn ?? '—'}
                      </span>
                    ) : null}
                    {assignment.fuelOut != null || assignment.fuelIn != null || assignment.id === originalAssignment?.id ? (
                      <span className="text-muted ms-2" dir="ltr">
                        {t('contracts.assignmentHistory.fuel')}:{' '}
                        {assignment.fuelOut ?? (assignment.id === originalAssignment?.id && Number.isFinite(originalFuelOut) ? originalFuelOut : '—')} / {assignment.fuelIn ?? '—'}
                      </span>
                    ) : null}
                    {assignment.condition || (assignment.id === originalAssignment?.id && originalCondition) ? (
                      <p className="text-muted mt-1">
                        {t('contracts.assignmentHistory.condition')}: {assignment.condition ?? originalCondition}
                      </p>
                    ) : null}
                    {assignment.inspectionNotes || (assignment.id === originalAssignment?.id && originalHandoverNotes) ? (
                      <p className="text-muted mt-1">{assignment.inspectionNotes ?? originalHandoverNotes}</p>
                    ) : null}
                    {assignment.damageNotes ? (
                      <p className="text-muted mt-1">{assignment.damageNotes}</p>
                    ) : null}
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
                  {charge.sourceId ? ` · ${charge.sourceId}` : ''}
                  {charge.billingStatus ? ` · ${t('contracts.billingStatus')}: ${charge.billingStatus}` : ''}
                  {charge.supersededBy ? ` (${t('contracts.superseded')})` : ''}
                </li>
              ))}
            </ul>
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
              {staff && !isTrashed ? (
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
            {Number.isFinite(originalKmOut) || Number.isFinite(originalFuelOut) || originalCondition ? (
              <div className="grid gap-1">
                <p className="text-sm font-medium">
                  {t('contracts.form.replacementOriginalVehicle')}
                  {originalAssignment?.vehiclePlate ? ` · ${originalAssignment.vehiclePlate}` : ''}
                </p>
                <p className="text-sm" dir="ltr">
                  {Number.isFinite(originalKmOut) ? `${originalKmOut} km` : '—'} ·{' '}
                  {Number.isFinite(originalFuelOut) ? `${originalFuelOut}%` : '—'}
                  {originalCondition ? ` · ${originalCondition}` : ''}
                  {originalHandoverNotes ? ` · ${originalHandoverNotes}` : ''}
                </p>
              </div>
            ) : (
              <p className="text-muted text-sm">{t('common.notSet')}</p>
            )}
            {(liveCustody && liveCustody.id !== originalAssignment?.id) ||
            (!liveCustody && latestReplacement) ? (
              <div className="mt-3 grid gap-1">
                <p className="text-sm font-medium">
                  {t('contracts.form.replacementNewVehicle')}
                  {liveCustody?.vehiclePlate || latestReplacement?.replacementPlate || contract.currentPlate
                    ? ` · ${liveCustody?.vehiclePlate ?? latestReplacement?.replacementPlate ?? contract.currentPlate}`
                    : ''}
                </p>
                <p className="text-sm" dir="ltr">
                  {(liveCustody?.kmOut ?? latestReplacement?.newMileageKm) != null
                    ? `${liveCustody?.kmOut ?? latestReplacement?.newMileageKm} km`
                    : '—'}{' '}
                  ·{' '}
                  {(liveCustody?.fuelOut ?? latestReplacement?.newFuelPercent) != null
                    ? `${liveCustody?.fuelOut ?? latestReplacement?.newFuelPercent}%`
                    : '—'}
                </p>
                {liveCustody?.handoverAt || latestReplacement?.occurredAt ? (
                  <p className="text-muted text-sm" dir="ltr">
                    {formatInZone(
                      liveCustody?.handoverAt ?? latestReplacement?.occurredAt ?? '',
                      zone,
                      locale,
                    )}
                  </p>
                ) : null}
              </div>
            ) : null}
            {contract.handover?.occurredAt ? (
              <p className="text-muted mt-1 text-sm" dir="ltr">
                {formatInZone(contract.handover.occurredAt, zone, locale)}
              </p>
            ) : null}
            {contract.vehicleReturn ? (
              <p className="text-sm" dir="ltr">
                {t('contracts.sections.return')}: {contract.vehicleReturn.mileageKm} km · {contract.vehicleReturn.fuelPercent}% · {contract.vehicleReturn.condition}
                {contract.vehicleReturn.occurredAt ? ` · ${formatInZone(contract.vehicleReturn.occurredAt, zone, locale)}` : ''}
              </p>
            ) : null}
          </Section>
          <Section title={t('contracts.sections.closure')}>
            <p className="text-muted text-sm">{t('contracts.closure.hint')}</p>
            <p className="text-muted text-sm">{t('contracts.closure.returnVsClose')}</p>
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
            {contract.status === 'completed' ? (
              <p className="text-sm">{t('contracts.closure.closedConfirmed')}</p>
            ) : contract.vehicleReturn ? (
              <p className="text-sm">{t('contracts.closure.awaitingClose')}</p>
            ) : (
              <p className="text-sm">{t('contracts.closure.awaitingReturn')}</p>
            )}
            {contract.closure?.financialStatus === 'open' ? (
              <p className="text-muted text-sm">{t('contracts.closure.outstandingRemains')}</p>
            ) : null}
            {(contract.settlements ?? []).length > 0 ? (
              <ul className="mt-4 grid gap-3">
                {(contract.settlements ?? []).map((statement) => (
                  <li key={statement.id} className="border-line rounded-md border px-3 py-3 text-sm">
                    <p className="font-medium" dir="ltr">
                      {statement.statementNumber} · {statement.totalAmount} {statement.currency}
                    </p>
                    <p className="text-muted mt-1">{statement.disclaimer}</p>
                    {statement.isTaxInvoice ? null : (
                      <p className="text-muted mt-1">{t('contracts.closure.notTaxInvoice')}</p>
                    )}
                    <p className="text-muted mt-1">{t('contracts.closure.notProofOfPayment')}</p>
                    {statement.issuedAt ? (
                      <p className="text-muted mt-1" dir="ltr">
                        {t('contracts.closure.statement.issuedAt')}: {formatInZone(statement.issuedAt, zone, locale)}
                      </p>
                    ) : null}
                    {statement.snapshot ? (
                      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                        <Item label={t('contracts.closure.statement.customer')}>
                          {statement.snapshot.customerName || t('common.notSet')}
                        </Item>
                        {statement.snapshot.customerPhone ? (
                          <Item label={t('common.phone')}>
                            <span dir="ltr">{statement.snapshot.customerPhone}</span>
                          </Item>
                        ) : null}
                        <Item label={t('contracts.columns.number')}>
                          <span dir="ltr">{statement.snapshot.contractNumber || contract.contractNumber}</span>
                        </Item>
                        <Item label={t('contracts.closure.statement.vehicle')}>
                          <span dir="ltr">
                            {[statement.snapshot.vehiclePlate, statement.snapshot.vehicleName]
                              .filter(Boolean)
                              .join(' · ') || t('common.notSet')}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.originalRental')}>
                          <span dir="ltr">
                            {statement.snapshot.originalRentalAmount ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.extensions')}>
                          <span dir="ltr">
                            {statement.snapshot.extensionAmount ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.additional')}>
                          <span dir="ltr">
                            {statement.snapshot.additionalCharges ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.discounts')}>
                          <span dir="ltr">
                            {statement.snapshot.discountAmount ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.vat')}>
                          <span dir="ltr">
                            {statement.snapshot.vatAmount ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.invoiceTotal')}>
                          <span dir="ltr">
                            {statement.snapshot.totalInvoiceAmount ?? statement.totalAmount} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.payments')}>
                          <span dir="ltr">
                            {statement.snapshot.paymentsReceived ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.credited')}>
                          <span dir="ltr">
                            {statement.snapshot.creditedAmount ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.refunds')}>
                          <span dir="ltr">
                            {statement.snapshot.refunds ?? '—'} {statement.currency}
                          </span>
                        </Item>
                        <Item label={t('contracts.closure.statement.outstanding')}>
                          <span dir="ltr">
                            {statement.snapshot.outstandingBalance ?? '—'} {statement.currency}
                          </span>
                        </Item>
                      </dl>
                    ) : (
                      <ul className="mt-2 grid gap-1">
                        {statement.lines.map((line, index) => (
                          <li key={`${statement.id}-${index}`} className="flex justify-between gap-3" dir="ltr">
                            <span>{line.description}</span>
                            <span>
                              {line.amount} {statement.currency}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(statement.snapshot?.payments ?? []).length > 0 ? (
                      <ul className="mt-3 grid gap-1">
                        {(statement.snapshot?.payments ?? []).map((payment) => (
                          <li key={`${statement.id}-${payment.id}-${payment.invoiceNumber}`} dir="ltr">
                            {payment.paymentNumber} · {payment.invoiceNumber} · {payment.amount} {statement.currency}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {(statement.snapshot?.refundsList ?? []).length > 0 ? (
                      <ul className="mt-3 grid gap-1">
                        {(statement.snapshot?.refundsList ?? []).map((refund) => (
                          <li key={`${statement.id}-${refund.id}`} dir="ltr">
                            {refund.documentNumber} · {refund.amount} {statement.currency}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {(statement.snapshot?.invoices ?? []).length > 0 ? (
                      <ul className="text-muted mt-2 grid gap-1">
                        {(statement.snapshot?.invoices ?? []).map((invoice) => (
                          <li key={`${statement.id}-${invoice.id}`} dir="ltr">
                            {invoice.documentNumber}: {invoice.totalAmount} · {t('contracts.closure.statement.payments')}{' '}
                            {invoice.paidAmount} · {t('contracts.closure.statement.outstanding')} {invoice.outstandingAmount}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
          <Section title={t('contracts.sections.extensions')}>
            {contract.extensions.length === 0 ? (
              <p className="text-muted text-sm">{t('common.notSet')}</p>
            ) : (
              <ul className="grid gap-2">
                {contract.extensions.map((extension) => (
                  <li key={extension.id} className="border-line rounded-md border px-3 py-2 text-sm">
                    <p className="font-medium" dir="ltr">
                      {extension.totalAmount} {extension.currency}
                      {extension.quantityDays != null ? ` · ${extension.quantityDays}` : ''}
                    </p>
                    {extension.startsAt && extension.endsAt ? (
                      <p className="text-muted mt-1" dir="ltr">
                        {formatInZone(extension.startsAt, zone, locale)} –{' '}
                        {formatInZone(extension.endsAt, zone, locale)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={t('contracts.sections.replacements')}>
            {contract.replacements.map((event) => (
              <div key={event.id} className="grid gap-0.5 text-sm" dir="ltr">
                <p>{event.previousPlate} → {event.replacementPlate} · {event.reason}</p>
                <p className="text-muted text-xs">
                  {t('contracts.replacementHistory.originalReadings', {
                    plate: event.previousPlate,
                    km: event.previousMileageKm != null ? String(event.previousMileageKm) : '—',
                    fuel: event.previousFuelPercent != null ? String(event.previousFuelPercent) : '—',
                  })}
                </p>
                <p className="text-muted text-xs">
                  {t('contracts.replacementHistory.replacementReadings', {
                    plate: event.replacementPlate,
                    km: event.newMileageKm != null ? String(event.newMileageKm) : '—',
                    fuel: event.newFuelPercent != null ? String(event.newFuelPercent) : '—',
                  })}
                </p>
              </div>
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
          {(() => {
            const extensionDocs = [...contract.documents]
              .filter((doc) => doc.documentType === 'generated_extension_invoice')
              .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
            const legacyExtensionDocuments = extensionDocs.slice(1)
            return (
              <ContractHistoryPanels
                agreementHistory={contract.agreementHistory ?? []}
                legacyExtensionDocuments={legacyExtensionDocuments}
                replacements={contract.replacements}
                formatDateTime={(iso) => formatInZone(iso, zone, locale)}
                historyError={historyError}
                openingHistoryId={openingHistoryId ?? openingDocumentId}
                isLoading={agreementPdfState.isLoading || downloadState.isLoading}
                onOpenPdf={(historyId) => void openAgreementPdf(historyId)}
                onOpenDocument={(document) => void openDocumentPdf(document)}
              />
            )
          })()}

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
              onSubmit={saveContractEdit}
            />
          ) : null}
          {editing && isB2bFormContractType(contract.type) ? (
            <ContractB2bFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={saveContractEdit}
            />
          ) : null}
          {editing && isLpoFormContractType(contract.type) ? (
            <ContractLpoFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={saveContractEdit}
            />
          ) : null}
          {editing && isNrcFormContractType(contract.type) ? (
            <ContractNrcFormDialog
              open
              contract={contract}
              onClose={() => setEditing(false)}
              onSubmit={saveContractEdit}
            />
          ) : null}
          <ContractReplaceVehicleDialog
            open={dialog === 'replace'}
            loading={state.isLoading}
            organizationId={contract.organizationId}
            currentVehicleId={contract.currentVehicleId}
            currentPlate={contract.currentPlate}
            currentVehicleName={contract.currentVehicleName}
            handoverMileageKm={
              liveCustody?.kmOut ??
              (liveCustody?.id === originalAssignment?.id && Number.isFinite(originalKmOut) ? originalKmOut : undefined)
            }
            handoverFuelPercent={
              liveCustody?.fuelOut ??
              (liveCustody?.id === originalAssignment?.id && Number.isFinite(originalFuelOut) ? originalFuelOut : undefined)
            }
            currency={String(contract.currency || 'AED')}
            contractNumber={contract.contractNumber}
            contractStartsAt={contract.startsAt}
            contractEndsAt={contract.endsAt}
            contractDetails={contract.details as Record<string, unknown> | undefined}
            availableTo={liveCustody?.endsAt ?? contract.endsAt}
            onClose={() => setDialog(null)}
            onSubmit={(body) => {
              const open = liveCustody
              const start = open ? new Date(open.startsAt).getTime() : Date.now()
              const end = open ? new Date(open.endsAt).getTime() : Date.now() + 3_600_000
              const requested = Date.parse(body.occurredAt)
              const occurredAt = new Date(
                Math.min(
                  end - 60_000,
                  Math.max(start + 60_000, Number.isFinite(requested) ? requested : Date.now()),
                ),
              ).toISOString()
              void run('/replace-vehicle', { ...body, occurredAt })
            }}
          />

          <ContractRestoreOriginalDialog
            open={dialog === 'restoreOriginal'}
            loading={state.isLoading}
            originalPlate={openTemporary?.previousPlate}
            replacementPlate={openTemporary?.replacementPlate ?? contract.currentPlate}
            originalVehicleId={openTemporary?.previousVehicleId}
            replacementVehicleId={openTemporary?.replacementVehicleId ?? contract.currentVehicleId}
            replacementKmOut={liveCustody?.kmOut}
            replacementFuelOut={liveCustody?.fuelOut}
            originalLastMileageKm={openTemporary?.previousMileageKm ?? originalAssignment?.kmIn}
            originalLastFuelPercent={openTemporary?.previousFuelPercent ?? originalAssignment?.fuelIn}
            onClose={() => setDialog(null)}
            onSubmit={(body) => {
              const start = liveCustody ? new Date(liveCustody.startsAt).getTime() : Date.now()
              const end = liveCustody ? new Date(liveCustody.endsAt).getTime() : Date.now() + 3_600_000
              const occurredAt = new Date(
                Math.min(end - 60_000, Math.max(start + 60_000, Date.now())),
              ).toISOString()
              void run('/restore-original-vehicle', { ...body, occurredAt })
            }}
          />

          <ContractExtendDialog
            open={dialog === 'extend'}
            loading={state.isLoading}
            contract={contract}
            timeZone={zone}
            locale={locale}
            onClose={() => setDialog(null)}
            onSubmit={(body) => {
              void run('/extend', body)
            }}
          />

          <Modal
            open={dialog !== null && dialog !== 'replace' && dialog !== 'extend' && dialog !== 'restoreOriginal'}
            title={t('contracts.actions.more')}
            onClose={() => {
              setReadingsEdited(false)
              setDialog(null)
            }}
          >
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (dialog === 'cancel') {
                  void run(contract.status === 'pending_approval' ? '/reject' : '/cancel', { reason })
                }
                if (dialog === 'amend') {
                  void run('/amend-pricing', {
                    unitAmount: extra,
                    reason,
                    effectiveAt: amendEffectiveAt,
                    idempotencyKey: amendIdempotencyKey,
                  })
                }
                if (dialog === 'handover' || dialog === 'return') {
                  const mileageKm = parseMileageKm(mileage)
                  const fuelPercent = parseFuelPercent(fuel)
                  const floor =
                    dialog === 'return'
                      ? lastReturnMileage
                      : lastRecordedMileage(currentVehicleMileageKm, currentInspection.mileageKm)
                  if (mileageKm == null) {
                    setError(t('contracts.form.returnMileageInvalid'))
                    return
                  }
                  if (floor != null && mileageKm < floor) {
                    setError(t('contracts.form.returnMileageBelowLast', { km: floor }))
                    return
                  }
                  if (fuelPercent == null) {
                    setError(t('contracts.form.fuelInvalid'))
                    return
                  }
                  void run(dialog === 'handover' ? '/handover' : '/return', {
                    occurredAt: new Date().toISOString(),
                    mileageKm,
                    fuelPercent,
                    condition: reason || 'Recorded',
                    acknowledged: true,
                  })
                }
              }}
            >
              {dialog === 'amend' ? (
                <Input
                  label={t('contracts.form.unitAmount')}
                  value={extra}
                  onChange={(event) => setExtra(event.target.value)}
                  numeric="decimal"
                  required
                />
              ) : null}
              {dialog === 'cancel' ||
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
              {error && (dialog === 'handover' || dialog === 'return' || dialog === 'cancel' || dialog === 'amend') ? (
                <p className="text-danger text-sm" role="alert">
                  {tm(error)}
                </p>
              ) : null}
              {dialog === 'handover' || dialog === 'return' ? (
                <>
                  <Input
                    label={t('contracts.form.mileage')}
                    value={mileage}
                    onChange={(event) => {
                      setReadingsEdited(true)
                      setMileage(event.target.value)
                    }}
                    numeric="integer"
                    required
                  />
                  {dialog === 'handover' && lastHandoverMileage != null ? (
                    <p className="text-muted text-sm" dir="ltr">
                      {t('contracts.form.handoverMileageHint', { km: lastHandoverMileage })}
                    </p>
                  ) : null}
                  {dialog === 'return' && lastReturnMileage != null ? (
                    <p className="text-muted text-sm" dir="ltr">
                      {t('contracts.form.returnMileageHint', { km: lastReturnMileage })}
                    </p>
                  ) : null}
                  <Input
                    label={t('contracts.form.fuel')}
                    value={fuel}
                    onChange={(event) => {
                      setReadingsEdited(true)
                      setFuel(event.target.value)
                    }}
                    numeric="integer"
                    required
                  />
                  {dialog === 'handover' && lastHandoverFuel != null ? (
                    <p className="text-muted text-sm" dir="ltr">
                      {t('contracts.form.handoverFuelHint', { fuel: lastHandoverFuel })}
                    </p>
                  ) : null}
                  {dialog === 'return' && lastReturnFuel != null ? (
                    <p className="text-muted text-sm" dir="ltr">
                      {t('contracts.form.returnFuelHint', { fuel: lastReturnFuel })}
                    </p>
                  ) : null}
                </>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setReadingsEdited(false)
                    setDialog(null)
                  }}
                >
                  {t('common.close')}
                </Button>
                <Button type="submit" loading={state.isLoading}>
                  {t('common.save')}
                </Button>
              </div>
            </form>
          </Modal>

          <DeleteContractDialog
            open={deleteOpen}
            contractId={contract.id}
            contractNumber={contract.contractNumber}
            status={contract.status}
            onClose={() => setDeleteOpen(false)}
            onDeleted={() => navigate(appConfig.routes.contracts)}
          />

          <RestoreContractDialog
            open={restoreOpen}
            contractId={contract.id}
            contractNumber={contract.contractNumber}
            onClose={() => setRestoreOpen(false)}
          />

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
        )
      }}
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
