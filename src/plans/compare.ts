// Comparing a few plans side by side: which facts to line up, and which plan wins each one.
import { costPerDay, costPerGB } from './filters.ts'
import * as format from './format.ts'
import type { Plan } from './plan.ts'

/** More than three columns don't fit side by side on a phone. */
export const MAX_COMPARE = 3

type Row = {
  label: string
  show: (p: Plan) => string
  /** How good a plan is on this row, higher better; null when it doesn't apply. */
  score?: (p: Plan) => number | null
}

const lower = (n: number | null) => (n == null ? null : -n)

/** Data over the whole validity; unlimited beats any amount. */
const totalData = (p: Plan) => (p.unlimitedData ? Number.POSITIVE_INFINITY : p.totalDataGB)

export const COMPARE_ROWS: Row[] = [
  { label: 'Price', show: (p) => format.price(p.price), score: (p) => -p.price },
  { label: 'Validity', show: format.validity, score: (p) => p.validityDays },
  {
    label: 'Cost per day',
    show: (p) => format.rate(costPerDay(p)),
    score: (p) => lower(costPerDay(p)),
  },
  { label: 'Data', show: format.data },
  { label: 'Total data', show: totalDataText, score: totalData },
  {
    label: 'Cost per GB',
    show: (p) => format.rate(costPerGB(p)),
    score: (p) => lower(costPerGB(p)),
  },
  { label: 'Calls', show: format.calls, score: (p) => (format.calls(p) === 'Unlimited' ? 1 : 0) },
  { label: 'SMS', show: format.sms },
  {
    label: 'Unlimited 5G',
    show: (p) => (p.unlimited5G ? 'Yes' : 'No'),
    score: (p) => (p.unlimited5G ? 1 : 0),
  },
  // Not scored: a longer list isn't better (it counts the operator's own apps and data perks)
  { label: 'Apps and extras', show: (p) => p.benefits.join(', ') || format.NONE },
]

function totalDataText(p: Plan): string {
  if (p.unlimitedData) return 'Unlimited'
  if (!p.totalDataGB) return format.NONE
  return p.totalDataGB < 1
    ? `${Math.round(p.totalDataGB * 1024)} MB`
    : `${+p.totalDataGB.toFixed(1)} GB`
}

/**
 * The plans that win a row: the best score, ties included. None when fewer than two plans have a
 * score, or when they're all equal, since a highlight then says nothing.
 */
export function winners(plans: Plan[], score: Row['score']): Set<string> {
  if (!score) return new Set()
  const scored = plans.flatMap((p) => {
    const s = score(p)
    return s == null ? [] : [{ id: p.id, s }]
  })
  if (scored.length < 2) return new Set()
  const best = Math.max(...scored.map((x) => x.s))
  const won = scored.filter((x) => x.s === best)
  return won.length === scored.length ? new Set() : new Set(won.map((x) => x.id))
}

/** Adds or removes a plan; adding a fourth is refused and returns null. */
export function toggle(ids: string[], id: string): string[] | null {
  if (ids.includes(id)) return ids.filter((x) => x !== id)
  return ids.length >= MAX_COMPARE ? null : [...ids, id]
}
