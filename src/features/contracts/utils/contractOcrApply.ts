import type { CustomerFormValues } from '@/features/customers/schemas/customer.schema'
import type { ContractDetails } from '@/features/contracts/utils/contractFormState'

export type ContractOcrField = {
  key: string
  value: string
  confidence: number
}

export type ContractOcrKind = 'identity' | 'license'

function fieldMap(fields: readonly ContractOcrField[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const field of fields) {
    if (field.value.trim()) map[field.key] = field.value.trim()
  }
  return map
}

function splitFullName(fullName: string): Pick<CustomerFormValues, 'firstName' | 'middleName' | 'lastName'> {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: '', middleName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0] ?? '', middleName: '', lastName: parts[0] ?? '' }
  if (parts.length === 2) {
    return { firstName: parts[0] ?? '', middleName: '', lastName: parts[1] ?? '' }
  }
  return {
    firstName: parts[0] ?? '',
    middleName: parts.slice(1, -1).join(' '),
    lastName: parts[parts.length - 1] ?? '',
  }
}

/**
 * Maps OCR fields into contract `details` + optional `newCustomer` values for B2C forms.
 */
export function applyContractOcrFields(input: {
  kind: ContractOcrKind
  detectedType?: string
  fields: readonly ContractOcrField[]
  details: ContractDetails
  newCustomer: CustomerFormValues
  /** When an existing customer is selected, only attach images — skip profile autofill. */
  fillProfile: boolean
}): { details: ContractDetails; newCustomer: CustomerFormValues } {
  const values = fieldMap(input.fields)
  const nextDetails = { ...input.details }
  let nextCustomer = { ...input.newCustomer }

  if (input.kind === 'identity') {
    if (values.documentNumber) nextDetails.custIdNumber = values.documentNumber
    if (values.issueDate) nextDetails.custIdIssueDate = values.issueDate
    if (values.issuePlace) nextDetails.custIdIssuePlace = values.issuePlace
    if (values.expiryDate) nextDetails.custIdExpiry = values.expiryDate
    if (values.nationality) nextDetails.custNationality = values.nationality
    if (values.dateOfBirth) nextDetails.custDob = values.dateOfBirth
    if (values.fullName) nextDetails.custName = values.fullName

    if (input.fillProfile) {
      if (values.fullName) {
        const names = splitFullName(values.fullName)
        nextCustomer = {
          ...nextCustomer,
          ...names,
          displayName: values.fullName,
        }
      }
      if (values.documentNumber) nextCustomer.identityNumber = values.documentNumber
      if (values.issueDate) nextCustomer.identityIssuedOn = values.issueDate
      if (values.issuePlace) nextCustomer.identityIssuePlace = values.issuePlace
      if (values.expiryDate) nextCustomer.identityExpiresOn = values.expiryDate
      if (values.nationality) nextCustomer.nationality = values.nationality
      if (values.dateOfBirth) nextCustomer.dateOfBirth = values.dateOfBirth
      if (input.detectedType === 'passport' || input.detectedType === 'emirates_id') {
        nextCustomer.identityDocumentType = input.detectedType
      }
    }
  }

  if (input.kind === 'license') {
    if (values.documentNumber) nextDetails.custLicenseNumber = values.documentNumber
    if (values.issueDate) nextDetails.custLicenseIssue = values.issueDate
    if (values.expiryDate) nextDetails.custLicenseExpiry = values.expiryDate
    // Licence front carries personal fields — prefer OCR values from this scan.
    if (values.fullName) nextDetails.custName = values.fullName
    if (values.nationality) nextDetails.custNationality = values.nationality
    if (values.dateOfBirth) nextDetails.custDob = values.dateOfBirth
    if (values.issuePlace) nextDetails.custIdIssuePlace = values.issuePlace

    if (input.fillProfile) {
      if (values.documentNumber) nextCustomer.licenseNumber = values.documentNumber
      if (values.issueDate) nextCustomer.licenseIssuedOn = values.issueDate
      if (values.expiryDate) nextCustomer.licenseExpiresOn = values.expiryDate
      if (values.fullName) {
        const names = splitFullName(values.fullName)
        nextCustomer = {
          ...nextCustomer,
          ...names,
          displayName: values.fullName,
        }
      }
      if (values.nationality) nextCustomer.nationality = values.nationality
      if (values.dateOfBirth) nextCustomer.dateOfBirth = values.dateOfBirth
      if (values.issuePlace) nextCustomer.identityIssuePlace = values.issuePlace
    }
  }

  return { details: nextDetails, newCustomer: nextCustomer }
}
