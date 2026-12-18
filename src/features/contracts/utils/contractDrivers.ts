/**
 * Hirer / primary / additional driver helpers for contract details.
 * Person master remains Customer; details hold editable snapshots + FKs.
 */

export type AdditionalDriverRow = {
  customerId: string
  name: string
  mobile: string
  dob: string
  nationality: string
  idType: string
  idNumber: string
  idExpiry: string
  licenseNumber: string
  licenseIssue: string
  licenseExpiry: string
  licenseCountry: string
  licensePlace: string
  licenseCategory: string
  fee: string
}

export function emptyAdditionalDriver(): AdditionalDriverRow {
  return {
    customerId: '',
    name: '',
    mobile: '',
    dob: '',
    nationality: '',
    idType: '',
    idNumber: '',
    idExpiry: '',
    licenseNumber: '',
    licenseIssue: '',
    licenseExpiry: '',
    licenseCountry: '',
    licensePlace: '',
    licenseCategory: '',
    fee: '',
  }
}

export function hydrateAdditionalDrivers(value: unknown): AdditionalDriverRow[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((row) => row && typeof row === 'object' && !Array.isArray(row))
    .map((row) => {
      const item = row as Record<string, unknown>
      const str = (key: string) =>
        typeof item[key] === 'string' || typeof item[key] === 'number' ? String(item[key]) : ''
      return {
        customerId: str('customerId'),
        name: str('name'),
        mobile: str('mobile'),
        dob: str('dob'),
        nationality: str('nationality'),
        idType: str('idType'),
        idNumber: str('idNumber'),
        idExpiry: str('idExpiry'),
        licenseNumber: str('licenseNumber'),
        licenseIssue: str('licenseIssue'),
        licenseExpiry: str('licenseExpiry'),
        licenseCountry: str('licenseCountry'),
        licensePlace: str('licensePlace'),
        licenseCategory: str('licenseCategory'),
        fee: str('fee'),
      }
    })
}

/** Build additionalDrivers from legacy single addDriver* fields when array is empty. */
export function legacyAdditionalDriversFromDetails(details: {
  addDriver?: boolean
  addDriverName?: string
  addDriverMobile?: string
  addDriverLicense?: string
  addDriverLicenseExpiry?: string
  additionalDriverCustomerId?: string
  additionalDrivers?: AdditionalDriverRow[]
}): AdditionalDriverRow[] {
  if (details.additionalDrivers?.length) return details.additionalDrivers
  if (!details.addDriver || !String(details.addDriverName ?? '').trim()) return []
  return [
    {
      ...emptyAdditionalDriver(),
      customerId: details.additionalDriverCustomerId ?? '',
      name: details.addDriverName ?? '',
      mobile: details.addDriverMobile ?? '',
      licenseNumber: details.addDriverLicense ?? '',
      licenseExpiry: details.addDriverLicenseExpiry ?? '',
    },
  ]
}

/** Keep legacy addDriver* in sync so older API/PDF paths keep working. */
export function syncLegacyAdditionalDriverFields<T extends Record<string, unknown>>(details: T): T {
  const rows = Array.isArray(details.additionalDrivers)
    ? (details.additionalDrivers as AdditionalDriverRow[])
    : []
  const first = rows[0]
  if (!first || !String(first.name ?? '').trim()) {
    return {
      ...details,
      addDriver: false,
      addDriverName: '',
      addDriverMobile: '',
      addDriverLicense: '',
      addDriverLicenseExpiry: '',
      additionalDriverCustomerId: '',
    }
  }
  return {
    ...details,
    addDriver: true,
    addDriverName: first.name,
    addDriverMobile: first.mobile,
    addDriverLicense: first.licenseNumber,
    addDriverLicenseExpiry: first.licenseExpiry,
    additionalDriverCustomerId: first.customerId || details.additionalDriverCustomerId || '',
  }
}

export function primaryDriverNameFromDetails(details: {
  hirerActingAsDriver?: boolean
  chauffeur?: boolean
  staffDriverName?: string
  custName?: string
  drvName?: string
}): string {
  if (details.chauffeur && String(details.staffDriverName ?? '').trim()) {
    return String(details.staffDriverName).trim()
  }
  if (details.hirerActingAsDriver !== false) {
    return String(details.custName ?? '').trim()
  }
  return String(details.drvName ?? '').trim()
}
