import { z } from 'zod'

export const employeeSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string(),
  employeeNumber: z.string(),
  employeeCategory: z.string(),
  firstName: z.string(),
  middleName: z.string().nullable().optional(),
  lastName: z.string(),
  preferredName: z.string().nullable().optional(),
  dateOfBirth: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  nationality: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  personalEmail: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  workEmail: z.string().nullable().optional(),
  personalPhone: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  workPhone: z.string().nullable().optional(),
  address: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  drivingLicenseNumber: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  emiratesId: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  emiratesExpiryDate: z
    .union([z.string(), z.literal('[REDACTED]')])
    .nullable()
    .optional(),
  placeOfIssue: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  dateOfIssue: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  dateOfExpiry: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  bankName: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  accountName: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  iban: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  wpsPersonId: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  labourCardNumber: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  labourCardExpiryDate: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  passportNumber: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  passportExpiryDate: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  visaNumber: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  visaExpiryDate: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  drivingLicenseExpiryDate: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  costCenter: z.string().nullable().optional(),
  employmentContractNumber: z.string().nullable().optional(),
  contractExpiryDate: z.string().nullable().optional(),
  paymentFrequency: z.string().nullable().optional(),
  basicSalary: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  allowanceAmount: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  compensationStructureId: z.string().nullable().optional(),
  compensationEffectiveDate: z.string().nullable().optional(),
  workScheduleId: z.string().nullable().optional(),
  shiftDefinitionId: z.string().nullable().optional(),
  leavePolicyId: z.string().nullable().optional(),
  holidayCalendarKey: z.string().nullable().optional(),
  commissionPlanId: z.string().nullable().optional(),
  status: z.string(),
  employmentType: z.string(),
  jobTitle: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  positionId: z.string().nullable().optional(),
  managerEmployeeId: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  moduleAccess: z.array(z.string()).optional().default([]),
  hireDate: z.string().nullable().optional(),
  probationStartsAt: z.string().nullable().optional(),
  probationEndsAt: z.string().nullable().optional(),
  employmentStartsAt: z.string().nullable().optional(),
  employmentEndsAt: z.string().nullable().optional(),
  notes: z.union([z.string(), z.literal('[REDACTED]')]).nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Employee = z.infer<typeof employeeSchema>

export const departmentSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  branchId: z.string().nullable().optional(),
  name: z.string(),
  code: z.string(),
  description: z.string().nullable().optional(),
  managerEmployeeId: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Department = z.infer<typeof departmentSchema>

export const positionSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  legalEntityId: z.string(),
  departmentId: z.string().nullable().optional(),
  name: z.string(),
  code: z.string(),
  description: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Position = z.infer<typeof positionSchema>

export const hrDocumentSchema = z.object({
  id: z.string(),
  organizationId: z.string().optional(),
  employeeId: z.string(),
  documentType: z.string(),
  documentNumber: z.string().nullable().optional(),
  issuedOn: z.string().nullable().optional(),
  expiresOn: z.string().nullable().optional(),
  status: z.string(),
  originalFilename: z.string(),
  mimeType: z.string(),
  byteSize: z.number(),
  createdAt: z.string(),
})

export type HrDocument = z.infer<typeof hrDocumentSchema>

export const employeeStatsSchema = z.object({
  total: z.number(),
  active: z.number(),
  drivers: z.number(),
  staff: z.number(),
  admins: z.number().optional(),
})

export type EmployeeStats = z.infer<typeof employeeStatsSchema>

export const historyItemSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  kind: z.string(),
  previousValue: z.unknown().nullable().optional(),
  newValue: z.unknown().nullable().optional(),
  effectiveAt: z.string(),
  reason: z.string().nullable().optional(),
  changedBy: z.string(),
  createdAt: z.string(),
})

export const salaryRevisionSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  previousSalary: z.string().nullable().optional(),
  newSalary: z.string(),
  previousAllowance: z.string().nullable().optional(),
  newAllowance: z.string().nullable().optional(),
  effectiveAt: z.string(),
  reason: z.string(),
  approvedBy: z.string(),
  approvedAt: z.string(),
  changedBy: z.string(),
  createdAt: z.string(),
})

export const documentAccessSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  documentId: z.string(),
  action: z.string(),
  accessedBy: z.string(),
  createdAt: z.string(),
})

export const disciplinarySchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  incidentOn: z.string(),
  category: z.string(),
  summary: z.string(),
  actionTaken: z.string().nullable().optional(),
  createdBy: z.string(),
  createdAt: z.string(),
})

export type EmployeeDocumentUpload = {
  documentType: 'SIGNATURE' | 'DRIVING_LICENSE' | 'PASSPORT'
  filename: string
  mimeType: string
  contentBase64: string
  documentNumber?: string
  issuedOn?: string
  expiresOn?: string
  issuingAuthority?: string
}
