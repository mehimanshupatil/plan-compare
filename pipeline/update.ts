// Fetch an operator's circles that are due, validate each, and write data/plans/<operator>.json
// and what changed to data/history/<operator>.json.
// Shared by the GitHub cron (pipeline/run.ts) and the Mac's BSNL job (pipeline/fetch-bsnl.ts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { isDue } from '../src/plans/freshness.ts'
import { History } from '../src/plans/history.ts'
import { type Operator, OperatorSnapshot, Plan } from '../src/plans/plan.ts'
import { appendEvents, scopeEvents } from './history.ts'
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

export type Outcome = { scope: string; plans?: number; changes?: number; error?: unknown }

/** An operator's data and its history, saved together so they never disagree. */
export type OperatorState = { snapshot: OperatorSnapshot | undefined; history: History }

/**
 * Fetches each due scope (or every scope with `all`) in turn. A scope that fails, or gives no or
 * invalid plans, keeps its last good plans and fetch time, so it stays due and is retried next run.
 * `save` is called after every success, so a crash part-way loses nothing already fetched.
 */
export async function fetchDue(
  state: OperatorState,
  scopes: ScopeFetch[],
  options: {
    all?: boolean
    now: Date
    pauseMs?: number
    save: (state: OperatorState) => void
  },
): Promise<Outcome[]> {
  let { snapshot, history } = state
  const runStart = new Date().toISOString()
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
      const fetchedAt = new Date().toISOString()
      const events = scopeEvents(snapshot, scope.covers, plans, fetchedAt)
      history = appendEvents(history, events, runStart)
      snapshot = replaceScope(snapshot, scope.covers, plans, fetchedAt)
      options.save({ snapshot, history })
      outcomes.push({ scope: name, plans: plans.length, changes: events.length })
    } catch (error) {
      outcomes.push({ scope: name, error })
    }
  }
  return outcomes
}

export const dataFile = (operator: Operator) =>
  new URL(`../data/plans/${operator}.json`, import.meta.url)

export const historyFile = (operator: Operator) =>
  new URL(`../data/history/${operator}.json`, import.meta.url)

const readJson = (file: URL) =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
function writeJson(file: URL, value: unknown) {
  mkdirSync(new URL('.', file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function readState(operator: Operator): OperatorState {
  const snapshot = readJson(dataFile(operator))
  const history = readJson(historyFile(operator))
  return {
    snapshot: snapshot && OperatorSnapshot.parse(snapshot),
    history: history ? History.parse(history) : { events: [] },
  }
}

/** Fetches the operator's due circles into its data file, logging each, and returns failures. */
export async function updateOperator(
  operator: Operator,
  options: { all?: boolean; now?: Date } = {},
): Promise<Outcome[]> {
  const outcomes = await fetchDue(readState(operator), SOURCES[operator].scopes, {
    all: options.all,
    now: options.now ?? new Date(),
    save: ({ snapshot, history }) => {
      writeJson(dataFile(operator), snapshot)
      writeJson(historyFile(operator), history)
    },
  })
  if (outcomes.length === 0) console.log(`${operator}: nothing due`)
  for (const o of outcomes)
    if (o.error) console.error(`${operator}/${o.scope}: FAILED, keeping last good data.`, o.error)
    else console.log(`${operator}/${o.scope}: ${o.plans} plans, ${o.changes} changes`)
  return outcomes.filter((o) => o.error)
}
