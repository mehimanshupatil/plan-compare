// When plans are due and how fresh they are, worked out from when a circle was last fetched.
// Shared by the pipeline (which circles to fetch) and the site (what to tell visitors), so a missed
// fetch shows on the site even when nothing new is deployed.

/** Plans are fetched on these days of the month, at 06:00 IST (00:30 UTC). */
const SCHEDULE_DAYS = [1, 16]
const SCHEDULE_UTC = { hour: 0, minute: 30 }
/** A run takes a while, and the Mac's BSNL job runs later in the morning. */
const GRACE_MS = 6 * 60 * 60 * 1000
/** Data this long past a missed fetch is shown as unavailable rather than out of date. */
const UNAVAILABLE_MS = 7 * 24 * 60 * 60 * 1000

const at = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day, SCHEDULE_UTC.hour, SCHEDULE_UTC.minute))

/** The most recent scheduled fetch at or before `now`. */
export function lastScheduled(now: Date): Date {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const candidates = [
    ...SCHEDULE_DAYS.map((d) => at(y, m, d)),
    ...SCHEDULE_DAYS.map((d) => at(y, m - 1, d)),
  ]
  return candidates.filter((d) => d <= now).sort((a, b) => b.getTime() - a.getTime())[0]
}

/** The first scheduled fetch after `time`. */
function nextScheduled(time: Date): Date {
  const y = time.getUTCFullYear()
  const m = time.getUTCMonth()
  const candidates = [
    ...SCHEDULE_DAYS.map((d) => at(y, m, d)),
    ...SCHEDULE_DAYS.map((d) => at(y, m + 1, d)),
  ]
  return candidates.filter((d) => d > time).sort((a, b) => a.getTime() - b.getTime())[0]
}

/** Whether a circle needs fetching: never fetched, or not since the last scheduled fetch. */
export function isDue(fetchedAt: string | undefined, now: Date): boolean {
  return !fetchedAt || new Date(fetchedAt) < lastScheduled(now)
}

export type Freshness = 'fresh' | 'stale' | 'unavailable'

/**
 * Fresh until a scheduled fetch is missed; then "may be out of date"; and unavailable once it has
 * gone unfetched for a week after that.
 */
export function freshness(fetchedAt: string, now: Date): Freshness {
  const missed = nextScheduled(new Date(fetchedAt)).getTime()
  const t = now.getTime()
  if (t < missed + GRACE_MS) return 'fresh'
  if (t < missed + UNAVAILABLE_MS) return 'stale'
  return 'unavailable'
}
