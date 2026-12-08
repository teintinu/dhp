/**
 * Peak/off-peak window math shared by the Host half of the peak-hours bundle.
 * The Client half carries its own copy because a browser module cannot import
 * a Host package; keep the two tables in step.
 *
 * DeepSeek bills peak rates at twice the off-peak price, 01:00-04:00 and
 * 06:00-10:00 UTC, Monday through Friday, excluding Chinese public holidays.
 */

const MINUTE = 60_000
const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Peak windows in UTC hours, `[start, end)`. */
export const PEAK_WINDOWS = [[1, 4], [6, 10]]

/**
 * Chinese public holidays that the pricing page exempts, as UTC dates. A
 * holiday covers its whole Beijing day; both peak windows fall between 09:00
 * and 18:00 Beijing, so UTC dates match the official calendar. 2026 schedule:
 * State Council notice of 2025-11-04.
 */
export const HOLIDAYS_UTC_2026 = [
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05',
  '2026-10-06', '2026-10-07',
]

const HOLIDAYS = new Set(HOLIDAYS_UTC_2026)

/** How far ahead the next peak is searched; covers a nine-day holiday plus a weekend. */
export const LOOKAHEAD_DAYS = 14

/** @param {number} time - epoch milliseconds. */
export function utcDayStart(time) {
  const date = new Date(time)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** @param {number} time - epoch milliseconds. */
export function utcDateKey(time) {
  const date = new Date(time)
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${date.getUTCFullYear()}-${month}-${day}`
}

/**
 * Peak intervals from one day back to {@link LOOKAHEAD_DAYS} ahead, so an
 * off-peak moment always finds the following peak.
 * @param {number} now - epoch milliseconds.
 * @returns {{ start: number, end: number }[]} ascending intervals.
 */
export function peakWindowsAround(now) {
  const midnight = utcDayStart(now)
  const windows = []
  for (let dayOffset = -1; dayOffset <= LOOKAHEAD_DAYS; dayOffset += 1) {
    const dayStart = midnight + dayOffset * DAY
    const weekday = new Date(dayStart).getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    if (HOLIDAYS.has(utcDateKey(dayStart))) continue
    for (const [from, to] of PEAK_WINDOWS) {
      windows.push({ start: dayStart + from * HOUR, end: dayStart + to * HOUR })
    }
  }
  return windows.sort((left, right) => left.start - right.start)
}

/**
 * Current rate period and the next change.
 * @param {number} now - epoch milliseconds.
 * @returns {{ peak: boolean, windowStart: number | null, windowEnd: number | null,
 *   nextStart: number | null, changeAt: number | null, minutesToChange: number | null }} window facts.
 */
export function derive(now) {
  const windows = peakWindowsAround(now)
  let current = null
  let next = null
  for (const window of windows) {
    if (now >= window.start && now < window.end) current = window
    else if (window.start > now && (next === null || window.start < next.start)) next = window
  }
  const changeAt = current ? current.end : next ? next.start : null
  return {
    peak: current !== null,
    windowStart: current ? current.start : null,
    windowEnd: current ? current.end : null,
    nextStart: current ? null : next ? next.start : null,
    changeAt,
    minutesToChange: changeAt === null ? null : Math.ceil((changeAt - now) / MINUTE),
  }
}
