// The Best picks grid: daily data down the side, validity across, and in each box the plan with
// the lowest cost per day from each operator. Cost per day, not price, so a 30-day plan isn't
// beaten by a slightly cheaper 28-day one.
import { costPerDay, DATA, type DataKey, VALIDITY, type ValidityKey } from './filters.ts'
import type { Operator, Plan } from './plan.ts'

/** The validity columns people actually choose between. */
const COLUMN_KEYS: ValidityKey[] = ['1m', '2m', '3m', '1y']
export const PICK_COLUMNS = VALIDITY.filter((v) => COLUMN_KEYS.includes(v.key))
export const PICK_ROWS = DATA

export type PickCell = {
  validity: ValidityKey
  data: DataKey
  /** Cheapest per day from each operator that has a plan here, cheapest first. */
  picks: Plan[]
  /** Every plan in this box, for "See all N". */
  total: number
  /** The lowest cost per day overall; null when only one operator has a plan here. */
  bestId: string | null
}

// Every plan here has a validity, so cost per day is always a number
const perDay = (p: Plan) => costPerDay(p) ?? Number.POSITIVE_INFINITY

const OPERATOR_ORDER: Operator[] = ['jio', 'airtel', 'vi', 'bsnl']

export function bestPicks(plans: Plan[]): PickCell[][] {
  const eligible = plans.filter((p) => p.kind === 'plan' && p.validityDays)
  return PICK_ROWS.map((row) =>
    PICK_COLUMNS.map((col) => {
      const inBox = eligible.filter((p) => row.test(p) && col.test(p))
      const picks = OPERATOR_ORDER.flatMap((op) => {
        const cheapest = inBox
          .filter((p) => p.operator === op)
          .sort((a, b) => perDay(a) - perDay(b) || a.price - b.price)[0]
        return cheapest ? [cheapest] : []
      }).sort((a, b) => perDay(a) - perDay(b))
      return {
        validity: col.key,
        data: row.key,
        picks,
        total: inBox.length,
        bestId: picks.length > 1 ? picks[0].id : null,
      }
    }),
  )
}
