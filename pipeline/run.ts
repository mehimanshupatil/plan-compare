// Fetches operators' plans and writes data/plans.json. Usage: node pipeline/run.ts [operator...]
// Each operator is fetched, normalised and validated on its own: one failing keeps its last good
// data and fails the run (so GitHub emails the owner) without blocking the others.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { type Operator, Plan, PlanData } from '../src/plans/plan.ts'
import { fetchAirtel, normalizeAirtel } from './operators/airtel.ts'
import { fetchJio, normalizeJio } from './operators/jio.ts'
import { fetchVi, normalizeVi } from './operators/vi.ts'

const DATA_FILE = new URL('../data/plans.json', import.meta.url)

const SOURCES: Partial<
  Record<Operator, { fetch: () => Promise<unknown>; normalize: (raw: unknown) => Plan[] }>
> = {
  jio: { fetch: fetchJio, normalize: normalizeJio },
  // All 22 circles; if any circle fails, Airtel keeps its last good data (per-circle retries: #8)
  airtel: { fetch: fetchAirtel, normalize: normalizeAirtel },
  // All 23 of Vi's circles (Chennai and the rest of Tamil Nadu are one circle here)
  vi: { fetch: fetchVi, normalize: normalizeVi },
}

const requested = (process.argv.slice(2) as Operator[]).filter(Boolean)
const operators = requested.length ? requested : (Object.keys(SOURCES) as Operator[])

const data: PlanData = existsSync(DATA_FILE)
  ? PlanData.parse(JSON.parse(readFileSync(DATA_FILE, 'utf8')))
  : { operators: {} }

let failed = false
for (const operator of operators) {
  const source = SOURCES[operator]
  if (!source)
    throw new Error(`No source for "${operator}". Known: ${Object.keys(SOURCES).join(', ')}`)
  try {
    const plans = source.normalize(await source.fetch()).map((p) => Plan.parse(p))
    if (plans.length === 0) throw new Error('normalised to 0 plans')
    data.operators[operator] = { checkedAt: new Date().toISOString(), plans }
    console.log(`${operator}: ${plans.length} plans`)
  } catch (error) {
    failed = true
    console.error(`${operator}: FAILED, keeping last good data.`, error)
  }
}

writeFileSync(DATA_FILE, `${JSON.stringify(PlanData.parse(data), null, 2)}\n`)
if (failed) process.exit(1)
