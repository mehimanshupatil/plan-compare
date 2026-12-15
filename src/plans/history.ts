// The history of plan changes: what the pipeline records each run (data/history/<operator>.json)
// and how the site reads it. Shared, so both agree on what counts as a change.
import { z } from 'zod'
import { Circle } from './circles.ts'
import * as format from './format.ts'
import { Operator, Plan } from './plan.ts'

/** A plan as recorded in an event: its circles are the event's. */
export const PlanFacts = Plan.omit({ circles: true })
export type PlanFacts = z.infer<typeof PlanFacts>

export const ChangeEvent = z.object({
  type: z.enum(['added', 'removed', 'changed']),
  operator: Operator,
  /** Every circle the change was seen in, in one run. */
  circles: z.union([z.literal('all'), z.array(Circle).nonempty()]),
  /** When the run saw it, and the fetch before: the change happened somewhere in between. */
  detectedAt: z.iso.datetime(),
  previousFetchAt: z.iso.datetime(),
  before: PlanFacts.optional(),
  after: PlanFacts.optional(),
})
export type ChangeEvent = z.infer<typeof ChangeEvent>

/** Append-only: a run adds events and never edits earlier runs'. */
export const History = z.object({ events: z.array(ChangeEvent) })
export type History = z.infer<typeof History>

/**
 * What a plan gives, read the way it's shown, so rewording ("Unlimited Local & STD" for
 * "Unlimited calls") isn't a change but a different amount is.
 */
const FACTS = [
  { key: 'price', label: 'Price', of: (p: PlanFacts) => format.price(p.price) },
  { key: 'validity', label: 'Validity', of: (p: PlanFacts) => format.validity(p) },
  { key: 'data', label: 'Data', of: (p: PlanFacts) => format.data(p) },
  {
    // Daily data shows per day; this catches a change in bonus data on top
    key: 'totalData',
    label: 'Total data',
    of: (p: PlanFacts) =>
      p.dataPerDayGB && p.totalDataGB && !p.unlimitedData ? `${+p.totalDataGB.toFixed(1)} GB` : '',
  },
  { key: 'calls', label: 'Calls', of: (p: PlanFacts) => format.calls(p) },
  { key: 'sms', label: 'SMS', of: (p: PlanFacts) => format.sms(p) },
  { key: '5g', label: 'Unlimited 5G', of: (p: PlanFacts) => (p.unlimited5G ? 'Yes' : 'No') },
  {
    key: 'extras',
    label: 'Apps and extras',
    of: (p: PlanFacts) => [...p.benefits].sort().join(', ') || format.NONE,
  },
  { key: 'kind', label: 'Type', of: (p: PlanFacts) => (p.kind === 'addon' ? 'Add-on' : 'Plan') },
] as const

/** The facts that differ between two versions of a plan, with each side as shown. */
export function changedFacts(before: PlanFacts, after: PlanFacts) {
  return FACTS.flatMap((f) => {
    const [from, to] = [f.of(before), f.of(after)]
    return from === to ? [] : [{ key: f.key, label: f.label, from, to }]
  })
}

/** Everything a plan gives except its price: two plans with the same key differ only in price. */
export const benefitsKey = (p: PlanFacts) =>
  FACTS.filter((f) => f.key !== 'price')
    .map((f) => f.of(p))
    .join('|')

export type ChangeKind = 'hike' | 'cut' | 'benefits' | 'added' | 'removed'

export const CHANGE_KINDS: { key: ChangeKind; label: string }[] = [
  { key: 'hike', label: 'Price hike' },
  { key: 'cut', label: 'Price cut' },
  { key: 'benefits', label: 'Benefits changed' },
  { key: 'added', label: 'New' },
  { key: 'removed', label: 'Removed' },
]

export function kindOf(e: ChangeEvent): ChangeKind {
  if (e.type !== 'changed' || !e.before || !e.after) return e.type === 'added' ? 'added' : 'removed'
  if (e.after.price > e.before.price) return 'hike'
  if (e.after.price < e.before.price) return 'cut'
  return 'benefits'
}

/** "₹299 → ₹349, +17%" */
export function priceChange(before: number, after: number): string {
  const pct = Math.round(((after - before) / before) * 100)
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : ''
  return `${format.price(before)} → ${format.price(after)}, ${sign}${Math.abs(pct)}%`
}
