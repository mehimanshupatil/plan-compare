// Fetch an operator's circles that are due, validate each, and write data/plans/<operator>.json.
// Shared by the GitHub cron (pipeline/run.ts) and the Mac's BSNL job (pipeline/fetch-bsnl.ts).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { isDue } from '../src/plans/freshness.ts'
import { type Operator, OperatorSnapshot, Plan } from '../src/plans/plan.ts'
import { AIRTEL_SCOPES } from './operators/airtel.ts'
import { BSNL_SCOPES } from './operators/bsnl.ts'
import { JIO_SCOPES } from './operators/jio.ts'
import { VI_SCOPES } from './operators/vi.ts'
import { replaceScope } from './snapshot.ts'
import type { ScopeFetch } from './source.ts'

type Source = {
  scopes: ScopeFetch[]
  /** Where it can be fetched from: GitHub runners can't reach bsnl.co.in (#2). */
  from: 'github' | 'mac'
}

export const SOURCES: Record<Operator, Source> = {
  jio: { scopes: JIO_SCOPES, from: 'github' },
  airtel: { scopes: AIRTEL_SCOPES, from: 'github' },
  vi: { scopes: VI_SCOPES, from: 'github' },
  bsnl: { scopes: BSNL_SCOPES, from: 'mac' },
}

export type Outcome = { scope: string; plans?: number; error?: unknown }

/**
 * Fetches each due scope (or every scope with `all`) in turn. A scope that fails, or gives no or
 * invalid plans, keeps its last good plans and fetch time, so it stays due and is retried next run.
 * `save` is called after every success, so a crash part-way loses nothing already fetched.
 */
export async function fetchDue(
  snapshot: OperatorSnapshot | undefined,
  scopes: ScopeFetch[],
  options: {
    all?: boolean
    now: Date
    pauseMs?: number
    save: (snapshot: OperatorSnapshot) => void
  },
): Promise<Outcome[]> {
  const due = options.all
    ? scopes
    : scopes.filter((s) => s.covers.some((c) => isDue(snapshot?.fetchedAt[c], options.now)))
  const outcomes: Outcome[] = []
  for (const [i, scope] of due.entries()) {
    if (i > 0) await sleep(options.pauseMs ?? 1_500)
    const name = scope.covers.join('+')
    try {
      const plans = (await scope.fetch()).map((p) => Plan.parse(p))
      if (plans.length === 0) throw new Error('no plans')
      snapshot = replaceScope(snapshot, scope.covers, plans, new Date().toISOString())
      options.save(snapshot)
      outcomes.push({ scope: name, plans: plans.length })
    } catch (error) {
      outcomes.push({ scope: name, error })
    }
  }
  return outcomes
}

export const dataFile = (operator: Operator) =>
  new URL(`../data/plans/${operator}.json`, import.meta.url)

function readSnapshot(operator: Operator): OperatorSnapshot | undefined {
  const file = dataFile(operator)
  return existsSync(file)
    ? OperatorSnapshot.parse(JSON.parse(readFileSync(file, 'utf8')))
    : undefined
}

/** Fetches the operator's due circles into its data file, logging each, and returns failures. */
export async function updateOperator(
  operator: Operator,
  options: { all?: boolean; now?: Date } = {},
): Promise<Outcome[]> {
  const outcomes = await fetchDue(readSnapshot(operator), SOURCES[operator].scopes, {
    all: options.all,
    now: options.now ?? new Date(),
    save: (s) => writeFileSync(dataFile(operator), `${JSON.stringify(s, null, 2)}\n`),
  })
  if (outcomes.length === 0) console.log(`${operator}: nothing due`)
  for (const o of outcomes)
    if (o.error) console.error(`${operator}/${o.scope}: FAILED, keeping last good data.`, o.error)
    else console.log(`${operator}/${o.scope}: ${o.plans} plans`)
  return outcomes.filter((o) => o.error)
}
