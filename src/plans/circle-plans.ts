// What one circle's visitors see: national plans plus the plans sold in their circle.
// Built into one small JSON file per circle, so a visitor downloads only their own.
import type { Circle } from './circles.ts'
import { type Freshness, freshness } from './freshness.ts'
import type { Operator, Plan, PlanData } from './plan.ts'

export type CirclePlans = {
  circle: Circle | null
  /** When each operator shown was last fetched for this circle. */
  checkedAt: Partial<Record<Operator, string>>
  plans: Plan[]
  /** Where an operator's plans for this circle come from another circle, e.g. BSNL's Maharashtra. */
  notes: Partial<Record<Operator, string>>
}

// BSNL doesn't serve Mumbai itself; Mumbai gets the Maharashtra plans that apply there
const CIRCLE_NOTES: Partial<Record<Circle, Partial<Record<Operator, string>>>> = {
  mum: { bsnl: 'Maharashtra circle' },
}

const soldIn = (p: Plan, circle: Circle | null) =>
  p.circles === 'all' || (circle != null && p.circles.includes(circle))

/** A circle's plans; with no circle, only the national ones (Jio), shown before one is picked. */
export function plansFor(data: PlanData, circle: Circle | null): CirclePlans {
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
  return { circle, checkedAt, plans, notes }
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
