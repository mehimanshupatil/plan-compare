// One page per distinct plan, followed through its changes: a price change on Airtel, Vi or BSNL
// gives the plan a new id, and any change can change its readable URL, so a plan's page lives at
// its latest version's URL and every earlier URL redirects there. Removed plans keep their page.
import { CIRCLES, type Circle } from './circles.ts'
import type { ChangeEvent, PlanFacts } from './history.ts'
import type { Operator, Plan } from './plan.ts'

/** FNV-1a: a short, stable fingerprint of a plan id, the same in the build and the browser. */
function fingerprint(id: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36).padStart(6, '0').slice(-6)
}

const gb = (n: number) => (n < 1 ? `${Math.round(n * 1024)}mb` : `${n}gb`)

/**
 * "349-1.5gb-day-28d-k3x9a2": price, data, validity, then a fingerprint of the id so two plans that
 * read the same (a plan sold differently in two circles) still get their own page.
 */
export function planSlug(p: PlanFacts): string {
  const data = p.unlimitedData
    ? 'unlimited-data'
    : p.dataPerDayGB
      ? `${gb(p.dataPerDayGB)}-day`
      : p.totalDataGB
        ? gb(p.totalDataGB)
        : 'no-data'
  const validity = p.validityDays ? `${p.validityDays}d` : 'no-validity'
  return `${p.price}-${data}-${validity}-${fingerprint(p.id)}`
}

/** /airtel/349-1.5gb-day-28d-k3x9a2/, under the site's base. */
export const planPath = (base: string, p: PlanFacts & { operator: Operator }) =>
  `${base}${p.operator}/${planSlug(p)}/`

/** A known window: a change happened after `from` (the previous check) and by `to`. */
type Window = { from: string; to: string }

export type PricePoint = {
  price: number
  /** When this price was first seen: a window for a change, or just the date history starts. */
  since: Window | { at: string }
}

export type PlanRecord = {
  operator: Operator
  slug: string
  /** Earlier URLs of this plan, each to redirect here. */
  aliases: string[]
  /** The current version, or the last one seen before it was removed. */
  plan: PlanFacts
  /** Where it's sold now, or where it was last seen. */
  circles: 'all' | Circle[]
  removed: Window | null
  prices: PricePoint[]
}

type Draft = {
  versions: PlanFacts[]
  circles: Set<Circle | 'all'>
  current: boolean
  removed: Window | null
  prices: PricePoint[]
}

const facts = ({ circles: _, ...rest }: Plan): PlanFacts => rest

const inOrder = (set: Set<Circle | 'all'>): Circle[] =>
  CIRCLES.map((c) => c.key).filter((c) => set.has(c))

/**
 * Every plan of one operator that's sold now or was seen in its history, each with its price
 * history. `historyStart` is the operator's first fetch: plans already there have no earlier date.
 */
export function planRecords(
  operator: Operator,
  current: Plan[],
  events: ChangeEvent[],
  historyStart: string,
): PlanRecord[] {
  const byId = new Map<string, Draft>()
  const drafts: Draft[] = []
  const start = (p: PlanFacts, since: PricePoint['since']) => {
    const d: Draft = {
      versions: [p],
      circles: new Set(),
      current: false,
      removed: null,
      prices: [{ price: p.price, since }],
    }
    drafts.push(d)
    byId.set(p.id, d)
    return d
  }
  const addCircles = (d: Draft, circles: ChangeEvent['circles']) => {
    for (const c of circles === 'all' ? ['all' as const] : circles) d.circles.add(c)
  }

  const ordered = events
    .filter((e) => e.operator === operator)
    .toSorted((a, b) => a.detectedAt.localeCompare(b.detectedAt))
  for (const e of ordered) {
    const window = { from: e.previousFetchAt, to: e.detectedAt }
    if (e.type === 'changed' && e.before && e.after) {
      const d = byId.get(e.before.id) ?? start(e.before, { at: historyStart })
      byId.set(e.after.id, d)
      const last = d.prices.at(-1)
      if (last?.price !== e.after.price) d.prices.push({ price: e.after.price, since: window })
      d.versions.push(e.after)
      d.removed = null
      addCircles(d, e.circles)
    } else if (e.type === 'added' && e.after) {
      const d = byId.get(e.after.id) ?? start(e.after, window)
      d.removed = null
      addCircles(d, e.circles)
    } else if (e.type === 'removed' && e.before) {
      const d = byId.get(e.before.id) ?? start(e.before, { at: historyStart })
      d.removed = window
      addCircles(d, e.circles)
    }
  }

  // What's sold now is the truth: it sets each plan's latest version and circles
  const nowCircles = new Map<Draft, Set<Circle | 'all'>>()
  for (const p of current) {
    const d = byId.get(p.id) ?? start(facts(p), { at: historyStart })
    d.versions.push(facts(p))
    d.current = true
    const set = nowCircles.get(d) ?? new Set()
    for (const c of p.circles === 'all' ? ['all' as const] : p.circles) set.add(c)
    nowCircles.set(d, set)
  }

  const taken = new Set<string>()
  const records = drafts.map((d): PlanRecord => {
    const plan = d.versions.at(-1) ?? d.versions[0]
    if (!plan) throw new Error('a plan record with no version')
    const slug = planSlug(plan)
    taken.add(slug)
    const circles = (d.current ? nowCircles.get(d) : d.circles) ?? d.circles
    return {
      operator,
      slug,
      aliases: [],
      plan,
      circles: circles.has('all') ? 'all' : inOrder(circles),
      removed: d.current ? null : d.removed,
      prices: d.prices,
    }
  })
  // Earlier URLs, unless another plan's page is there
  for (const [i, d] of drafts.entries()) {
    const r = records[i]
    if (!r) continue
    r.aliases = [...new Set(d.versions.map(planSlug))].filter((s) => !taken.has(s))
    for (const a of r.aliases) taken.add(a)
  }
  return records.sort((a, b) => a.plan.price - b.plan.price || a.slug.localeCompare(b.slug))
}
