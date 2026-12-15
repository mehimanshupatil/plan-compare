// Updating one circle of an operator's data while keeping every other circle as it was, so a
// circle that fails to fetch keeps its last good plans.
import { CIRCLES, type Circle } from '../src/plans/circles.ts'
import type { OperatorSnapshot, Plan, Scope } from '../src/plans/plan.ts'
import { mergeCircles } from './merge.ts'

// 'all' first, then circles in their usual order
const circleOrder = new Map<string, number>(CIRCLES.map((c, i) => [c.key, i]))
const rank = (key: string) => circleOrder.get(key) ?? -1

/** Circles in their usual order; null when none are left. */
export function ordered(circles: Circle[]): Plan['circles'] | null {
  const [first, ...rest] = circles.toSorted((a, b) => rank(a) - rank(b))
  return first ? [first, ...rest] : null
}

/** The plans with `covers` taken out of their circles; plans left with no circle are dropped. */
function without(plans: Plan[], covers: Scope[]): Plan[] {
  return plans.flatMap((p) => {
    if (p.circles === 'all') return covers.includes('all') ? [] : [p]
    const circles = ordered(p.circles.filter((c) => !covers.includes(c)))
    return circles ? [{ ...p, circles }] : []
  })
}

/**
 * Replaces the plans of the circles `covers` with `fresh`, fetched at `fetchedAt`. Plans and their
 * circles come out in a fixed order, so a re-fetch that changes nothing changes no bytes.
 */
export function replaceScope(
  snapshot: OperatorSnapshot | undefined,
  covers: Scope[],
  fresh: Plan[],
  fetchedAt: string,
): OperatorSnapshot {
  const plans = mergeCircles([fresh, without(snapshot?.plans ?? [], covers)])
    .map((p) => (p.circles === 'all' ? p : { ...p, circles: ordered(p.circles) ?? p.circles }))
    .sort((a, b) => a.id.localeCompare(b.id))
  const times = { ...snapshot?.fetchedAt }
  for (const scope of covers) times[scope] = fetchedAt
  const fetchedAtInOrder = Object.fromEntries(
    Object.entries(times).sort(([a], [b]) => rank(a) - rank(b)),
  )
  return { fetchedAt: fetchedAtInOrder, plans }
}
