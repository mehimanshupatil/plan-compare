// What one circle's visitors see: national plans plus the plans sold in their circle.
// Built into one small JSON file per circle, so a visitor downloads only their own.
import type { Circle } from './circles.ts'
import { type Freshness, freshness } from './freshness.ts'
import type { ChangeEvent } from './history.ts'
import type { Operator, Plan, PlanData } from './plan.ts'

/** A plan's latest change, for its badge: "New", or the price before. */
export type PlanChange = {
  type: 'added' | 'price'
  detectedAt: string
  previousFetchAt: string
  oldPrice?: number
}

/** A plan no longer sold in the circle, shown when asked, with when it went. */
export type RemovedPlan = Plan & { removed: { from: string; to: string } }

export type CirclePlans = {
  circle: Circle | null
  /** When each operator shown was last fetched for this circle. */
  checkedAt: Partial<Record<Operator, string>>
  plans: Plan[]
  /** Where an operator's plans for this circle come from another circle, e.g. BSNL's Maharashtra. */
  notes: Partial<Record<Operator, string>>
  /** Recent changes by plan id; the page shows those of the last 30 days. */
  changes: Record<string, PlanChange>
  removed: RemovedPlan[]
}

/** Badges show this long after a change is found; the files carry a little more, for late builds. */
const BADGE_DAYS = 30
const CARRY_DAYS = 45
const DAY_MS = 24 * 60 * 60 * 1000

// BSNL doesn't serve Mumbai itself; Mumbai gets the Maharashtra plans that apply there
const CIRCLE_NOTES: Partial<Record<Circle, Partial<Record<Operator, string>>>> = {
  mum: { bsnl: 'Maharashtra circle' },
}

const soldIn = (p: Plan, circle: Circle | null) =>
  p.circles === 'all' || (circle != null && p.circles.includes(circle))

const seenIn = (e: ChangeEvent, circle: Circle | null) =>
  e.circles === 'all' || (circle != null && e.circles.includes(circle))

/**
 * A circle's plans; with no circle, only the national ones (Jio), shown before one is picked.
 * `events` (the change history) adds each plan's recent change and the plans no longer sold here.
 */
export function plansFor(
  data: PlanData,
  circle: Circle | null,
  events: ChangeEvent[] = [],
  now = new Date(),
): CirclePlans {
  const checkedAt: CirclePlans['checkedAt'] = {}
  const plans: Plan[] = []
  const notes: CirclePlans['notes'] = {}
  for (const [operator, snapshot] of Object.entries(data.operators) as [
    Operator,
    NonNullable<PlanData['operators'][Operator]>,
  ][]) {
    const here = snapshot.plans.filter((p) => soldIn(p, circle))
    if (here.length === 0) continue
    const fetchedAt = (circle && snapshot.fetchedAt[circle]) || snapshot.fetchedAt.all
    if (!fetchedAt) continue
    checkedAt[operator] = fetchedAt
    const note = circle && CIRCLE_NOTES[circle]?.[operator]
    if (note) notes[operator] = note
    plans.push(...here)
  }
  const shownOps = new Set(Object.keys(checkedAt))
  const here = events
    .filter((e) => shownOps.has(e.operator) && seenIn(e, circle))
    .toSorted((a, b) => a.detectedAt.localeCompare(b.detectedAt))
  const sold = new Set(plans.map((p) => p.id))

  const changes: CirclePlans['changes'] = {}
  for (const e of here) {
    if (now.getTime() - new Date(e.detectedAt).getTime() > CARRY_DAYS * DAY_MS || !e.after) continue
    const when = { detectedAt: e.detectedAt, previousFetchAt: e.previousFetchAt }
    if (e.type === 'added') changes[e.after.id] = { type: 'added', ...when }
    else if (e.type === 'changed' && e.before && e.before.price !== e.after.price)
      changes[e.after.id] = { type: 'price', ...when, oldPrice: e.before.price }
  }

  // The last time each plan went, unless it's sold here again
  const gone = new Map<string, RemovedPlan>()
  for (const e of here) {
    if (e.type !== 'removed' || !e.before || sold.has(e.before.id)) continue
    gone.set(e.before.id, {
      ...e.before,
      circles: e.circles,
      removed: { from: e.previousFetchAt, to: e.detectedAt },
    })
  }
  return { circle, checkedAt, plans, notes, changes, removed: [...gone.values()] }
}

/** The changes still worth a badge `now`. */
export function recentChanges(changes: CirclePlans['changes'], now: Date): CirclePlans['changes'] {
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([, c]) => now.getTime() - new Date(c.detectedAt).getTime() <= BADGE_DAYS * DAY_MS,
    ),
  )
}

export type Notice = { operator: Operator; state: Exclude<Freshness, 'fresh'>; checkedAt: string }

/**
 * What to show `now`: an operator whose circle missed a fetch is flagged as possibly out of date,
 * and once it has gone a week unfetched its plans are taken out and it's flagged as unavailable.
 */
export function withFreshness(
  shown: CirclePlans,
  now: Date,
): { plans: Plan[]; notices: Notice[]; checkedAt: CirclePlans['checkedAt'] } {
  const notices: Notice[] = []
  const checkedAt: CirclePlans['checkedAt'] = {}
  for (const [operator, at] of Object.entries(shown.checkedAt) as [Operator, string][]) {
    const state = freshness(at, now)
    if (state !== 'fresh') notices.push({ operator, state, checkedAt: at })
    if (state !== 'unavailable') checkedAt[operator] = at
  }
  const gone = new Set(notices.filter((n) => n.state === 'unavailable').map((n) => n.operator))
  return { plans: shown.plans.filter((p) => !gone.has(p.operator)), notices, checkedAt }
}
