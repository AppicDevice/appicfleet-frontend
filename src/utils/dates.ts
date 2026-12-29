/** Local calendar date as `YYYY-MM-DD` for `<input type="date" min=…>`. */
export function todayDateInput(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Local calendar date `days` ahead of today, as `YYYY-MM-DD`. */
export function dateInputAfter(days: number, now = new Date()): string {
  const next = new Date(now)
  next.setDate(next.getDate() + days)
  return todayDateInput(next)
}

/** True when `YYYY-MM-DD` is today or a future local calendar day. */
export function isTodayOrFutureDate(value: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return value >= todayDateInput(now)
}

function padTime(value: number): string {
  return String(value).padStart(2, '0')
}

/** Next whole hour, moving to tomorrow when that hour is already past midnight. */
export function upcomingPickupDefaults(now = new Date()): {
  pickupDate: string
  pickupTime: string
  returnDate: string
  returnTime: string
} {
  const pickup = new Date(now)
  pickup.setSeconds(0, 0)
  pickup.setMinutes(0, 0, 0)
  pickup.setHours(pickup.getHours() + 1)
  const pickupTime = `${padTime(pickup.getHours())}:${padTime(pickup.getMinutes())}`
  const returned = new Date(pickup)
  returned.setDate(returned.getDate() + 1)
  return {
    pickupDate: todayDateInput(pickup),
    pickupTime,
    returnDate: todayDateInput(returned),
    returnTime: pickupTime,
  }
}
