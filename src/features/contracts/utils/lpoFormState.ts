import type { MessageKey } from '@/i18n'
import { zonedLocalToUtc, partsInZone } from '@/features/bookings/utils/zonedTime'
import { money, periodUnits, toNumber, VAT_RATE, type RentalPeriod } from '@/features/contracts/utils/contractPricing'
import type { VehicleCreateBody } from '@/features/vehicles/schemas/vehicle.schema'

export const LPO_PAYMENT_TERMS = ['due_on_receipt', 'net_15', 'net_30', 'net_45', 'net_60'] as const
export const LPO_BILLING = ['daily', 'weekly', 'monthly'] as const
export const LPO_BODY_TYPES = ['suv', 'sedan', 'hatchback', 'coupe', 'van', 'pickup', 'bus', 'luxury'] as const
export const LPO_CLASSES = ['economy', 'compact', 'standard', 'full_size', 'premium', 'commercial', 'other'] as const
export const LPO_LINE_STATUSES = ['open', 'on_hold', 'closed', 'returned'] as const
export const LPO_AC = ['yes', 'no'] as const

export type LpoPaymentTerm = (typeof LPO_PAYMENT_TERMS)[number]
export type LpoBilling = (typeof LPO_BILLING)[number]

export type LpoVehicleLine = {
  key: string
  vehicleId: string
  mileage: string
  vehicleType: string
  category: string
  color: string
  chassisNumber: string
  vin: string
  dailyKmLimit: string
  year: string
  make: string
  ac: string
  model: string
  plate: string
  dailyRent: string
  weeklyRent: string
  monthlyRent: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  registrationExpiry: string
  insuranceExpiry: string
  status: string
  pickupLocation: string
  dropoffLocation: string
  addVat: boolean
  amountContainsVat: boolean
  amount: string
}

export type LpoFormState = {
  lpoNumber: string
  lpoDate: string
  validUntil: string
  paymentTerms: LpoPaymentTerm
  billingBasis: LpoBilling
  clientCompanyName: string
  clientTradeLicenseNumber: string
  clientTradeLicenseExpiry: string
  supplierCompanyName: string
  clientTrn: string
  clientAddress: string
  supplierTradeLicenseNumber: string
  supplierTradeLicenseExpiry: string
  supplierTrn: string
  supplierAddress: string
  supplierMobile: string
  supplierEmail: string
  costCenter: string
  notes: string
  emirate: string
  vehicles: LpoVehicleLine[]
}

export type LpoFleetFill = {
  id: string
  plateNumber: string
  make: string
  model: string
  year: number
  color?: string | null
  category: string
  mileageKm?: number
  vin?: string | null
  engineNumber?: string | null
  registrationExpiry?: string | null
  insuranceExpiry?: string | null
}

const MS_PER_DAY = 86_400_000

