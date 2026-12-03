export type ExpenseOcrType = 'parking' | 'vehicle_service' | 'fuel'

export type ExpenseOcrField = {
  key: string
  value: string
  confidence: number
}

export type ExpenseOcrApplyResult = {
  expenseType: ExpenseOcrType
  categoryName?: string
  receiptNumber?: string
  amount?: string
  currency?: string
  expenseDate?: string
  expiresOn?: string
  description?: string
  emirate?: string
  plateNumber?: string
  /** Extra plate strings for fleet match (green SMS `T20287`, series+digits). */
  plateMatchCandidates?: string[]
  zoneCode?: string
  vendorName?: string
  addVat?: boolean
  amountContainsVat?: boolean
  paymentType?: string
  paymentStatus?: string
}

function fieldMap(fields: ExpenseOcrField[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const field of fields) {
    if (!field.value?.trim()) continue
    const existing = map.get(field.key)
    if (!existing) map.set(field.key, field.value.trim())
  }
  return map
}

function asBool(value: string | undefined): boolean | undefined {
  if (value == null) return undefined
  if (/^(true|yes|1)$/i.test(value)) return true
  if (/^(false|no|0)$/i.test(value)) return false
  return undefined
}

/** Map OCR fields into expense form values (parking first). */
export function applyExpenseOcrFields(
  expenseType: ExpenseOcrType,
  fields: ExpenseOcrField[],
): ExpenseOcrApplyResult {
  const map = fieldMap(fields)
  const result: ExpenseOcrApplyResult = { expenseType }

  const categoryName = map.get('categoryName')
  if (categoryName) result.categoryName = categoryName
  else if (expenseType === 'parking') result.categoryName = 'Parking'
  else if (expenseType === 'vehicle_service') result.categoryName = 'Vehicle Service'
  else if (expenseType === 'fuel') result.categoryName = 'Fuel'

  const receiptNumber = map.get('receiptNumber')
  if (receiptNumber) result.receiptNumber = receiptNumber

  const amount = map.get('amount')
  if (amount) result.amount = amount

  const currency = map.get('currency')
  if (currency) result.currency = currency

  const expenseDate = map.get('expenseDate')
  if (expenseDate) result.expenseDate = expenseDate

  const expiresOn = map.get('expiresOn')
  if (expiresOn) result.expiresOn = expiresOn

  const description = map.get('description')
  if (description) result.description = description

  const emirate = map.get('emirate')
  if (emirate) result.emirate = emirate

  const plateNumber = map.get('plateNumber')
  const plateShort = map.get('plateShort')
  const plateSeries = map.get('plateSeries')
  const plateDigits = map.get('plateDigits')
  if (plateNumber) result.plateNumber = plateNumber
  else if (plateShort) result.plateNumber = plateShort
  else if (plateSeries && plateDigits) result.plateNumber = `${plateSeries} ${plateDigits}`

  const plateCandidates = [
    plateNumber,
    plateShort,
    plateSeries && plateDigits ? `${plateSeries} ${plateDigits}` : undefined,
    plateSeries && plateDigits ? `${plateSeries}${plateDigits}` : undefined,
    plateDigits,
  ].filter((value): value is string => Boolean(value?.trim()))
  if (plateCandidates.length) {
    result.plateMatchCandidates = [...new Set(plateCandidates)]
  }

  const zoneCode = map.get('zoneCode')
  if (zoneCode) result.zoneCode = zoneCode

  const vendorName = map.get('vendorName')
  if (vendorName) result.vendorName = vendorName

  const addVat = asBool(map.get('addVat'))
  if (addVat != null) result.addVat = addVat

  const amountContainsVat = asBool(map.get('amountContainsVat'))
  if (amountContainsVat != null) result.amountContainsVat = amountContainsVat

  const paymentType = map.get('paymentType')
  if (paymentType) result.paymentType = paymentType.toLowerCase()

  result.paymentStatus = 'paid'

  return result
}

function normalizePlate(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

function matchOnePlate(
  plateNumber: string,
  vehicles: ReadonlyArray<{ id: string; plateNumber?: string }>,
): string | undefined {
  const normalized = normalizePlate(plateNumber)
  if (!normalized) return undefined

  const exact = vehicles.find((item) => normalizePlate(item.plateNumber ?? '') === normalized)
  if (exact) return exact.id

  // `T20287` matches fleet `DXB T 20287` / `T-20287`.
  const suffixOrContains = vehicles.find((item) => {
    const vehiclePlate = normalizePlate(item.plateNumber ?? '')
    if (!vehiclePlate) return false
    return vehiclePlate.endsWith(normalized) || normalized.endsWith(vehiclePlate)
  })
  if (suffixOrContains) return suffixOrContains.id

  const seriesDigits = normalized.match(/([A-Z]{1,3})(\d{3,6})$/)
  if (seriesDigits) {
    const series = seriesDigits[1]
    const digits = seriesDigits[2]
    const bySeries = vehicles.find((item) => {
      const vehiclePlate = normalizePlate(item.plateNumber ?? '')
      return (
        vehiclePlate.includes(`${series}${digits}`) ||
        (vehiclePlate.includes(series) && vehiclePlate.endsWith(digits))
      )
    })
    if (bySeries) return bySeries.id
  }

  const digits = normalized.replace(/\D/g, '')
  if (digits.length < 3) return undefined
  const digitMatches = vehicles.filter((item) =>
    normalizePlate(item.plateNumber ?? '').includes(digits),
  )
  if (digitMatches.length === 1) return digitMatches[0].id
  return digitMatches.find((item) => normalizePlate(item.plateNumber ?? '').endsWith(digits))?.id
}

/** Best-effort plate match against fleet vehicles (supports `T20287` vs `DXB T 20287`). */
export function matchVehicleIdByPlate(
  plateNumber: string | undefined,
  vehicles: ReadonlyArray<{ id: string; plateNumber?: string }>,
  extraCandidates: string[] = [],
): string | undefined {
  const candidates = [plateNumber, ...extraCandidates].filter(
    (value): value is string => Boolean(value?.trim()),
  )
  for (const candidate of candidates) {
    const matched = matchOnePlate(candidate, vehicles)
    if (matched) return matched
  }
  return undefined
}
