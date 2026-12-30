import type { MessageKey } from '@/i18n'
import type { NormalizedApiError } from '@/lib/api/apiError'

/** Map API / Zod paths to contract form labels. */
const FIELD_LABEL_KEYS: Record<string, MessageKey> = {
  vehicleId: 'contracts.steps.vehicle',
  customerId: 'contracts.form.customer',
  organizationId: 'contracts.form.organization',
  startsAt: 'contracts.form.pickupDate',
  endsAt: 'contracts.form.returnDate',
  terms: 'contracts.form.terms',
  signerName: 'contracts.form.signer',
  notes: 'contracts.form.notes',
  driverName: 'contracts.form.driverName',
  firstName: 'customers.form.firstName',
  middleName: 'customers.form.middleName',
  lastName: 'customers.form.lastName',
  legalName: 'customers.form.legalName',
  displayName: 'customers.form.displayName',
  phone: 'contracts.form.mobile',
  email: 'contracts.form.email',
  nationality: 'contracts.form.nationality',
  dateOfBirth: 'contracts.form.dob',
  line1: 'contracts.form.address',
  city: 'customers.form.city',
  identityNumber: 'contracts.form.idNumber',
  identityIssuedOn: 'contracts.form.idIssue',
  identityIssuePlace: 'contracts.form.idPlace',
  identityExpiresOn: 'contracts.form.idExpiry',
  identityDocumentType: 'contracts.form.idSection',
  licenseNumber: 'contracts.form.licenseNumber',
  licenseIssuedOn: 'contracts.form.licenseIssue',
  licenseExpiresOn: 'contracts.form.licenseExpiry',
  vatNumber: 'contracts.form.vat',
  type: 'contracts.form.type',
  branchId: 'contracts.form.branch',
  custName: 'contracts.form.customerName',
  custMobile: 'contracts.form.mobile',
  custEmail: 'contracts.form.email',
  custNationality: 'contracts.form.nationality',
  custDob: 'contracts.form.dob',
  custAddress: 'contracts.form.address',
  custIdNumber: 'contracts.form.idNumber',
  custIdIssueDate: 'contracts.form.idIssue',
  custIdIssuePlace: 'contracts.form.idPlace',
  custIdExpiry: 'contracts.form.idExpiry',
  custLicenseNumber: 'contracts.form.licenseNumber',
  custLicenseIssue: 'contracts.form.licenseIssue',
  custLicenseExpiry: 'contracts.form.licenseExpiry',
  addDriverName: 'contracts.form.driverName',
  emirate: 'contracts.form.emirate',
  businessName: 'contracts.form.businessName',
  businessAddress: 'contracts.form.businessAddress',
  taxRegNumber: 'contracts.form.taxRegNumber',
  taxConfiguration: 'tax.settings.title',
  taxCode: 'tax.settings.title',
  taxRatePercent: 'tax.settings.title',
  tradeLicenseNumber: 'contracts.form.tradeLicenseNumber',
  tradeLicenseExpiry: 'contracts.form.tradeLicenseExpiry',
  request: 'contracts.form.required',
}

export type ContractFieldErrorItem = {
  path: string
  labelKey: MessageKey
  message: string
}

function labelKeyForPath(path: string): MessageKey {
  if (FIELD_LABEL_KEYS[path]) return FIELD_LABEL_KEYS[path]!
  const leaf = path.includes('.') ? path.slice(path.lastIndexOf('.') + 1) : path
  return FIELD_LABEL_KEYS[leaf] ?? ('contracts.form.required' as MessageKey)
}

/** Turn API `fieldErrors` into labeled rows for the contract alert. */
export function contractFieldErrorsFromApi(
  error: NormalizedApiError,
): ContractFieldErrorItem[] {
  if (!error.fieldErrors) return []
  return Object.entries(error.fieldErrors).map(([path, message]) => ({
    path,
    labelKey: labelKeyForPath(path),
    message,
  }))
}
