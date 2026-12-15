// Recording what changed between a circle's previous fetch and this one, in data/history/.
//
// A plan is matched by its id, then by everything it gives except the price (operators without
// plan ids put the price in theirs, so a price change is still a change); anything else is
// removed + added. A circle fetched for the first time records nothing: history starts there.
import {
  benefitsKey,
  type ChangeEvent,
  changedFacts,
  type History,
  type PlanFacts,
} from '../src/plans/history.ts'
import type { OperatorSnapshot, Plan, Scope } from '../src/plans/plan.ts'
import { ordered } from './snapshot.ts'

type Diff = { type: ChangeEvent['type']; before?: Plan; after?: Plan }

/** What changed from `old` to `fresh`: one circle's plans, before and after. */
export function diffPlans(old: Plan[], fresh: Plan[]): Diff[] {
  const diffs: Diff[] = []
  const freshById = new Map(fresh.map((p) => [p.id, p]))
  const leftOld: Plan[] = []
  for (const before of old) {
    const after = freshById.get(before.id)
    if (!after) {
      leftOld.push(before)
      continue
    }
    freshById.delete(before.id)
    if (changedFacts(before, after).length) diffs.push({ type: 'changed', before, after })
  }
  const leftFresh = [...freshById.values()]

  // Same benefits, different price: only when exactly one plan on each side has them, since
  // otherwise there's no telling which became which
  const group = (plans: Plan[]) => Map.groupBy(plans, (p) => benefitsKey(p))
  const oldByKey = group(leftOld)
  const freshByKey = group(leftFresh)
  const paired = new Set<Plan>()
  for (const [key, olds] of oldByKey) {
    const news = freshByKey.get(key)
    const [before, after] = [olds[0], news?.[0]]
    if (olds.length !== 1 || news?.length !== 1 || !before || !after) continue
    paired.add(before).add(after)
    // Same price too: only the wording (and so the id) changed
    if (before.price !== after.price) diffs.push({ type: 'changed', before, after })
  }
  for (const before of leftOld) if (!paired.has(before)) diffs.push({ type: 'removed', before })
  for (const after of leftFresh) if (!paired.has(after)) diffs.push({ type: 'added', after })
  return diffs
}

const inScope = (p: Plan, covers: Scope[]) =>
  p.circles === 'all' ? covers.includes('all') : p.circles.some((c) => covers.includes(c))

const facts = ({ circles: _, ...rest }: Plan): PlanFacts => rest

/**
 * The events for one fetch of `covers`, against the snapshot before it. None when a covered circle
 * hasn't been fetched before: the first fetch is the baseline, not a pile of "new" plans.
 */
export function scopeEvents(
  snapshot: OperatorSnapshot | undefined,
  covers: Scope[],
  fresh: Plan[],
  detectedAt: string,
): ChangeEvent[] {
  const times = covers.flatMap((c) => snapshot?.fetchedAt[c] ?? [])
  const [previousFetchAt] = times.toSorted()
  if (!snapshot || !previousFetchAt || times.length < covers.length) return []
  const old = snapshot.plans.filter((p) => inScope(p, covers))
  return diffPlans(old, fresh).flatMap(({ type, before, after }) => {
    const plan = after ?? before
    if (!plan) return []
    const circles =
      plan.circles === 'all' ? 'all' : ordered(plan.circles.filter((c) => covers.includes(c)))
    if (!circles) return []
    return [
      {
        type,
        operator: plan.operator,
        circles,
        detectedAt,
        previousFetchAt,
        ...(before && { before: facts(before) }),
        ...(after && { after: facts(after) }),
      },
    ]
  })
}

const sameChange = (a: ChangeEvent, b: ChangeEvent) =>
  a.type === b.type && a.before?.id === b.before?.id && a.after?.id === b.after?.id

/**
 * Adds a fetch's events to the log. The same change seen in several circles in one run (since
 * `runStart`) becomes one event covering all of them; earlier runs' events are never touched.
 */
export function appendEvents(history: History, events: ChangeEvent[], runStart: string): History {
  const log = [...history.events]
  for (const e of events) {
    const i = log.findIndex((x) => x.detectedAt >= runStart && sameChange(x, e))
    const same = log[i]
    if (!same) {
      log.push(e)
      continue
    }
    const circles =
      same.circles === 'all' || e.circles === 'all'
        ? 'all'
        : (ordered([...new Set([...same.circles, ...e.circles])]) ?? same.circles)
    log[i] = {
      ...same,
      circles,
      detectedAt: [same.detectedAt, e.detectedAt].sort()[1] ?? same.detectedAt,
      previousFetchAt: [same.previousFetchAt, e.previousFetchAt].sort()[0] ?? same.previousFetchAt,
    }
  }
  return { events: log }
}
