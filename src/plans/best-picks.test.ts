import { describe, expect, it } from 'vitest'
import data from '../../data/plans.json'
import { bestPicks, PICK_COLUMNS, PICK_ROWS } from './best-picks.ts'
import { plan } from './plan.fixture.ts'
import { PlanData } from './plan.ts'

function cell(plans: Parameters<typeof bestPicks>[0], data: string, validity: string) {
  const found = bestPicks(plans)
    .flat()
    .find((c) => c.data === data && c.validity === validity)
  if (!found) throw new Error(`no box for ${data} × ${validity}`)
  return found
}

describe('bestPicks', () => {
  it('has a box for every data band and validity column', () => {
    const grid = bestPicks([])
    expect(grid).toHaveLength(PICK_ROWS.length)
    for (const row of grid) expect(row).toHaveLength(PICK_COLUMNS.length)
  })

  it('picks the lowest cost per day from each operator, not the lowest price', () => {
    const plans = [
      plan({ id: 'jio:28', price: 299, validityDays: 28, dataPerDayGB: 2 }), // 10.68/day
      plan({ id: 'jio:30', price: 300, validityDays: 30, dataPerDayGB: 2 }), // 10.00/day
      plan({ id: 'airtel:1', operator: 'airtel', price: 349, validityDays: 28, dataPerDayGB: 2 }),
    ]
    const c = cell(plans, '2', '1m')
    expect(c.picks.map((p) => p.id)).toEqual(['jio:30', 'airtel:1'])
    expect(c.total).toBe(3)
    expect(c.bestId).toBe('jio:30')
  })

  it('names no best when only one operator has a plan in the box', () =>
    expect(cell([plan({ dataPerDayGB: 2 })], '2', '1m').bestId).toBeNull())

  it('leaves out add-on packs', () =>
    expect(cell([plan({ kind: 'addon' })], 'low', '1m').total).toBe(0))

  it('places real Jio plans', () => {
    const { operators } = PlanData.parse(data)
    const jio = operators.jio?.plans ?? []
    const c = cell(jio, '1.5', '1m')
    expect(c.picks).toHaveLength(1)
    expect(c.picks[0].operator).toBe('jio')
    const placed = bestPicks(jio)
      .flat()
      .reduce((n, c) => n + c.total, 0)
    expect(placed).toBeGreaterThan(30)
  })
})
