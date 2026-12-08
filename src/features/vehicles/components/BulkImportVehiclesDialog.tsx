import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useBulkImportVehiclesMutation } from '@/features/vehicles/api/vehiclesApi'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { isRecord } from '@/lib/utils/typeGuards'

type ImportResult = {
  total?: number
  created?: number
  skipped?: number
  failed?: number
  items?: Array<{ plateNumber?: string; status?: string; message?: string }>
}

function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length < 2) return []
  const headers = splitCsvLine(lines[0]).map((header) => header.trim())
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line)
    const row: Record<string, unknown> = {}
    headers.forEach((header, index) => {
      if (!header) return
      row[header] = (cells[index] ?? '').trim()
    })
    return row
  })
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (char === ',' && !inQuotes) {
      cells.push(current)
      current = ''
      continue
    }
    current += char
  }
  cells.push(current)
  return cells
}

export function BulkImportVehiclesDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t, tm } = useTranslation()
  const organizationScope = useOrganizationScope()
  const branches = useBranchOptions({
    organizationId: organizationScope.organizationId,
    enabled: !organizationScope.needsOrganization,
  })
  const [importVehicles, importState] = useBulkImportVehiclesMutation()
  const [branchId, setBranchId] = useState('')
  const [csvText, setCsvText] = useState(
    'plateNumber,make,model,year,category,vin,branchId\nABC 12345,Toyota,Camry,2024,Sedan,,',
  )
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setResult(null)
    const rows = parseCsv(csvText).map((row) => ({
      ...row,
      branchId: String(row.branchId || branchId || ''),
      organizationId: organizationScope.organizationId,
    }))
    if (rows.length === 0) {
      setError(t('vehicles.import.emptyRows'))
      return
    }
    try {
      const response = await importVehicles({ rows }).unwrap()
      setResult(isRecord(response) ? (response as ImportResult) : {})
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <Modal
      open={open}
      size="wide"
      title={t('vehicles.import.title')}
      description={t('vehicles.import.description')}
      onClose={onClose}
    >
      <form className="grid gap-4" onSubmit={onSubmit}>
        {error ? <Alert tone="danger">{tm(error)}</Alert> : null}
        {result ? (
          <Alert tone="success">
            {t('vehicles.import.result', {
              total: String(result.total ?? 0),
              created: String(result.created ?? 0),
              skipped: String(result.skipped ?? 0),
              failed: String(result.failed ?? 0),
            })}
          </Alert>
        ) : null}
        <Select
          label={t('vehicles.import.defaultBranch')}
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          options={[
            { value: '', label: t('vehicles.form.selectBranch') },
            ...branches.items.map((branch) => ({ value: branch.id, label: branch.name })),
          ]}
        />
        <Textarea
          label={t('vehicles.import.csv')}
          value={csvText}
          onChange={(event) => setCsvText(event.target.value)}
          hint={t('vehicles.import.csvHint')}
          required
        />
        {result?.items?.length ? (
          <ul className="border-line max-h-48 overflow-auto rounded-xl border p-3 text-sm">
            {result.items.map((item, index) => (
              <li key={`${item.plateNumber ?? 'row'}-${index}`} className="text-ink py-1">
                <span dir="ltr">{item.plateNumber || '—'}</span>: {item.status}
                {item.message ? ` — ${item.message}` : ''}
              </li>
            ))}
          </ul>
        ) : null}
        <ModalActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button type="submit" disabled={importState.isLoading}>
            {t('vehicles.import.submit')}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
