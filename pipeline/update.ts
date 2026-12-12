// Fetch one operator, normalise and validate its plans, and write data/plans/<operator>.json.
// Shared by the GitHub cron (pipeline/run.ts) and the Mac's BSNL job (pipeline/fetch-bsnl.ts).
import { writeFileSync } from 'node:fs'
import { type Operator, OperatorSnapshot, type Plan } from '../src/plans/plan.ts'
import { fetchAirtel, normalizeAirtel } from './operators/airtel.ts'
import { fetchBsnl, normalizeBsnl } from './operators/bsnl.ts'
import { fetchJio, normalizeJio } from './operators/jio.ts'
import { fetchVi, normalizeVi } from './operators/vi.ts'

type Source = {
  fetch: () => Promise<unknown>
  normalize: (raw: unknown) => Plan[]
  /** Where it can be fetched from: GitHub runners can't reach bsnl.co.in (#2). */
  from: 'github' | 'mac'
}

export const SOURCES: Record<Operator, Source> = {
  jio: { fetch: fetchJio, normalize: normalizeJio, from: 'github' },
  // All 22 circles; if any circle fails, Airtel keeps its last good data (per-circle retries: #8)
  airtel: { fetch: fetchAirtel, normalize: normalizeAirtel, from: 'github' },
  // All 23 of Vi's circles (Chennai and the rest of Tamil Nadu are one circle here)
  vi: { fetch: fetchVi, normalize: normalizeVi, from: 'github' },
  bsnl: { fetch: fetchBsnl, normalize: normalizeBsnl, from: 'mac' },
}

export const dataFile = (operator: Operator) =>
  new URL(`../data/plans/${operator}.json`, import.meta.url)

/** Writes the operator's file only when every plan is valid; otherwise throws and leaves it. */
export async function updateOperator(operator: Operator): Promise<number> {
  const source = SOURCES[operator]
  const snapshot = OperatorSnapshot.parse({
    checkedAt: new Date().toISOString(),
    plans: source.normalize(await source.fetch()),
  })
  if (snapshot.plans.length === 0) throw new Error(`${operator} normalised to 0 plans`)
  writeFileSync(dataFile(operator), `${JSON.stringify(snapshot, null, 2)}\n`)
  return snapshot.plans.length
}
