// How people narrow and order plans. Pure functions over Plan, so the list, the Best picks grid
// and the URL all agree on what "1 month" or "2 GB/day" means.
import type { Operator, Plan } from './plan.ts'

/** Rupees per day of validity; null when a pack has no validity of its own. */
export const costPerDay = (p: Omit<Plan, 'circles'>) =>
  p.validityDays ? p.price / p.validityDays : null

/** Rupees per GB over the whole validity; null when data is unlimited or absent. */
export const costPerGB = (p: Omit<Plan, 'circles'>) =>
  !p.unlimitedData && p.totalDataGB ? p.price / p.totalDataGB : null

type Bucket<K extends string> = { key: K; label: string; hint: string; test: (p: Plan) => boolean }

const days =
  (min: number, max = Number.POSITIVE_INFINITY) =>
  (p: Plan) =>
    p.validityDays != null && p.validityDays >= min && p.validityDays <= max

/** Validity bands. Operators sell 28, 30 and calendar-month plans as "a month", and so on. */
export const VALIDITY = [
  { key: 'short', label: 'Under 4 weeks', hint: '1–27 days', test: days(1, 27) },
  { key: '1m', label: '1 month', hint: '28–31 days', test: days(28, 31) },
  { key: '2m', label: '2 months', hint: '32–69 days', test: days(32, 69) },
  { key: '3m', label: '3 months', hint: '70–99 days', test: days(70, 99) },
  { key: 'long', label: '4–11 months', hint: '100–299 days', test: days(100, 299) },
  { key: '1y', label: '1 year+', hint: '300+ days', test: days(300) },
] as const satisfies Bucket<string>[]
export type ValidityKey = (typeof VALIDITY)[number]['key']

const perDay =
  (min: number, max = Number.POSITIVE_INFINITY) =>
  (p: Plan) =>
    !p.unlimitedData && p.dataPerDayGB != null && p.dataPerDayGB >= min && p.dataPerDayGB < max

/** Daily data bands. Unlimited data counts as the top band. */
export const DATA = [
  {
    key: 'low',
    label: 'Calls only or low data',
    hint: 'Under 1 GB a day',
    test: (p: Plan) => !p.unlimitedData && (p.dataPerDayGB ?? 0) < 1,
  },
  { key: '1', label: '1 GB/day', hint: '1–1.4 GB', test: perDay(1, 1.5) },
  { key: '1.5', label: '1.5 GB/day', hint: '1.5–1.9 GB', test: perDay(1.5, 2) },
  { key: '2', label: '2 GB/day', hint: '2–2.4 GB', test: perDay(2, 2.5) },
  { key: '2.5', label: '2.5 GB/day', hint: '2.5–2.9 GB', test: perDay(2.5, 3) },
  {
    key: '3',
    label: '3 GB+/day',
    hint: 'Or unlimited',
    test: (p: Plan) => p.unlimitedData || (p.dataPerDayGB ?? 0) >= 3,
  },
] as const satisfies Bucket<string>[]
export type DataKey = (typeof DATA)[number]['key']

/** Streaming apps worth filtering by. Operators' own apps (JioTV, cloud storage) come with most plans. */
export const APPS = [
  { key: 'netflix', label: 'Netflix', test: /netflix/i },
  { key: 'prime', label: 'Prime Video', test: /prime/i },
  { key: 'hotstar', label: 'JioHotstar', test: /hotstar/i },
  { key: 'sonyliv', label: 'Sony LIV', test: /sony ?liv/i },
  { key: 'zee5', label: 'ZEE5', test: /zee ?5/i },
  { key: 'youtube', label: 'YouTube Premium', test: /youtube/i },
] as const
type AppKey = (typeof APPS)[number]['key']

export const SORTS = [
  { key: 'perDay', label: 'Cost per day' },
  { key: 'price', label: 'Price' },
  { key: 'perGB', label: 'Cost per GB' },
  { key: 'validity', label: 'Longest validity' },
] as const
export type SortKey = (typeof SORTS)[number]['key']

export type Filters = {
  operators: Operator[]
  minPrice: number | null
  maxPrice: number | null
  validity: ValidityKey[]
  data: DataKey[]
  apps: AppKey[]
  unlimitedCalls: boolean
  unlimited5G: boolean
  /** Plans with calls, or add-on packs that ride on one. Never both: they don't compare. */
  kind: Plan['kind']
  /** Also list plans no longer sold, marked as removed. Not a narrowing filter. */
  removed: boolean
}

export const NO_FILTERS: Filters = {
  operators: [],
  minPrice: null,
  maxPrice: null,
  validity: [],
  data: [],
  apps: [],
  unlimitedCalls: false,
  unlimited5G: false,
  kind: 'plan',
  removed: false,
}

const anyOf = <K extends string>(buckets: readonly Bucket<K>[], keys: K[], p: Plan) =>
  keys.length === 0 || buckets.some((b) => keys.includes(b.key) && b.test(p))

const hasApp = (p: Plan, key: AppKey) => {
  const app = APPS.find((a) => a.key === key)
  return !!app && p.benefits.some((b) => app.test.test(b))
}

/** Within a filter, options are alternatives (Jio or Airtel); across filters, all must hold. */
export function matches(p: Plan, f: Filters): boolean {
  return (
    p.kind === f.kind &&
    (f.operators.length === 0 || f.operators.includes(p.operator)) &&
    (f.minPrice == null || p.price >= f.minPrice) &&
    (f.maxPrice == null || p.price <= f.maxPrice) &&
    anyOf(VALIDITY, f.validity, p) &&
    anyOf(DATA, f.data, p) &&
    (f.apps.length === 0 || f.apps.some((a) => hasApp(p, a))) &&
    (!f.unlimitedCalls || /^unlimited/i.test(p.calls ?? '')) &&
    (!f.unlimited5G || p.unlimited5G)
  )
}

const SORT_VALUE: Record<SortKey, (p: Plan) => number | null> = {
  perDay: costPerDay,
  price: (p) => p.price,
  perGB: costPerGB,
  validity: (p) => (p.validityDays == null ? null : -p.validityDays),
}

/** Plans without the sorted value (no validity, unlimited data) go last; ties go to the cheaper. */
export function sortPlans(plans: Plan[], key: SortKey): Plan[] {
  const value = SORT_VALUE[key]
  const rank = (p: Plan) => value(p) ?? Number.POSITIVE_INFINITY
  return [...plans].sort((a, b) => rank(a) - rank(b) || a.price - b.price)
}

/** How many filters are set, for the Filters button badge. Plans vs add-ons isn't a filter. */
export function countFilters(f: Filters): number {
  return (
    (f.operators.length > 0 ? 1 : 0) +
    (f.minPrice != null || f.maxPrice != null ? 1 : 0) +
    (f.validity.length > 0 ? 1 : 0) +
    (f.data.length > 0 ? 1 : 0) +
    (f.apps.length > 0 ? 1 : 0) +
    (f.unlimitedCalls ? 1 : 0) +
    (f.unlimited5G ? 1 : 0)
  )
}
