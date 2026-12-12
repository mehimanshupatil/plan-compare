// Operators that price plans per circle (Airtel, Vi) are fetched one circle at a time; this folds
// the per-circle lists into one, so a plan sold in many circles is stored once.
import type { Plan } from '../src/plans/plan.ts'

/** Plans with the same id are one plan: every circle it's sold in, every category it's listed under. */
export function mergeCircles(perCircle: Plan[][]): Plan[] {
  const byId = new Map<string, Plan>()
  for (const plans of perCircle)
    for (const plan of plans) {
      const seen = byId.get(plan.id)
      if (!seen) {
        byId.set(plan.id, {
          ...plan,
          circles: plan.circles === 'all' ? 'all' : [...plan.circles],
          categories: [...plan.categories],
        })
        continue
      }
      if (seen.circles !== 'all' && plan.circles !== 'all')
        for (const c of plan.circles) if (!seen.circles.includes(c)) seen.circles.push(c)
      for (const c of plan.categories) if (!seen.categories.includes(c)) seen.categories.push(c)
    }
  return [...byId.values()]
}
