/** IANA timezone of this browser. Use only as a default when creating a new branch or legal entity. */
export function browserTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim()
    if (!zone) return 'UTC'
    Intl.DateTimeFormat('en-US', { timeZone: zone }).format(new Date())
    return zone
  } catch {
    return 'UTC'
  }
}
