/** IANA timezone of this browser. Operational clocks in the UI use this zone. */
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
