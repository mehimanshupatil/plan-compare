// Fetches operators' plans into data/plans/<operator>.json.
// Usage: node pipeline/run.ts [operator...]; with none, every operator GitHub can reach.
// One failing keeps its last good data and fails the run (so GitHub emails the owner) without
// blocking the others.
import { Operator } from '../src/plans/plan.ts'
import { SOURCES, updateOperator } from './update.ts'

const requested = process.argv.slice(2).map((o) => Operator.parse(o))
const operators = requested.length
  ? requested
  : Operator.options.filter((o) => SOURCES[o].from === 'github')

let failed = false
for (const operator of operators) {
  try {
    console.log(`${operator}: ${await updateOperator(operator)} plans`)
  } catch (error) {
    failed = true
    console.error(`${operator}: FAILED, keeping last good data.`, error)
  }
}
if (failed) process.exit(1)
