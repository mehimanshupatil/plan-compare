// How a plan's facts read on screen: short, the same shape for every operator, "—" when absent.
import type { Plan } from './plan.ts'

/** Formatting needs what a plan gives, not where it's sold. */
type Facts = Omit<Plan, 'circles'>

export const NONE = '—'

export const price = (rupees: number) => `₹${rupees.toLocaleString('en-IN')}`

const gb = (n: number) => (n < 1 ? `${Math.round(n * 1024)} MB` : `${n} GB`)

/** "28 days", "Calendar month"; add-ons that ride on the active plan say so. */
export function validity(p: Facts): string {
  if (p.validityDays)
    return /calendar month/i.test(p.validityText) ? 'Calendar month' : `${p.validityDays} days`
  // No day count: keep the operator's wording ("1 Hour", "Active Plan") when there is one
  if (p.validityText) return p.validityText
  return p.kind === 'addon' ? 'Active plan' : NONE
}

/** "1.5 GB/day", "25 GB total", "Unlimited". */
export function data(p: Facts): string {
  if (p.unlimitedData) return 'Unlimited'
  if (p.dataPerDayGB) return `${gb(p.dataPerDayGB)}/day`
  if (p.totalDataGB) return `${gb(p.totalDataGB)} total`
  return NONE
}

/** "Unlimited", "100 mins". */
export function calls(p: Facts): string {
  if (!p.calls) return NONE
  return /^unlimited/i.test(p.calls) ? 'Unlimited' : p.calls.replace(/\bmins?\b/i, 'mins')
}

/** "100/day", "300 total". Operators write SMS limits many ways ("100 SMS/Day", "1000", "50 SMS"). */
export function sms(p: Facts): string {
  if (!p.sms) return NONE
  const n = p.sms.match(/\d[\d,]*/)?.[0]?.replace(/,/g, '')
  if (!n) return p.sms
  const count = Number(n).toLocaleString('en-IN')
  return /\/\s*day|per day/i.test(p.sms) ? `${count}/day` : `${count} total`
}

/** Extras worth a tag: unlimited 5G (when data isn't already unlimited) and bundled apps. */
export function extras(p: Facts): string[] {
  return [...(p.unlimited5G && !p.unlimitedData ? ['Unlimited 5G'] : []), ...p.benefits]
}

/** "₹10.68" or "₹12.5": cost per day or per GB, with enough decimals to tell plans apart. */
export const rate = (rupees: number | null) =>
  rupees == null
    ? NONE
    : `₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: rupees < 10 ? 2 : 1 })}`
