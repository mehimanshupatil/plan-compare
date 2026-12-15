// Each operator's plans live in their own file, data/plans/<operator>.json, so the GitHub cron
// and the Mac that fetches BSNL each commit only their own files. Read at build time.
import { Operator, PlanData } from './plan.ts'

const files = import.meta.glob<unknown>('../../data/plans/*.json', {
  eager: true,
  import: 'default',
})

export function loadPlanData(): PlanData {
  const byName = new Map(
    Object.entries(files).map(([path, snapshot]) => [path.replace(/^.*\/|\.json$/g, ''), snapshot]),
  )
  // In the operators' usual order (Jio, Airtel, Vi, BSNL), not the files' alphabetical one
  const operators = Object.fromEntries(
    Operator.options.filter((o) => byName.has(o)).map((o) => [o, byName.get(o)]),
  )
  return PlanData.parse({ operators })
}
