// What one circle's visitors see: national plans plus the plans sold in their circle.
// Built into one small JSON file per circle, so a visitor downloads only their own.
import type { Circle } from './circles.ts'
import type { Operator, Plan, PlanData } from './plan.ts'

export type CirclePlans = {
  circle: Circle | null
  /** When each operator shown was last fetched. */
  checkedAt: Partial<Record<Operator, string>>
  plans: Plan[]
}

const soldIn = (p: Plan, circle: Circle | null) =>
  p.circles === 'all' || (circle != null && p.circles.includes(circle))

/** A circle's plans; with no circle, only the national ones (Jio), shown before one is picked. */
export function plansFor(data: PlanData, circle: Circle | null): CirclePlans {
  const checkedAt: CirclePlans['checkedAt'] = {}
  const plans: Plan[] = []
  for (const [operator, snapshot] of Object.entries(data.operators) as [
    Operator,
    NonNullable<PlanData['operators'][Operator]>,
  ][]) {
    const here = snapshot.plans.filter((p) => soldIn(p, circle))
    if (here.length === 0) continue
    checkedAt[operator] = snapshot.checkedAt
    plans.push(...here)
  }
  return { circle, checkedAt, plans }
}
