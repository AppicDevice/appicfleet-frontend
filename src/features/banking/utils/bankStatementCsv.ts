export type BankStatementCsvLine = {
  lineDate: string
  description: string
  amount: string
  reference?: string
  counterparty?: string
  bankTransactionId?: string
}

function parseRecords(source: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]

    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (character === ',' && !quoted) {
      row.push(field.trim())
      field = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (quoted) throw new Error('Unclosed quoted CSV field.')
  row.push(field.trim())
  if (row.some((cell) => cell.length > 0)) rows.push(row)
  return rows
}

export function parseBankStatementCsv(source: string): BankStatementCsvLine[] {
  const records = parseRecords(source.replace(/^\uFEFF/, ''))
  const headers = records.shift()?.map((header) => header.trim().toLowerCase())
  if (!headers) throw new Error('CSV file is empty.')

  const dateIndex = headers.indexOf('date')
  const descriptionIndex = headers.indexOf('description')
  const amountIndex = headers.indexOf('amount')
  const referenceIndex = headers.indexOf('reference')
  const counterpartyIndex = headers.indexOf('counterparty')
  const bankTxnIndex = headers.indexOf('banktransactionid')
  if (dateIndex < 0 || descriptionIndex < 0 || amountIndex < 0) {
    throw new Error('CSV requires date, description, and amount columns.')
  }

  return records.map((record, index) => {
    const lineDate = record[dateIndex] ?? ''
    const description = record[descriptionIndex] ?? ''
    const amount = record[amountIndex] ?? ''
    const reference = referenceIndex < 0 ? undefined : record[referenceIndex]
    const counterparty = counterpartyIndex < 0 ? undefined : record[counterpartyIndex]
    const bankTransactionId = bankTxnIndex < 0 ? undefined : record[bankTxnIndex]

    if (!lineDate || Number.isNaN(Date.parse(lineDate))) {
      throw new Error(`CSV row ${index + 2} has an invalid date.`)
    }
    if (!description) throw new Error(`CSV row ${index + 2} has no description.`)
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(amount)) {
      throw new Error(`CSV row ${index + 2} has an invalid amount.`)
    }

    return {
      lineDate: new Date(lineDate).toISOString(),
      description,
      amount,
      reference: reference || undefined,
      counterparty: counterparty || undefined,
      bankTransactionId: bankTransactionId || undefined,
    }
  })
}
