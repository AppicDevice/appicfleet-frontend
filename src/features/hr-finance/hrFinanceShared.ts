export function asRows(data: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  return Array.isArray(data?.items) ? (data.items as Array<Record<string, unknown>>) : []
}

export function text(value: unknown): string {
  return value == null || value === '' ? '—' : String(value)
}

export function employeeOptions(
  employees: Array<{ id: string; employeeNumber: string; firstName: string; middleName?: string | null; lastName: string }>,
  selectLabel: string,
) {
  return [
    { value: '', label: selectLabel },
    ...employees.map((employee) => ({ value: employee.id, label: employeeName(employees, employee.id) })),
  ]
}

export function employeeName(
  employees: Array<{ id: string; employeeNumber: string; firstName: string; middleName?: string | null; lastName: string }>,
  employeeId: unknown,
): string {
  const match = employees.find((row) => row.id === employeeId)
  if (!match) return text(employeeId)
  const name = [match.firstName, match.middleName, match.lastName].filter(Boolean).join(' ')
  return `${match.employeeNumber} — ${name}`
}
