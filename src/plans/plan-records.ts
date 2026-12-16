// Every operator's plan records for the operator and plan pages, built once per build.
import { loadHistory } from './history-data.ts'
import { type Operator, Operator as Operators } from './plan.ts'
import { loadPlanData } from './plan-data.ts'
import { type PlanRecord, planRecords } from './plan-pages.ts'

let cache: Map<Operator, PlanRecord[]> | undefined

export function loadPlanRecords(): Map<Operator, PlanRecord[]> {
  if (cache) return cache
  const data = loadPlanData()
  const events = loadHistory()
  cache = new Map(
    Operators.options.map((op) => {
      const snapshot = data.operators[op]
      const start = Object.values(snapshot?.fetchedAt ?? {}).sort()[0]
      return [op, snapshot && start ? planRecords(op, snapshot.plans, events, start) : []]
    }),
  )
  return cache
}
