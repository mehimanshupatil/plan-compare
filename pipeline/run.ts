// Fetches operators' plans into data/plans/<operator>.json. Run daily by the Fetch plans workflow.
// Usage: node pipeline/run.ts [--all] [operator...]; with no operator, every one GitHub can reach.
//
// Only circles due are fetched: on the 1st and 16th that's all of them, on other days only those
// whose last fetch failed (none: nothing to do). `--all` fetches everything regardless. A failing
// circle keeps its last good data and fails the run (so GitHub emails the owner), naming it, without
// stopping the other circles or operators.
import { Operator } from '../src/plans/plan.ts'
import { SOURCES, updateOperator } from './update.ts'

const args = process.argv.slice(2)
const all = args.includes('--all')
const requested = args.filter((a) => !a.startsWith('--')).map((o) => Operator.parse(o))
const operators = requested.length
  ? requested
  : Operator.options.filter((o) => SOURCES[o].from === 'github')

const failed: string[] = []
for (const operator of operators)
  for (const f of await updateOperator(operator, { all })) failed.push(`${operator}/${f.scope}`)

if (failed.length) {
  console.error(`\nFailed: ${failed.join(', ')}. They'll be retried on the next daily run.`)
  process.exit(1)
}