function lineKey() {
  return globalThis.crypto?.randomUUID?.() ?? `line-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function isoDate(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateOnly(value: string | null | undefined) {
  if (!value) return ''
  return value.slice(0, 10)
}

export function emptyVehicleLine(seed?: Partial<LpoVehicleLine>): LpoVehicleLine {
  return {
    vehicleId: '',
    mileage: '0',
    vehicleType: 'Sedan',
    category: '',
    color: '',
    chassisNumber: '',
    vin: '',
    dailyKmLimit: '350',
    year: '',
    make: '',
    ac: 'yes',
    model: '',
    plate: '',
    dailyRent: '',
    weeklyRent: '',
    monthlyRent: '',
    startDate: isoDate(0),
    startTime: '09:00',
    endDate: isoDate(30),
    endTime: '18:00',
    registrationExpiry: '',
    insuranceExpiry: '',
    status: 'open',
    pickupLocation: '',
    dropoffLocation: '',
    addVat: false,
    amountContainsVat: false,
    amount: '0',
    ...seed,
    key: seed?.key || lineKey(),
  }
}

export function emptyLpoForm(): LpoFormState {
  const today = isoDate(0)
  return {
    lpoNumber: '',
    lpoDate: today,
    validUntil: isoDate(30),
    paymentTerms: 'net_30',
    billingBasis: 'daily',
    clientCompanyName: '',
    clientTradeLicenseNumber: '',
    clientTradeLicenseExpiry: '',
    clientTrn: '',
    clientAddress: '',
    supplierCompanyName: '',
    supplierTradeLicenseNumber: '',
    supplierTradeLicenseExpiry: '',
    supplierTrn: '',
    supplierAddress: '',
    supplierMobile: '',
    supplierEmail: '',
    costCenter: '',
    notes: '',
    emirate: '',
    vehicles: [emptyVehicleLine()],
  }
}

/** Next vehicle keeps the schedule and rates, and clears the identity of the previous car. */
export function nextVehicleLine(previous: LpoVehicleLine | undefined): LpoVehicleLine {
  if (!previous) return emptyVehicleLine()
  return emptyVehicleLine({
    vehicleType: previous.vehicleType,
    category: previous.category,
    ac: previous.ac,
    dailyKmLimit: previous.dailyKmLimit,
    dailyRent: previous.dailyRent,
    weeklyRent: previous.weeklyRent,
    monthlyRent: previous.monthlyRent,
    addVat: previous.addVat,
    amountContainsVat: previous.amountContainsVat,
    startDate: previous.startDate,
    startTime: previous.startTime,
    endDate: previous.endDate,
    endTime: previous.endTime,
    status: previous.status,
    pickupLocation: previous.pickupLocation,
    dropoffLocation: previous.dropoffLocation,
  })
}

function textOf(value: unknown, fallback = '') {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

function flagOf(value: unknown) {
  return value === true
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function wallClock(iso: string | undefined, timeZone: string, fallbackDate: string, fallbackTime: string) {
  if (!iso) return { date: fallbackDate, time: fallbackTime }
  const parts = partsInZone(iso, timeZone)
  return {
    date: parts.date || fallbackDate,
    time: parts.time || fallbackTime,
  }
}

function lineFromUnknown(
  value: unknown,
  timeZone: string,
  fallbackStart: string,
  fallbackEnd: string,
): LpoVehicleLine {
  const row = asRecord(value) ?? {}
  const start = wallClock(textOf(row.startsAt) || undefined, timeZone, textOf(row.startDate, isoDate(0)), textOf(row.startTime, '09:00'))
  const end = wallClock(textOf(row.endsAt) || undefined, timeZone, textOf(row.endDate, isoDate(30)), textOf(row.endTime, '18:00'))
  const fallbackStartParts = wallClock(fallbackStart, timeZone, start.date, start.time)
  const fallbackEndParts = wallClock(fallbackEnd, timeZone, end.date, end.time)
  return emptyVehicleLine({
    key: textOf(row.key) || lineKey(),
    vehicleId: textOf(row.vehicleId),
    mileage: textOf(row.mileage, '0'),
    vehicleType: bodyTypeFrom(textOf(row.vehicleType, 'Sedan')),
    category: textOf(row.category),
    color: textOf(row.color),
    chassisNumber: textOf(row.chassisNumber),
    vin: textOf(row.vin),
    dailyKmLimit: textOf(row.dailyKmLimit, '350'),
    year: textOf(row.year),
    make: textOf(row.make),
    ac: textOf(row.ac, 'yes'),
    model: textOf(row.model),
    plate: textOf(row.plate),
    dailyRent: textOf(row.dailyRent),
    weeklyRent: textOf(row.weeklyRent),
    monthlyRent: textOf(row.monthlyRent),
    startDate: textOf(row.startDate) || (textOf(row.startsAt) ? start.date : fallbackStartParts.date),
    startTime: textOf(row.startTime) || (textOf(row.startsAt) ? start.time : fallbackStartParts.time),
    endDate: textOf(row.endDate) || (textOf(row.endsAt) ? end.date : fallbackEndParts.date),
    endTime: textOf(row.endTime) || (textOf(row.endsAt) ? end.time : fallbackEndParts.time),
    registrationExpiry: textOf(row.registrationExpiry),
    insuranceExpiry: textOf(row.insuranceExpiry),
    status: textOf(row.status, 'open'),
    pickupLocation: textOf(row.pickupLocation),
    dropoffLocation: textOf(row.dropoffLocation),
    addVat: flagOf(row.addVat),
    amountContainsVat: flagOf(row.amountContainsVat),
    amount: textOf(row.amount, '0'),
  })
}

export function hydrateLpo(
  details: Record<string, unknown> | undefined,
  startsAt: string | undefined,
  endsAt: string | undefined,
  timeZone: string,
  customerName?: string,
  notes?: string,
): LpoFormState {
  const blank = emptyLpoForm()
  const lpo = asRecord(details?.lpo)
  if (!lpo) {
    return {
      ...blank,
      clientCompanyName: customerName ?? '',
      notes: notes ?? '',
      emirate: textOf(details?.emirate),
      vehicles: [
        emptyVehicleLine({
          ...wallToLine(startsAt, endsAt, timeZone),
        }),
      ],
    }
  }
  const vehicles = Array.isArray(lpo.vehicles) ? lpo.vehicles : []
  const payment = textOf(lpo.paymentTerms, 'net_30')
  const basis = textOf(lpo.billingBasis, 'daily')
  return {
    lpoNumber: textOf(lpo.lpoNumber),
    lpoDate: textOf(lpo.lpoDate, blank.lpoDate),
    validUntil: textOf(lpo.validUntil, blank.validUntil),
    paymentTerms: (LPO_PAYMENT_TERMS as readonly string[]).includes(payment) ? (payment as LpoPaymentTerm) : 'net_30',
    billingBasis: (LPO_BILLING as readonly string[]).includes(basis) ? (basis as LpoBilling) : 'daily',
    clientCompanyName: textOf(lpo.clientCompanyName, customerName ?? ''),
    clientTradeLicenseNumber: textOf(lpo.clientTradeLicenseNumber),
    clientTradeLicenseExpiry: textOf(lpo.clientTradeLicenseExpiry),
    clientTrn: textOf(lpo.clientTrn, textOf(lpo.trn)),
    clientAddress: textOf(lpo.clientAddress, textOf(lpo.address)),
    supplierCompanyName: textOf(lpo.supplierCompanyName),
    supplierTradeLicenseNumber: textOf(lpo.supplierTradeLicenseNumber),
    supplierTradeLicenseExpiry: textOf(lpo.supplierTradeLicenseExpiry),
    supplierTrn: textOf(lpo.supplierTrn),
    supplierAddress: textOf(lpo.supplierAddress),
    supplierMobile: textOf(lpo.supplierMobile, textOf(lpo.mobile)),
    supplierEmail: textOf(lpo.supplierEmail, textOf(lpo.email)),
    costCenter: textOf(lpo.costCenter),
    notes: textOf(lpo.notes, notes ?? ''),
    emirate: textOf(lpo.emirate, textOf(details?.emirate)),
    vehicles: applyLegacyHeaderAmount(
      vehicles.length
        ? vehicles.map((row) => lineFromUnknown(row, timeZone, startsAt ?? '', endsAt ?? ''))
        : [emptyVehicleLine(wallToLine(startsAt, endsAt, timeZone))],
      vehicles,
      lpo,
    ),
  }
}

/** Older orders stored one amount on the header. Keep it on the first vehicle when a line has no amount of its own. */
function applyLegacyHeaderAmount(lines: LpoVehicleLine[], raw: unknown[], header: Record<string, unknown>) {
  return lines.map((line, index) => {
    const source = asRecord(raw[index])
    if (source && 'amount' in source) return line
    if (index !== 0 || !textOf(header.amount)) return line
    return {
      ...line,
      amount: textOf(header.amount, '0'),
      addVat: flagOf(header.addVat),
      amountContainsVat: flagOf(header.amountContainsVat),
    }
  })
}

function wallToLine(startsAt: string | undefined, endsAt: string | undefined, timeZone: string): Partial<LpoVehicleLine> {
  const start = wallClock(startsAt, timeZone, isoDate(0), '09:00')
  const end = wallClock(endsAt, timeZone, isoDate(30), '18:00')
  return {
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
  }
}

/** Map a stored vehicle category into a Type catalog label. */
export function bodyTypeFrom(category: string) {
  const raw = category.trim()
  if (!raw) return 'Sedan'
  const value = raw.toLowerCase()
  if (value === 'saloon') return 'Saloon'
  if (value === 'sedan') return 'Sedan'
  if (value === 'suv') return 'SUV'
  if (value === 'hatchback') return 'Hatchback'
  if (value === 'coupe') return 'Coupe'
  if (value === 'van') return 'Van'
  if (value === 'pickup' || value === 'truck') return 'Pickup'
  if (value === 'bus') return 'Bus'
  if (value === 'luxury') return 'Luxury'
  return raw
}

export function fillFromFleet(line: LpoVehicleLine, vehicle: LpoFleetFill): LpoVehicleLine {
  const category = vehicle.category.trim().toLowerCase()
  return {
    ...line,
    vehicleId: vehicle.id,
    plate: vehicle.plateNumber,
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color?.trim() || line.color,
    mileage: String(vehicle.mileageKm ?? 0),
    vehicleType: bodyTypeFrom(vehicle.category),
    category: (LPO_CLASSES as readonly string[]).includes(category) ? category : line.category,
    vin: vehicle.vin?.trim() || line.vin,
    chassisNumber: vehicle.engineNumber?.trim() || line.chassisNumber,
    registrationExpiry: dateOnly(vehicle.registrationExpiry) || line.registrationExpiry,
    insuranceExpiry: dateOnly(vehicle.insuranceExpiry) || line.insuranceExpiry,
  }
}

export function lpoAmounts(amount: string, addVat: boolean, containsVat: boolean) {
  const value = Math.max(0, toNumber(amount))
  if (!addVat) return { net: value, vat: 0, total: value }
  if (containsVat) {
    const vat = value * (5 / 105)
    return { net: value - vat, vat, total: value }
  }
  const vat = value * VAT_RATE
  return { net: value, vat, total: value + vat }
}

export function lineWindow(line: LpoVehicleLine, timeZone: string) {
  const start = zonedLocalToUtc(line.startDate, line.startTime, timeZone)
  const end = zonedLocalToUtc(line.endDate, line.endTime, timeZone)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  return { start, end }
}

export function lineRent(line: LpoVehicleLine, basis: RentalPeriod, timeZone: string) {
  const window = lineWindow(line, timeZone)
  if (!window || window.end.getTime() <= window.start.getTime()) return 0
  const days = Math.max(1, Math.ceil((window.end.getTime() - window.start.getTime()) / MS_PER_DAY))
  const units = periodUnits(days, basis)
  const rate =
    basis === 'weekly'
      ? toNumber(line.weeklyRent)
      : basis === 'monthly'
        ? toNumber(line.monthlyRent)
        : toNumber(line.dailyRent)
  return rate * units
}

export function totalRent(lines: readonly LpoVehicleLine[], basis: RentalPeriod, timeZone: string) {
  return lines.reduce((sum, line) => sum + lineRent(line, basis, timeZone), 0)
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PLATE = /^[A-Za-z0-9][A-Za-z0-9 /\-]*$/
const VIN = /^[A-Za-z0-9]{5,32}$/

function phoneOk(value: string) {
  if (!/^\+?[0-9 ()\-.]{6,30}$/.test(value)) return false
  return value.replace(/\D/g, '').length >= 6
}

/** Fleet pick has an id. Manual entry has no id and will be created as borrowed on save. */
export function isManualVehicleLine(line: LpoVehicleLine) {
  return !line.vehicleId.trim()
}

export function isManualVehicleComplete(line: LpoVehicleLine) {
  return Boolean(
    line.plate.trim() &&
      line.make.trim() &&
      line.model.trim() &&
      /^(19|20)\d{2}$/.test(line.year.trim()),
  )
}

export function toBorrowedVehicleCreateBody(
  line: LpoVehicleLine,
  form: LpoFormState,
  branchId: string,
  organizationId?: string,
): VehicleCreateBody {
  const vin = line.vin.trim()
  const color = line.color.trim()
  const chassis = line.chassisNumber.trim()
  const mileage = line.mileage.trim()
  // Preserve display casing so new Mulkiya types (e.g. Saloon) upsert into the type catalog.
  const category = line.category.trim() || line.vehicleType.trim() || 'Sedan'
  const compliance: NonNullable<VehicleCreateBody['compliance']> = {
    ...(line.registrationExpiry ? { registrationExpiresOn: line.registrationExpiry } : {}),
    ...(line.insuranceExpiry ? { insuranceExpiresOn: line.insuranceExpiry } : {}),
  }
  return {
    ...(organizationId ? { organizationId } : {}),
    branchId,
    plateNumber: line.plate.trim(),
    ...(vin ? { vin } : {}),
    make: line.make.trim(),
    model: line.model.trim(),
    year: Number(line.year.trim()),
    ...(color ? { color } : {}),
    category,
    transmission: 'automatic',
    fuelType: 'petrol',
    seatingCapacity: 5,
    ...(chassis ? { engineNumber: chassis } : {}),
    ...(mileage !== '' ? { mileageKm: Number(mileage) || 0 } : {}),
    featureOnWebsite: false,
    notes: form.lpoNumber.trim()
      ? `Created from LPO ${form.lpoNumber.trim()}`
      : 'Created from LPO contract',
    ownershipType: 'borrowed',
    ownership: {
      lenderName: form.supplierCompanyName.trim(),
      ...(line.endDate ? { expectedReturnOn: line.endDate } : {}),
    },
    ...(Object.keys(compliance).length > 0 ? { compliance } : {}),
  }
}

export function validateLpo(
  form: LpoFormState,
  timeZone: string,
  options: {
    requireAssignableVehicle: boolean
    requireOrganization: boolean
    organizationId: string
    canCreateBorrowedVehicle: boolean
  },
): MessageKey | null {
  if (options.requireOrganization && !options.organizationId) return 'contracts.lpo.errors.organization'
  if (!form.lpoNumber.trim()) return 'contracts.lpo.errors.lpoNumber'
  if (!form.clientCompanyName.trim()) return 'contracts.lpo.errors.client'
  if (!form.supplierCompanyName.trim()) return 'contracts.lpo.errors.supplier'
  if (form.supplierEmail.trim() && !EMAIL.test(form.supplierEmail.trim())) return 'contracts.lpo.errors.email'
  if (form.supplierMobile.trim() && !phoneOk(form.supplierMobile.trim())) return 'contracts.lpo.errors.phone'
  if (!form.vehicles.length) return 'contracts.lpo.errors.plate'
  const linked = form.vehicles.map((line) => line.vehicleId).filter(Boolean)
  if (new Set(linked).size !== linked.length) return 'contracts.lpo.errors.duplicate'
  const manuals = form.vehicles.filter(isManualVehicleLine)
  if (manuals.some((line) => !isManualVehicleComplete(line))) return 'contracts.lpo.errors.manualVehicle'
  if (manuals.length > 0 && !options.canCreateBorrowedVehicle) return 'contracts.lpo.errors.vehicleCreatePermission'
  const plates = form.vehicles.map((line) => line.plate.trim().toLowerCase()).filter(Boolean)
  if (new Set(plates).size !== plates.length) return 'contracts.lpo.errors.duplicatePlate'
  const ready =
    linked.length > 0 || manuals.some(isManualVehicleComplete)
  if (options.requireAssignableVehicle && !ready) return 'contracts.lpo.errors.vehicleLink'
  for (const line of form.vehicles) {
    if (toNumber(line.amount) < 0) return 'contracts.lpo.errors.amount'
    if (!line.vehicleId && !line.plate.trim()) return 'contracts.lpo.errors.plate'
    if (line.plate.trim() && !PLATE.test(line.plate.trim())) return 'contracts.lpo.errors.plateFormat'
    if (line.vin.trim() && !VIN.test(line.vin.trim())) return 'contracts.lpo.errors.vinFormat'
    if (line.year.trim() && !/^(19|20)\d{2}$/.test(line.year.trim())) return 'contracts.lpo.errors.year'
    if (isManualVehicleLine(line) && !isManualVehicleComplete(line)) return 'contracts.lpo.errors.manualVehicle'
    const window = lineWindow(line, timeZone)
    if (!window || window.end.getTime() <= window.start.getTime()) return 'contracts.lpo.errors.dates'
  }
  return null
}

export function primaryVehicleId(lines: readonly LpoVehicleLine[]) {
  return lines.find((line) => line.vehicleId)?.vehicleId
}

export function orderTotals(lines: readonly LpoVehicleLine[]) {
  return lines.reduce(
    (sum, line) => {
      const priced = lpoAmounts(line.amount, line.addVat, line.amountContainsVat)
      return { net: sum.net + priced.net, vat: sum.vat + priced.vat, total: sum.total + priced.total }
    },
    { net: 0, vat: 0, total: 0 },
  )
}

export function lpoDetails(form: LpoFormState, timeZone: string): Record<string, unknown> {
  const totals = orderTotals(form.vehicles)
  const vehicles = form.vehicles.map((line) => {
    const window = lineWindow(line, timeZone)
    const priced = lpoAmounts(line.amount, line.addVat, line.amountContainsVat)
    return {
      ...line,
      amount: money(toNumber(line.amount)),
      netAmount: money(priced.net),
      vatAmount: money(priced.vat),
      amountWithVat: money(priced.total),
      startsAt: window?.start.toISOString(),
      endsAt: window?.end.toISOString(),
    }
  })
  return {
    currency: 'AED',
    grandTotal: money(totals.total),
    emirate: form.emirate.trim(),
    lpo: {
      emirate: form.emirate.trim(),
      lpoNumber: form.lpoNumber.trim(),
      lpoDate: form.lpoDate,
      validUntil: form.validUntil,
      paymentTerms: form.paymentTerms,
      billingBasis: form.billingBasis,
      clientCompanyName: form.clientCompanyName.trim(),
      clientTradeLicenseNumber: form.clientTradeLicenseNumber.trim(),
      clientTradeLicenseExpiry: form.clientTradeLicenseExpiry,
      clientTrn: form.clientTrn.trim(),
      clientAddress: form.clientAddress.trim(),
      supplierCompanyName: form.supplierCompanyName.trim(),
      supplierTradeLicenseNumber: form.supplierTradeLicenseNumber.trim(),
      supplierTradeLicenseExpiry: form.supplierTradeLicenseExpiry,
      supplierTrn: form.supplierTrn.trim(),
      supplierAddress: form.supplierAddress.trim(),
      supplierMobile: form.supplierMobile.trim(),
      supplierEmail: form.supplierEmail.trim(),
      netAmount: money(totals.net),
      vatAmount: money(totals.vat),
      amountWithVat: money(totals.total),
      costCenter: form.costCenter.trim(),
      notes: form.notes.trim(),
      vehicles,
    },
  }
}

export function readLpo(details: Record<string, unknown> | undefined) {
  const lpo = asRecord(details?.lpo)
  if (!lpo) return null
  return {
    lpoNumber: textOf(lpo.lpoNumber),
    lpoDate: textOf(lpo.lpoDate),
    validUntil: textOf(lpo.validUntil),
    paymentTerms: textOf(lpo.paymentTerms),
    billingBasis: textOf(lpo.billingBasis),
    clientCompanyName: textOf(lpo.clientCompanyName),
    clientTradeLicenseNumber: textOf(lpo.clientTradeLicenseNumber),
    clientTradeLicenseExpiry: textOf(lpo.clientTradeLicenseExpiry),
    clientTrn: textOf(lpo.clientTrn, textOf(lpo.trn)),
    clientAddress: textOf(lpo.clientAddress, textOf(lpo.address)),
    supplierCompanyName: textOf(lpo.supplierCompanyName),
    supplierTradeLicenseNumber: textOf(lpo.supplierTradeLicenseNumber),
    supplierTradeLicenseExpiry: textOf(lpo.supplierTradeLicenseExpiry),
    supplierTrn: textOf(lpo.supplierTrn),
    supplierAddress: textOf(lpo.supplierAddress),
    supplierMobile: textOf(lpo.supplierMobile, textOf(lpo.mobile)),
    supplierEmail: textOf(lpo.supplierEmail, textOf(lpo.email)),
    amountWithVat: textOf(lpo.amountWithVat),
    netAmount: textOf(lpo.netAmount),
    vatAmount: textOf(lpo.vatAmount),
    costCenter: textOf(lpo.costCenter),
    notes: textOf(lpo.notes),
    emirate: textOf(lpo.emirate, textOf(details?.emirate)),
    vehicles: Array.isArray(lpo.vehicles)
      ? lpo.vehicles.map((row) => lineFromUnknown(row, 'UTC', '', ''))
      : [],
  }
}
